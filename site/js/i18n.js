// Textes de l'interface, en français et en anglais (textes/fr.js, textes/en.js).

import fr from "./textes/fr.js";
import en from "./textes/en.js";

export const TEXTES = { fr, en };
export const LANGUES = Object.keys(TEXTES);

const CLE_LANGUE = "esvp:langue";
let langue = "en";

/** Langue de départ : celle déjà choisie, sinon la première du navigateur qui est traduite, sinon l'anglais. */
export function choisirLangue(enregistree, preferees = []) {
  if (LANGUES.includes(enregistree)) return enregistree;
  return preferees.map((l) => String(l).slice(0, 2).toLowerCase()).find((l) => LANGUES.includes(l)) ?? "en";
}

export function initialiserLangue() {
  let enregistree = null;
  try {
    enregistree = localStorage.getItem(CLE_LANGUE);
  } catch {
    // Stockage interdit : la langue du navigateur suffit.
  }
  langue = choisirLangue(enregistree, navigator.languages);
}

export const langueActuelle = () => langue;

export function changerLangue(nouvelle) {
  if (!LANGUES.includes(nouvelle)) return;
  langue = nouvelle;
  try {
    localStorage.setItem(CLE_LANGUE, nouvelle);
  } catch {
    // Stockage interdit : le choix vaut jusqu'au prochain chargement.
  }
}

/** Texte d'une clé (« accueil.titre »), avec ses paramètres {{nom}} ; la clé elle-même si elle est inconnue. */
export function t(cle, parametres = {}) {
  const texte = cle.split(".").reduce((o, partie) => o?.[partie], TEXTES[langue]);
  if (typeof texte !== "string") return cle;
  return texte.replace(/\{\{(\w+)\}\}/g, (brut, nom) => (nom in parametres ? String(parametres[nom]) : brut));
}
