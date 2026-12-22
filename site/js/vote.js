// Écran du participant : choisir un profil et savoir quand le vote a été pris en compte.

import { annoncer, esc } from "./outils-ecran.js";
import { langueActuelle, t } from "./i18n.js";
import { participer as participerP2p, rejoindreTrystero } from "./liaison-p2p.js";
import { participer as participerServeur } from "./liaison-serveur.js";
import { noterVote, nouveauJeton, PROFILS } from "./session.js";
import { ecrire, lire } from "./stockage.js";

// Au-delà, on explique que le code ou le réseau peut être en cause.
const LIAISON_LENTE_MS = 20000;

const heure = (instant) =>
  new Date(instant).toLocaleTimeString(langueActuelle(), { hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

export function ecranVote(racine, { mode, code }) {
  const cle = `part:${code}`;
  const profil = lire(cle) ?? { jeton: nouveauJeton() };
  const sauver = () => ecrire(cle, profil);
  sauver();

  let liaison = null;
  let quitte = false;
  let echec = false;
  let lente = false;
  let dernierRecu = profil.recuA;

  async function demarrer() {
    try {
      if (mode === "p2p") {
        const rejoindre = await rejoindreTrystero(code);
        if (quitte) return;
        liaison = participerP2p({ rejoindre, profil, sauver, surChange: afficher });
      } else {
        liaison = participerServeur({ code, profil, sauver, surChange: afficher });
      }
    } catch {
      echec = true;
    }
    afficher();
  }

  const statut = () => (echec ? "echec" : (liaison?.statut() ?? "recherche"));

  /** Écran plein quand on ne peut pas (encore) voter. */
  function vueMessage(s) {
    const cleMessage = s === "recherche" && lente ? "lente" : s;
    return `<section class="etroit message" data-vue="${cleMessage}">
        <h1>${t(`vote.${cleMessage}Titre`)}</h1>
        <p>${t(`vote.${cleMessage}Texte`, { code: esc(code) })}</p>
        ${s === "recherche" && !lente ? "" : `<p><a class="btn btn-laiton" href="#/">${t("vote.accueil")}</a></p>`}
      </section>`;
  }

  const vueVote = () => `
    <section class="vote" data-vue="vote">
      <p class="nom-session">${esc(profil.nom)}</p>
      <h1>${t("vote.question")}</h1>
      <div class="etat-vote" id="etat-vote"></div>
      <div class="choix" role="group" aria-label="${t("esvp.profils")}">
        ${PROFILS.map((p) => `<button type="button" class="plaque" data-choix="${p}"><strong>${t(`esvp.${p}.nom`)}</strong> <span class="phrase">${t(`esvp.${p}.phrase`)}</span><span class="etiquette">${t("vote.choix")}</span></button>`).join("")}
      </div>
      <p class="discret">${t("vote.anonyme")}</p>
    </section>`;

  function afficher() {
    if (quitte) return;
    const s = statut();
    // Un téléphone déjà invité garde les profils sous les yeux pendant une coupure.
    const peutVoter = s === "relie" || (["absent", "recherche"].includes(s) && Boolean(profil.salle || profil.id) && Boolean(profil.nom));
    const html = peutVoter ? vueVote() : vueMessage(s);
    const modele = document.createElement("template");
    modele.innerHTML = html;
    const vue = modele.content.firstElementChild.dataset.vue;
    if (racine.firstElementChild?.dataset.vue !== vue) racine.innerHTML = html;
    if (!peutVoter) return;

    const choix = profil.envoye?.choix;
    racine.querySelector(".nom-session").textContent = profil.nom;
    racine.querySelectorAll("[data-choix]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.choix === choix)));
    const enAttente = Boolean(profil.envoye) && profil.envoye.n !== profil.recu?.n;
    const joignable = s === "relie";
    const [classe, texte] =
      !choix ? ["", t(joignable ? "vote.choisir" : lente || s === "absent" ? "vote.attenteSansVote" : "vote.reconnexion")]
      : !enAttente ? ["pris", t("vote.recu", { heure: heure(profil.recuA) })]
      : joignable ? ["", t("vote.envoi")]
      : ["attente", t("vote.attente")];
    const zone = racine.querySelector("#etat-vote");
    zone.className = `etat-vote ${classe}`;
    zone.textContent = texte;
    if (profil.recuA !== dernierRecu) {
      dernierRecu = profil.recuA;
      annoncer(texte);
    }
  }

  function surClic(e) {
    const bouton = e.target.closest("[data-choix]");
    if (!bouton || bouton.dataset.choix === profil.envoye?.choix) return;
    if (liaison) return liaison.voter(bouton.dataset.choix);
    noterVote(profil, bouton.dataset.choix); // page à peine rechargée : la liaison enverra le vote en s'ouvrant
    sauver();
    afficher();
  }
  racine.addEventListener("click", surClic);
  const minuteur = setTimeout(() => {
    lente = true;
    afficher();
  }, LIAISON_LENTE_MS);
  afficher();
  demarrer();

  return {
    fermer() {
      quitte = true;
      clearTimeout(minuteur);
      racine.removeEventListener("click", surClic);
      liaison?.fermer();
    },
    redessiner() {
      racine.replaceChildren();
      afficher();
    },
  };
}
