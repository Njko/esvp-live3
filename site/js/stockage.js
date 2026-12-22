// Enregistrements de ce site dans le navigateur. Clés préfixées : les autres sites de njko.github.io
// partagent le même stockage.

const PREFIXE = "esvp:";

export function lire(cle) {
  try {
    return JSON.parse(localStorage.getItem(PREFIXE + cle));
  } catch {
    return null;
  }
}

/** Renvoie false si l'enregistrement a échoué (stockage plein ou interdit). */
export function ecrire(cle, valeur) {
  try {
    localStorage.setItem(PREFIXE + cle, JSON.stringify(valeur));
    return true;
  } catch {
    return false;
  }
}

export function effacer(cle) {
  try {
    localStorage.removeItem(PREFIXE + cle);
  } catch {
    // Stockage interdit : rien à effacer.
  }
}

/** Valeurs lisibles dont la clé commence par ce début. */
export function lister(debut) {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(PREFIXE + debut))
      .map((k) => lire(k.slice(PREFIXE.length)))
      .filter(Boolean);
  } catch {
    return [];
  }
}
