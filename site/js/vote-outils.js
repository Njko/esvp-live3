// Ce qu'on touche pour voter, propre à chaque outil : { html, regler(zone, choix), lire(bouton) }.

import { t } from "./i18n.js";
import { manometre, reglerManometre } from "./outils-ecran.js";
import { NIVEAUX, PROFILS } from "./session.js";

const presser = (zone, choix) =>
  zone.querySelectorAll("[data-choix]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.choix === String(choix))));

export const VOTES = {
  esvp: {
    html: () => `
      <div class="choix" role="group" aria-label="${t("esvp.profils")}">
        ${PROFILS.map((p) => `<button type="button" class="plaque" data-choix="${p}"><strong>${t(`esvp.${p}.nom`)}</strong> <span class="phrase">${t(`esvp.${p}.phrase`)}</span><span class="etiquette">${t("vote.choix")}</span></button>`).join("")}
      </div>`,
    regler: presser,
    lire: (bouton) => bouton.dataset.choix,
  },
  humeur: {
    html: () => `
      <div class="plaque humeur-vote">
        ${manometre({ min: 1, max: 10, libelle: t("vote.choix"), reglable: true })}
        <div class="niveaux" role="group" aria-label="${t("humeur.echelle")}">
          ${NIVEAUX.map((n) => `<button type="button" class="btn" data-choix="${n}">${n}</button>`).join("")}
        </div>
        <p class="bornes"><span>1 : ${t("humeur.bas")}</span><span>10 : ${t("humeur.haut")}</span></p>
      </div>`,
    regler(zone, choix) {
      presser(zone, choix);
      reglerManometre(zone.querySelector(".jauge"), choix ?? null, choix ?? "–", t("vote.choix"));
    },
    lire: (bouton) => Number(bouton.dataset.choix),
  },
};
