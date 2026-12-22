import test from "node:test";
import assert from "node:assert/strict";
import { exporterCsvHumeur, moyenne, releves } from "../site/js/humeur.js";
import { dessinerCourbe } from "../site/js/resultats.js";
import { compter } from "../site/js/session.js";

const MINUTE = 60000;
const debut = new Date(2026, 11, 22, 9, 0).getTime();
const a = (minutes, votes) => ({ t: debut + minutes * MINUTE, totaux: compter(votes, "humeur") });

test("moyenne : au centième, absente sans vote", () => {
  assert.equal(moyenne(compter([], "humeur")), null);
  assert.equal(moyenne(compter([10, 9, 9], "humeur")), 9.33);
});

test("relevés : un par minute entre les changements, même si la page a dormi", () => {
  const minutes = releves([a(0, [5]), a(2.5, [5, 8])], debut + 5 * MINUTE).map((r) => (r.t - debut) / MINUTE);
  assert.deepEqual(minutes, [0, 1, 2, 2.5, 3.5, 4.5]);
  assert.deepEqual(releves([], debut), []);
});

test("relevés : arrêtés une heure après le dernier vote", () => {
  assert.equal(releves([a(0, [5])], debut + 3 * 24 * 60 * MINUTE).length, 61);
});

test("atelier d'une heure : CSV complet, du premier vote à l'export", () => {
  const historique = [a(0, [5]), a(30, [5, 8]), a(45, [6, 8])];
  const csv = exporterCsvHumeur({ nom: "Atelier", totaux: historique[2].totaux, historique, date: new Date(debut + 60 * MINUTE) });
  const lignes = csv.trim().split("\n");
  assert.match(csv, /Average Mood,7\n/);
  assert.ok(lignes.includes("22/12/2026 09:00:00,5,1,0,0,0,0,1,0,0,0,0,0"));
  assert.equal(lignes.at(-1), "22/12/2026 09:59:00,7,2,0,0,0,0,0,1,0,1,0,0");
  assert.equal(lignes.filter((l) => l.startsWith("22/12/2026 ")).length, 60);
});

test("courbe : vide sans vote, sinon un tracé sans valeur invalide", () => {
  assert.equal(dessinerCourbe([], debut), "");
  const svg = dessinerCourbe([a(0, [5]), a(30, [10])], debut + 60 * MINUTE);
  assert.match(svg, /class="courbe-trace" d="M34\.0 [\d.]+H[\d.]+V12\.0H676\.0"/);
  assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
});
