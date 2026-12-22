// Règles de Mood Swing, communes à la page et au serveur : moyenne, évolution, export. Module pur.
//
// L'historique ne garde que les changements : { t (ms), totaux }. Entre deux votes rien ne bouge ; le
// relevé de chaque minute s'en déduit donc, même si la page de l'animateur a dormi entre-temps.

import { ecrireCsv, ENTETES_CSV, enTeteCsv, horodater, NIVEAUX, total } from "./session.js";

const MINUTE = 60000;
/** Au-delà d'une heure sans vote, les relevés s'arrêtent : l'atelier est fini ou en pause. */
const RELEVES_MAX = 60;

/** Moyenne des votes au centième ; null sans vote. */
export function moyenne(totaux) {
  const votes = total(totaux);
  if (!votes) return null;
  return Math.round((100 * NIVEAUX.reduce((somme, n) => somme + n * (totaux[n] ?? 0), 0)) / votes) / 100;
}

/** Changements complétés par un relevé par minute, jusqu'à l'instant donné. */
export function releves(historique, jusqua) {
  return historique.flatMap((changement, i) => {
    const fin = historique[i + 1]?.t ?? jusqua;
    const suite = [changement];
    for (let n = 1; n <= RELEVES_MAX && changement.t + n * MINUTE < fin; n++) suite.push({ ...changement, t: changement.t + n * MINUTE });
    return suite;
  });
}

export const ENTETES_CSV_HUMEUR = {
  ...ENTETES_CSV,
  niveau: "Mood Level",
  moyenne: "Average Mood",
  instant: "Timestamp",
  nombre: "Total Votes",
};

/** Résultats et évolution au format CSV. */
export function exporterCsvHumeur({ nom, totaux, historique, date = new Date() }, entetes = ENTETES_CSV_HUMEUR) {
  return ecrireCsv([
    ...enTeteCsv({ nom, totaux, date }, entetes),
    [],
    [entetes.niveau, entetes.votes],
    ...NIVEAUX.map((n) => [n, totaux[n] ?? 0]),
    [entetes.moyenne, moyenne(totaux) ?? ""],
    [],
    [entetes.instant, entetes.moyenne, entetes.nombre, ...NIVEAUX.map((n) => `${entetes.niveau} ${n}`)],
    ...releves(historique, date.getTime()).map((r) => [
      horodater(new Date(r.t)),
      moyenne(r.totaux) ?? "",
      total(r.totaux),
      ...NIVEAUX.map((n) => r.totaux[n] ?? 0),
    ]),
  ]);
}
