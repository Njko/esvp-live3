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

const point = (rayon, angle) => {
  const a = ((angle - 90) * Math.PI) / 180;
  return [50 + rayon * Math.cos(a), 50 + rayon * Math.sin(a)].map((v) => v.toFixed(2));
};
const angleJauge = (v, min, max) => -135 + (270 * (v - min)) / (max - min);

/**
 * Manomètre (SVG) : une graduation chiffrée par valeur entière. Avec « reglable », l'aiguille et la valeur
 * affichée se règlent ensuite par reglerManometre ; l'aiguille est absente tant qu'il n'y a rien à montrer.
 */
export function manometre({ valeur = null, min, max, libelle, reglable = false }) {
  const traits = Array.from({ length: max - min + 1 }, (_, i) => {
    const a = angleJauge(min + i, min, max);
    const [x1, y1] = point(38, a);
    const [x2, y2] = point(34, a);
    const [x, y] = point(27, a);
    return `<line class="jauge-trait" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/><text x="${x}" y="${y}">${min + i}</text>`;
  }).join("");
  const [debutX, debutY] = point(38, -135);
  const [finX, finY] = point(38, 135);
  return `<svg class="jauge${reglable ? " reglable" : ""}" viewBox="0 0 100 100" role="img" aria-label="${esc(libelle)}" data-min="${min}" data-max="${max}">
    <circle class="jauge-cerclage" cx="50" cy="50" r="46"/><circle class="jauge-cadran" cx="50" cy="50" r="42"/>
    <path class="jauge-piste" d="M${debutX} ${debutY} A38 38 0 1 1 ${finX} ${finY}"/>${traits}
    <line class="jauge-aiguille" x1="50" y1="50" x2="50" y2="30" ${valeur === null ? "" : `transform="rotate(${angleJauge(valeur, min, max)} 50 50)"`}/><circle class="jauge-axe" cx="50" cy="50" r="4"/>
    ${reglable ? '<text class="jauge-valeur" x="50" y="78"></text>' : ""}
  </svg>`;
}

/** Règle un manomètre ; valeur null : rien à montrer, l'aiguille disparaît. */
export function reglerManometre(svg, valeur, affiche, libelle) {
  const { min, max } = svg.dataset;
  svg.classList.toggle("vide", valeur === null);
  svg.style.setProperty("--angle", `${angleJauge(valeur ?? Number(min), Number(min), Number(max))}deg`);
  svg.querySelector(".jauge-valeur").textContent = affiche;
  svg.setAttribute("aria-label", valeur === null ? libelle : `${libelle} : ${affiche} / ${max}`);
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
    zone.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 4, scalable: true });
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
