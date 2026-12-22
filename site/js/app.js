// Point d'entrée : langue, mode et routeur (fragment d'URL « #/… »).

import { vueAccueil } from "./accueil.js";
import { changerLangue, initialiserLangue, langueActuelle, t } from "./i18n.js";
import { surveillerNouvelleVersion } from "./maj.js";
import { lireMode } from "./mode.js";

const app = document.getElementById("app");
const mode = lireMode();
const vues = { "": vueAccueil };

/** Textes de la page fixe (en-tête, bandeau), hors de <main>. */
function traduirePageFixe() {
  document.documentElement.lang = langueActuelle();
  document.querySelectorAll("[data-t]").forEach((e) => (e.textContent = t(e.dataset.t)));
  document.querySelectorAll("[data-t-label]").forEach((e) => e.setAttribute("aria-label", t(e.dataset.tLabel)));
  document.querySelectorAll("[data-langue]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.langue === langueActuelle())));
}

function rendre() {
  const [, route = ""] = location.hash.split("/");
  app.innerHTML = (vues[route] ?? vueAccueil)(mode);
}

document.querySelector(".langues").addEventListener("click", (e) => {
  const bouton = e.target.closest("[data-langue]");
  if (!bouton) return;
  changerLangue(bouton.dataset.langue);
  traduirePageFixe();
  rendre();
});

window.addEventListener("hashchange", () => {
  rendre();
  app.focus({ preventScroll: true });
  window.scrollTo(0, 0);
});

initialiserLangue();
traduirePageFixe();
rendre();
surveillerNouvelleVersion();
