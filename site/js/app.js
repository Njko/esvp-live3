// Point d'entrée : langue, mode et routeur (fragment d'URL « #/… »).
//   #/ accueil ; #/esvp et #/mood-swing créer ou rejoindre ; #/animer/<code> animateur ; #/rejoindre/<code> participant.
// Un écran est une fonction (racine, { mode, code, outil }) qui se dessine et renvoie, s'il tient une liaison,
// { fermer, redessiner } : fermer coupe la liaison, redessiner suit un changement de langue sans la couper.

import { ecranAccueil } from "./accueil.js";
import { ecranAnimation } from "./animation.js";
import { ecranCreation } from "./creation.js";
import { changerLangue, initialiserLangue, langueActuelle, t } from "./i18n.js";
import { surveillerNouvelleVersion } from "./maj.js";
import { lireMode } from "./mode.js";
import { lireCode } from "./session.js";
import { ecranVote } from "./vote.js";

const app = document.getElementById("app");
const mode = lireMode();
let ecran = null;
const OUTILS_PAR_ROUTE = { esvp: "esvp", "mood-swing": "humeur" };

/** Textes de la page fixe (en-tête, bandeau), hors de <main>. */
function traduirePageFixe() {
  document.documentElement.lang = langueActuelle();
  document.querySelectorAll("[data-t]").forEach((e) => (e.textContent = t(e.dataset.t)));
  document.querySelectorAll("[data-t-label]").forEach((e) => e.setAttribute("aria-label", t(e.dataset.tLabel)));
  document.querySelectorAll("[data-langue]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.langue === langueActuelle())));
}

function choisirEcran(route, code) {
  if (Object.hasOwn(OUTILS_PAR_ROUTE, route)) return ecranCreation;
  if (route === "animer" && code) return ecranAnimation;
  if (route === "rejoindre") return code ? ecranVote : ecranAccueil;
  return ecranAccueil;
}

function afficherEcran() {
  const [, route = "", parametre = ""] = location.hash.split("/");
  const code = lireCode(parametre);
  ecran?.fermer?.();
  app.replaceChildren();
  ecran = choisirEcran(route, code)(app, { mode, code, outil: OUTILS_PAR_ROUTE[route] });
}

document.querySelector(".langues").addEventListener("click", (e) => {
  const bouton = e.target.closest("[data-langue]");
  if (!bouton || bouton.dataset.langue === langueActuelle()) return;
  changerLangue(bouton.dataset.langue);
  traduirePageFixe();
  if (ecran?.redessiner) ecran.redessiner();
  else afficherEcran();
});

window.addEventListener("hashchange", () => {
  afficherEcran();
  app.focus({ preventScroll: true });
  window.scrollTo(0, 0);
});

initialiserLangue();
traduirePageFixe();
afficherEcran();
surveillerNouvelleVersion();
