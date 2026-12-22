// Petites aides communes aux écrans.

import { t } from "./i18n.js";

const ENTITES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
/** Texte sûr à insérer dans du HTML. */
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ENTITES[c]);

const zoneAnnonce = () => document.getElementById("annonce");
/** Message lu par les lecteurs d'écran, sans changement visible. */
export function annoncer(texte) {
  zoneAnnonce().textContent = "";
  setTimeout(() => (zoneAnnonce().textContent = texte), 50); // vidée puis remplie : relue même si identique
}

/** Signale l'erreur d'un champ sous celui-ci, et y ramène le focus. */
export function signalerErreur(champ, texte) {
  const zone = document.getElementById(champ.getAttribute("aria-describedby"));
  zone.textContent = texte;
  champ.setAttribute("aria-invalid", "true");
  champ.focus();
}

let bibliothequeQr = null;
function chargerQr() {
  return (bibliothequeQr ??= new Promise((ok, ko) => {
    const script = document.createElement("script");
    script.src = "vendor/qrcode.min.js";
    script.onload = ok;
    script.onerror = ko;
    document.head.append(script);
  }));
}

/** Dessine le QR code d'une adresse dans une zone ; le lien et le code suffisent s'il manque. */
export async function dessinerQr(zone, adresse) {
  try {
    await chargerQr();
    const qr = window.qrcode(0, "M");
    qr.addData(adresse);
    qr.make();
    zone.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
  } catch {
    zone.textContent = t("animation.qrAbsent");
  }
}

let ecranAllume = null;
/** Empêche la mise en veille de l'écran, qui couperait la liaison de l'animateur. */
export async function garderEcranAllume() {
  if (ecranAllume || !navigator.wakeLock || document.visibilityState !== "visible") return;
  try {
    ecranAllume = await navigator.wakeLock.request("screen");
    ecranAllume.addEventListener("release", () => (ecranAllume = null));
  } catch {
    // Refusé (batterie faible, par exemple) : l'animateur est déjà prévenu de garder la page ouverte.
  }
}
export function laisserEcranDormir() {
  ecranAllume?.release();
}
