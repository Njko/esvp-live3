// Liaison du mode serveur : simples appels à l'API de l'instance (serveur/app.js). Mêmes objets que
// liaison-p2p.js, pour que les écrans ne connaissent pas le mode.

import { compter, nettoyerNom, noterVote } from "./session.js";

const ACTUALISATION_MS = 2000;
const RENVOI_MS = 3000;

const appeler = (fetch, methode, chemin, { corps, cle } = {}) =>
  fetch(`api/sessions${chemin}`, {
    method: methode,
    cache: "no-store",
    headers: { ...(corps ? { "Content-Type": "application/json" } : {}), ...(cle ? { "X-Facilitator-Key": cle } : {}) },
    body: corps ? JSON.stringify(corps) : undefined,
  });

const parDefaut = (...args) => globalThis.fetch(...args);

/** Crée la session sur le serveur ; lève une erreur si c'est impossible. */
export async function creerSession(nom, fetch = parDefaut) {
  const reponse = await appeler(fetch, "POST", "", { corps: { name: nom } });
  if (!reponse.ok) throw new Error(`création refusée : ${reponse.status}`);
  const { id, name, pinCode, facilitatorKey } = await reponse.json();
  return { code: pinCode, nom: name, id, cle: facilitatorKey };
}

/** statut() : « ok », « horsligne » (serveur injoignable) ou « finie » (session inconnue du serveur). */
export function animer({ session, surChange = () => {}, fetch = parDefaut, intervalle = ACTUALISATION_MS }) {
  let totaux = compter([]);
  let statut = "ok";
  let ferme = false;
  let minuteur = null;

  async function actualiser() {
    const avant = JSON.stringify([statut, totaux]);
    try {
      const reponse = await appeler(fetch, "GET", `/${session.id}/results`, { cle: session.cle });
      if (reponse.ok) {
        totaux = (await reponse.json()).results;
        statut = "ok";
      } else {
        statut = reponse.status === 404 ? "finie" : "horsligne";
      }
    } catch {
      statut = "horsligne";
    }
    if (ferme) return;
    if (avant !== JSON.stringify([statut, totaux])) surChange();
    if (statut !== "finie") minuteur = setTimeout(actualiser, intervalle);
  }
  actualiser();

  function fermer() {
    ferme = true;
    clearTimeout(minuteur);
  }
  return {
    resultats: () => totaux,
    relies: () => null, // le serveur ne sait pas qui a la page ouverte
    statut: () => statut,
    fermer,
    /** Lève une erreur si le serveur n'a pas pu supprimer la session. */
    async supprimer() {
      const reponse = await appeler(fetch, "DELETE", `/${session.id}`, { cle: session.cle });
      if (!reponse.ok && reponse.status !== 404) throw new Error(`suppression refusée : ${reponse.status}`);
      fermer();
    },
  };
}

/** Voir participer dans liaison-p2p.js ; statut « inconnue » en plus, si le code n'existe pas. */
export function participer({ code, profil, sauver, surChange = () => {}, fetch = parDefaut, renvoi = RENVOI_MS, maintenant = Date.now }) {
  let statut = "recherche";
  let ferme = false;
  let enCours = false;
  let minuteur = null;
  const enAttente = () => Boolean(profil.envoye) && profil.envoye.n !== profil.recu?.n;

  // Une seule boucle : trouver la session, puis envoyer le dernier vote ; reprise après chaque échec.
  async function avancer() {
    if (enCours || ferme) return;
    enCours = true;
    clearTimeout(minuteur);
    try {
      if (!profil.id) await trouver();
      while (!ferme && profil.id && statut !== "finie" && enAttente()) await envoyerVote();
    } catch {
      if (!ferme) {
        statut = "absent";
        minuteur = setTimeout(avancer, renvoi);
      }
    }
    enCours = false;
    if (!ferme) surChange();
  }

  async function trouver() {
    const reponse = await appeler(fetch, "POST", "/join", { corps: { pinCode: code } });
    if (reponse.status === 404) return void (statut = "inconnue");
    if (!reponse.ok) throw new Error(`refus : ${reponse.status}`);
    const { id, name } = await reponse.json();
    profil.id = id;
    profil.nom = nettoyerNom(name);
    statut = "relie";
    sauver();
  }

  async function envoyerVote() {
    const vote = profil.envoye;
    const reponse = await appeler(fetch, "POST", `/${profil.id}/votes`, { corps: { userId: profil.jeton, profile: vote.choix } });
    if (reponse.status === 404) return void (statut = "finie");
    if (!reponse.ok) throw new Error(`refus : ${reponse.status}`);
    statut = "relie";
    profil.recu = vote;
    profil.recuA = maintenant();
    sauver();
  }

  if (profil.id) statut = "relie";
  avancer();

  return {
    statut: () => statut,
    enAttente,
    voter(choix) {
      noterVote(profil, choix);
      sauver();
      surChange();
      avancer();
    },
    fermer() {
      ferme = true;
      clearTimeout(minuteur);
    },
  };
}
