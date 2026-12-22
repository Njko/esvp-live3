// Écran d'un outil (ESVP Live ou Mood Swing) : créer une session, en rejoindre une, reprendre une session de cet appareil.

import { esc, signalerErreur } from "./outils-ecran.js";
import { t } from "./i18n.js";
import { nouvelleSession } from "./liaison-p2p.js";
import { creerSession } from "./liaison-serveur.js";
import { PARTICIPANTS_MAX_P2P } from "./mode.js";
import { lireCode, lireOutil, nettoyerNom, nouveauCode, NOM_MAX } from "./session.js";
import { ecrire, lister } from "./stockage.js";

/** Formulaire « rejoindre », aussi présent sur l'accueil. */
export const formulaireRejoindre = () => `
  <form class="formulaire" id="rejoindre" novalidate>
    <label for="code">${t("rejoindre.code")}</label>
    <div class="ligne">
      <input id="code" class="champ-code" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="12" aria-describedby="erreur-code">
      <button class="btn" id="btn-rejoindre">${t("rejoindre.bouton")}</button>
    </div>
    <p class="erreur" id="erreur-code" role="alert"></p>
  </form>`;

export function brancherRejoindre(racine) {
  racine.querySelector("#rejoindre")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const champ = racine.querySelector("#code");
    const code = lireCode(champ.value);
    if (!code) return signalerErreur(champ, t("rejoindre.erreur"));
    location.hash = `#/rejoindre/${code}`;
  });
}

export function ecranCreation(racine, { mode, outil }) {
  const sessions = lister("anim:").filter((s) => lireOutil(s.outil) === outil);
  const avertissements = [
    ...(mode === "p2p" ? [t("creation.limite", { max: PARTICIPANTS_MAX_P2P }), t("creation.pageOuverte")] : [t("creation.redemarrage")]),
    t("creation.memeAppareil"),
    t("creation.exporter"),
  ];
  racine.innerHTML = `
    <section class="etroit">
      <h1>${t(`${outil}.nom`)}</h1>
      <form class="plaque formulaire" id="creer" novalidate>
        <div class="plaque-tete"><h2>${t("creation.titre")}</h2></div>
        <label for="nom">${t("creation.nom")}</label>
        <input id="nom" maxlength="${NOM_MAX}" autocomplete="off" aria-describedby="erreur-nom">
        <p class="erreur" id="erreur-nom" role="alert"></p>
        <div class="creux avertissement">
          <h3>${t("creation.avant")}</h3>
          <ul>${avertissements.map((a) => `<li>${a}</li>`).join("")}</ul>
        </div>
        <button class="btn btn-laiton" id="btn-creer">${t("creation.bouton")}</button>
      </form>
      ${
        sessions.length
          ? `<div class="plaque"><div class="plaque-tete"><h2>${t("creation.reprendre")}</h2></div>
             <ul class="sessions">${sessions.map((s) => `<li><a href="#/animer/${esc(s.code)}">${esc(s.nom)}</a> <span>${esc(s.code)}</span></li>`).join("")}</ul></div>`
          : ""
      }
      <div class="plaque">
        <div class="plaque-tete"><h2>${t("rejoindre.titre")}</h2></div>
        ${formulaireRejoindre()}
      </div>
    </section>`;
  brancherRejoindre(racine);

  const champ = racine.querySelector("#nom");
  const bouton = racine.querySelector("#btn-creer");
  racine.querySelector("#creer").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (bouton.disabled) return;
    const nom = nettoyerNom(champ.value);
    if (!nom) return signalerErreur(champ, t("creation.erreurNom"));
    bouton.disabled = true;
    try {
      const session = mode === "p2p" ? nouvelleSession(nouveauCode(), nom, outil) : await creerSession(nom, outil);
      if (!ecrire(`anim:${session.code}`, session)) throw new Error("stockage refusé");
      location.hash = `#/animer/${session.code}`;
    } catch {
      bouton.disabled = false;
      signalerErreur(champ, t(mode === "p2p" ? "creation.erreurStockage" : "creation.erreurServeur"));
    }
  });
}
