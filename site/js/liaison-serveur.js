// Liaison du mode serveur : simples appels à l'API de l'instance (serveur/app.js). Mêmes objets que
// liaison-p2p.js, pour que les écrans ne connaissent pas le mode.

import { compter, lireOutil, nettoyerNom, noterVote } from "./session.js";

const ACTUALISATION_MS = 2000;
const RENVOI_MS = 3000;

// Chaque outil a ses adresses et son nom de champ pour le vote.
const API = { esvp: { racine: "api/sessions", champ: "profile" }, humeur: { racine: "api/mood-swing/sessions", champ: "level" } };

const appeler = (fetch, outil, methode, chemin, { corps, cle } = {}) =>
  fetch(`${API[outil].racine}${chemin}`, {
    method: methode,
    cache: "no-store",
    headers: { ...(corps ? { "Content-Type": "application/json" } : {}), ...(cle ? { "X-Facilitator-Key": cle } : {}) },
    body: corps ? JSON.stringify(corps) : undefined,
  });

const parDefaut = (...args) => globalThis.fetch(...args);

/** Crée la session sur le serveur ; lève une erreur si c'est impossible. */
export async function creerSession(nom, outil, fetch = parDefaut) {
  const reponse = await appeler(fetch, outil, "POST", "", { corps: { name: nom } });
  if (!reponse.ok) throw new Error(`création refusée : ${reponse.status}`);
  const { id, name, pinCode, facilitatorKey } = await reponse.json();
  return { code: pinCode, nom: name, outil, id, cle: facilitatorKey };
}

/** statut() : « ok », « horsligne » (serveur injoignable) ou « finie » (session inconnue du serveur). */
export function animer({ session, surChange = () => {}, fetch = parDefaut, intervalle = ACTUALISATION_MS }) {
  const outil = lireOutil(session.outil);
  let totaux = compter([], outil);
  const historique = []; // changements de Mood Swing ; seuls les nouveaux sont demandés
  let statut = "ok";
  let ferme = false;
  let minuteur = null;

  async function actualiser() {
    const avant = JSON.stringify([statut, totaux, historique.length]);
    try {
      const suite = outil === "humeur" ? `?since=${historique.length}` : "";
      const reponse = await appeler(fetch, outil, "GET", `/${session.id}/results${suite}`, { cle: session.cle });
      if (reponse.ok) {
        const donnees = await reponse.json();
        if (outil === "humeur") {
          totaux = donnees.current.results;
          historique.push(...donnees.history.map((h) => ({ t: Date.parse(h.timestamp), totaux: h.results })));
        } else {
          totaux = donnees.results;
        }
        statut = "ok";
      } else {
        statut = reponse.status === 404 ? "finie" : "horsligne";
      }
    } catch {
      statut = "horsligne";
    }
    if (ferme) return;
    if (avant !== JSON.stringify([statut, totaux, historique.length])) surChange();
    if (statut !== "finie") minuteur = setTimeout(actualiser, intervalle);
  }
  actualiser();

  function fermer() {
    ferme = true;
    clearTimeout(minuteur);
  }
  return {
    resultats: () => totaux,
    historique: () => historique,
    relies: () => null, // le serveur ne sait pas qui a la page ouverte
    statut: () => statut,
    fermer,
    /** Lève une erreur si le serveur n'a pas pu supprimer la session. */
    async supprimer() {
      const reponse = await appeler(fetch, outil, "DELETE", `/${session.id}`, { cle: session.cle });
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
    // Le code seul ne dit pas de quel outil il s'agit.
    let outil;
    let reponse;
    for (outil of Object.keys(API)) {
      reponse = await appeler(fetch, outil, "POST", "/join", { corps: { pinCode: code } });
      if (reponse.status !== 404) break;
    }
    if (reponse.status === 404) return void (statut = "inconnue");
    if (!reponse.ok) throw new Error(`refus : ${reponse.status}`);
    const { id, name } = await reponse.json();
    profil.outil = outil;
    profil.id = id;
    profil.nom = nettoyerNom(name);
    statut = "relie";
    sauver();
  }

  async function envoyerVote() {
    const vote = profil.envoye;
    const outil = lireOutil(profil.outil);
    const reponse = await appeler(fetch, outil, "POST", `/${profil.id}/votes`, { corps: { userId: profil.jeton, [API[outil].champ]: vote.choix } });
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
