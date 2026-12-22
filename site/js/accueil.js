// Écran d'accueil : les deux outils, la comparaison des deux modes et ce qu'il faut savoir avant de commencer.

import { t } from "./i18n.js";
import { brancherRejoindre, formulaireRejoindre } from "./creation.js";
import { PARTICIPANTS_MAX_P2P } from "./mode.js";
import { manometre } from "./outils-ecran.js";
import { PROFILS } from "./session.js";

const DEPOT = "https://github.com/Njko/esvp-live3";
const CRITERES = ["usage", "taille", "votes", "page", "reseau"];

// Adresse de chaque outil selon le mode ; absente tant que l'outil n'y est pas disponible.
const OUTILS = {
  p2p: { esvp: "#/esvp" },
  serveur: { esvp: "#/esvp", humeur: "mood-swing" },
};

const acces = (mode, outil, style = "") =>
  OUTILS[mode][outil]
    ? `<a class="btn ${style}" href="${OUTILS[mode][outil]}">${t(`${outil}.ouvrir`)}</a>`
    : `<p class="bientot">${t("accueil.bientot")}</p>`;

function comparaison(mode) {
  const entete = (m) =>
    `<th scope="col"${m === mode ? ' class="ici"' : ""}>${t(`modes.${m}`)}${m === mode ? ` <span class="etiquette repere">${t("modes.ici")}</span>` : ""}</th>`;
  const cellule = (critere, m, suffixe) =>
    `<td${m === mode ? ' class="ici"' : ""}>${t(`modes.${critere}${suffixe}`, { max: PARTICIPANTS_MAX_P2P })}</td>`;
  return `
    <table>
      <thead><tr><th scope="col"><span class="sr-only">${t("modes.critere")}</span></th>${entete("p2p")}${entete("serveur")}</tr></thead>
      <tbody>${CRITERES.map(
        (c) => `<tr><th scope="row">${t(`modes.${c}`)}</th>${cellule(c, "p2p", "P2p")}${cellule(c, "serveur", "Serveur")}</tr>`
      ).join("")}</tbody>
    </table>`;
}

export function vueAccueil(mode) {
  return `
    <section class="ouverture">
      <h1>${t("accueil.titre")}</h1>
      <p>${t("accueil.intro")}</p>
      ${formulaireRejoindre()}
    </section>

    <section class="outils">
      <article class="plaque outil" aria-labelledby="titre-esvp">
        <header class="plaque-tete"><h2 id="titre-esvp">${t("esvp.nom")}</h2><span class="cote">${t("esvp.moment")}</span></header>
        <p>${t("esvp.description")}</p>
        <ul class="fiche" aria-label="${t("esvp.profils")}">
          ${PROFILS.map((p) => `<li><strong>${t(`esvp.${p}.nom`)}</strong> <span>${t(`esvp.${p}.phrase`)}</span></li>`).join("")}
        </ul>
        <div class="outil-pied">${acces(mode, "esvp", "btn-laiton")}</div>
      </article>

      <article class="plaque outil" aria-labelledby="titre-humeur">
        <header class="plaque-tete"><h2 id="titre-humeur">${t("humeur.nom")}</h2><span class="cote">${t("humeur.moment")}</span></header>
        <p>${t("humeur.description")}</p>
        <div class="humeur">
          ${manometre({ valeur: 7, min: 1, max: 10, libelle: t("humeur.echelle") })}
          <p class="bornes"><span>1 : ${t("humeur.bas")}</span><span>10 : ${t("humeur.haut")}</span></p>
        </div>
        <div class="outil-pied">${acces(mode, "humeur")}</div>
      </article>
    </section>

    <section class="modes" aria-labelledby="titre-modes">
      <h2 id="titre-modes">${t("modes.titre")}</h2>
      ${comparaison(mode)}
      ${mode === "p2p" ? `<p><a href="${DEPOT}#readme">${t("modes.installer")}</a></p>` : ""}
    </section>

    <section class="savoir" aria-labelledby="titre-savoir">
      <h2 id="titre-savoir">${t("savoir.titre")}</h2>
      <div class="savoir-points">
        <div><h3>${t("savoir.anonymatTitre")}</h3><p>${t(mode === "p2p" ? "savoir.anonymatP2p" : "savoir.anonymatServeur")}</p></div>
        <div><h3>${t("savoir.appareilTitre")}</h3><p>${t("savoir.appareil")}</p></div>
      </div>
    </section>

    <footer class="pied">
      <a href="${DEPOT}">${t("pied.code")}</a>
      ${mode === "serveur" ? `<a href="api-docs/">${t("pied.api")}</a>` : ""}
    </footer>`;
}

export function ecranAccueil(racine, { mode }) {
  racine.innerHTML = vueAccueil(mode);
  brancherRejoindre(racine);
}
