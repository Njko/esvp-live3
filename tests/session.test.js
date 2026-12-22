import test from "node:test";
import assert from "node:assert/strict";
import { compter, exporterCsv, lireCode, nettoyerNom, nomFichierCsv, nouveauCode, nouveauJeton, jetonValide, total } from "../site/js/session.js";

test("codes : lisibles, et relus même mal saisis", () => {
  for (let i = 0; i < 200; i++) {
    const code = nouveauCode();
    assert.match(code, /^[A-HJKMNP-Z2-9]{6}$/);
    assert.equal(lireCode(` ${code.slice(0, 3)}-${code.slice(3)} `.toLowerCase()), code);
  }
  for (const mauvais of ["", null, undefined, "ABC", "ABCDEFG", "ABCDE0", {}]) assert.equal(lireCode(mauvais), null);
});

test("jetons : valides et différents", () => {
  assert.ok(jetonValide(nouveauJeton()));
  assert.notEqual(nouveauJeton(), nouveauJeton());
  assert.equal(jetonValide("abc"), false);
});

test("nom : nettoyé et limité", () => {
  assert.equal(nettoyerNom("  Atelier \n du  lundi "), "Atelier du lundi");
  assert.equal(nettoyerNom("x".repeat(100)).length, 60);
  assert.equal(nettoyerNom(12), "");
});

test("décompte : les valeurs inconnues ne comptent pas", () => {
  const totaux = compter(["EXPLORER", "EXPLORER", "PRISONER", undefined, "PIRATE", "__proto__"]);
  assert.deepEqual(totaux, { EXPLORER: 2, SHOPPER: 0, VACATIONER: 0, PRISONER: 1 });
  assert.equal(total(totaux), 3);
});

test("CSV : totaux, guillemets et formules neutralisées", () => {
  const date = new Date(2026, 11, 22, 9, 5);
  const totaux = compter(["SHOPPER"]);
  const csv = exporterCsv({ nom: '=1+1, "test"', totaux, date });
  assert.ok(csv.startsWith("\ufeffSession Title,Date,Time,Total Participants\n"));
  assert.match(csv, /"'=1\+1, ""test""",22\/12\/2026,09:05,1\n/);
  assert.match(csv, /\nSHOPPER,1\n/);
  assert.equal(nomFichierCsv("Été : bilan", date), "esvp_Ete_bilan_2026-12-22.csv");
  assert.equal(nomFichierCsv("???", date), "esvp_session_2026-12-22.csv");
});
