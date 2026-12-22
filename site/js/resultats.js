// Zone de résultats de l'animateur, propre à chaque outil : { html, actualiser, csv }.
// actualiser(zone, donnees) met à jour sans redessiner ; donnees = { totaux, historique }.

import { exporterCsvHumeur, ENTETES_CSV_HUMEUR, moyenne } from "./humeur.js";
import { langueActuelle, t } from "./i18n.js";
import { manometre, reglerManometre } from "./outils-ecran.js";
import { ENTETES_CSV, exporterCsv, NIVEAUX, nomFichierCsv, PROFILS, total } from "./session.js";

const traduire = (entetes) => Object.fromEntries(Object.keys(entetes).map((k) => [k, t(`csv.${k}`)]));

function reglerBarres(zone, totaux, reference) {
  for (const barre of zone.querySelectorAll("[data-valeur]")) {
    const n = totaux[barre.dataset.valeur] ?? 0;
    barre.querySelector(".nombre").textContent = n;
    barre.style.setProperty("--part", reference ? n / reference : 0);
  }
}

const esvp = {
  html: () => `
    <ul class="barres">
      ${PROFILS.map((p) => `<li class="barre-vote" data-valeur="${p}"><strong>${t(`esvp.${p}.nom`)}</strong><span class="creux piste" aria-hidden="true"></span><span class="nombre">0</span></li>`).join("")}
    </ul>`,
  actualiser: (zone, { totaux }) => reglerBarres(zone, totaux, total(totaux)),
  csv: (nom, { totaux }) => ({
    fichier: nomFichierCsv(nom),
    contenu: exporterCsv({ nom, totaux }, traduire(ENTETES_CSV), (p) => t(`esvp.${p}.nom`)),
  }),
};

const nombre = (n) => n.toLocaleString(langueActuelle(), { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const heureCourte = (instant) => new Date(instant).toLocaleTimeString(langueActuelle(), { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

// Repère de la courbe, en unités du dessin.
const COURBE = { haut: 240, gauche: 34, droite: 44, sommet: 12, bas: 34 };
const MARGE_COURBE = 12; // marge intérieure de .zone-courbe
const DUREE_MIN = 5 * 60000; // les premières minutes n'occupent pas toute la largeur

/** Courbe en escalier de la moyenne : elle ne change qu'au moment d'un vote. large : place disponible, en px. */
export function dessinerCourbe(historique, maintenant, large = 720) {
  const points = historique.map((c) => ({ t: c.t, m: moyenne(c.totaux) })).filter((p) => p.m !== null);
  if (!points.length) return "";
  const { haut, gauche, droite, sommet, bas } = COURBE;
  const debut = points[0].t;
  const fin = Math.max(maintenant, points.at(-1).t, debut + DUREE_MIN);
  const x = (instant) => (gauche + ((instant - debut) / (fin - debut)) * (large - gauche - droite)).toFixed(1);
  const y = (m) => (sommet + ((10 - m) / 9) * (haut - sommet - bas)).toFixed(1);
  const dernier = points.at(-1);
  const xFin = x(Math.max(maintenant, dernier.t));
  const trace = `M${x(debut)} ${y(points[0].m)}${points.slice(1).map((p) => `H${x(p.t)}V${y(p.m)}`).join("")}H${xFin}`;
  const lignes = [1, 4, 7, 10].map((n) => `<path class="courbe-repere" d="M${gauche} ${y(n)}H${large - droite}"/><text class="courbe-niveau" x="${gauche - 10}" y="${y(n)}">${n}</text>`);
  const heures = [0, 0.5, 1].map((part) => {
    const instant = debut + part * (fin - debut);
    return `<text class="courbe-heure" x="${x(instant)}" y="${haut - 10}">${heureCourte(instant)}</text>`;
  });
  return `<svg class="courbe" viewBox="0 0 ${large} ${haut}" role="img" aria-label="${t("humeur.courbeLue", { debut: nombre(points[0].m), heure: heureCourte(debut), fin: nombre(dernier.m) })}">
    ${lignes.join("")}${heures.join("")}<path class="courbe-trace" d="${trace}"/>
    <circle class="courbe-point" cx="${xFin}" cy="${y(dernier.m)}" r="5"/><text class="courbe-valeur" x="${Number(xFin) + 10}" y="${y(dernier.m)}">${nombre(dernier.m)}</text>
  </svg>`;
}

const humeur = {
  html: () => `
    <div class="humeur-resultats">
      <figure class="humeur-moyenne">${manometre({ min: 1, max: 10, libelle: t("humeur.moyenne"), reglable: true })}<figcaption class="cote">${t("humeur.moyenne")}</figcaption></figure>
      <div>
        <h3>${t("humeur.repartition")}</h3>
        <ol class="colonnes" aria-label="${t("humeur.repartition")}">
          ${NIVEAUX.map((n) => `<li data-valeur="${n}"><span class="sr-only">${t("humeur.niveau", { n })}</span><span class="nombre">0</span><span class="creux tube" aria-hidden="true"></span><span class="cote" aria-hidden="true">${n}</span></li>`).join("")}
        </ol>
        <p class="bornes"><span>1 : ${t("humeur.bas")}</span><span>10 : ${t("humeur.haut")}</span></p>
      </div>
    </div>
    <h3>${t("humeur.evolution")}</h3>
    <div class="creux zone-courbe" id="courbe"></div>`,
  actualiser(zone, { totaux, historique }) {
    // Référence : le niveau le plus choisi, pour que dix colonnes restent comparables dans un grand groupe.
    reglerBarres(zone, totaux, Math.max(...NIVEAUX.map((n) => totaux[n] ?? 0)));
    const m = moyenne(totaux);
    reglerManometre(zone.querySelector(".jauge"), m, m === null ? "–" : nombre(m), t("humeur.moyenne"));
    const place = zone.querySelector("#courbe");
    const large = place.clientWidth - 2 * MARGE_COURBE;
    if (large <= 0) return; // résultats masqués : la courbe sera dessinée en les montrant
    place.innerHTML = dessinerCourbe(historique, Date.now(), large) || `<p>${t("humeur.sansCourbe")}</p>`;
  },
  csv: (nom, { totaux, historique }) => ({
    fichier: nomFichierCsv(nom, new Date(), "mood_swing"),
    contenu: exporterCsvHumeur({ nom, totaux, historique }, traduire(ENTETES_CSV_HUMEUR)),
  }),
};

export const RESULTATS = { esvp, humeur };
