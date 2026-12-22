// Mode d'utilisation du site, annoncé par la balise « esvp-mode » d'index.html :
//   « p2p »     : site statique (GitHub Pages), l'appareil de l'animateur garde la session ;
//   « serveur » : instance Express (serveur/app.js), qui remplace la valeur en servant la page.

export const MODES = ["p2p", "serveur"];

/** Participants acceptés dans une session en pair-à-pair ; le mode serveur n'a pas de limite fixée. */
export const PARTICIPANTS_MAX_P2P = 40;

/** Mode lu dans la page ; « p2p » si la balise manque ou a une valeur inconnue. */
export function lireMode(page = document) {
  const valeur = page.querySelector('meta[name="esvp-mode"]')?.getAttribute("content");
  return MODES.includes(valeur) ? valeur : "p2p";
}

/** Écran de création de chaque outil. */
export const ADRESSES = { esvp: "#/esvp", humeur: "#/mood-swing" };
