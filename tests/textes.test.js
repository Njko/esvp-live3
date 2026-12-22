import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { TEXTES, changerLangue, choisirLangue, t } from "../site/js/i18n.js";
import { vueAccueil } from "../site/js/accueil.js";

const cles = (objet, prefixe = "") =>
  Object.entries(objet).flatMap(([k, v]) => (typeof v === "string" ? [prefixe + k] : cles(v, `${prefixe}${k}.`)));

test("français et anglais : les mêmes clés, aucune vide", () => {
  assert.deepEqual(cles(TEXTES.fr).sort(), cles(TEXTES.en).sort());
  for (const langue of ["fr", "en"]) {
    changerLangue(langue);
    for (const cle of cles(TEXTES.fr)) assert.ok(t(cle).trim(), `${langue} : ${cle}`);
  }
});

test("t : paramètres remplacés, clé inconnue renvoyée telle quelle", () => {
  changerLangue("fr");
  assert.equal(t("modes.tailleP2p", { max: 40 }), "40 au maximum");
  assert.equal(t("inconnue.cle"), "inconnue.cle");
  assert.equal(t("modes"), "modes");
});

test("langue de départ : choix enregistré, puis navigateur, puis anglais", () => {
  assert.equal(choisirLangue("fr", ["en-US"]), "fr");
  assert.equal(choisirLangue(null, ["de-DE", "fr-CA", "en"]), "fr");
  assert.equal(choisirLangue("xx", ["de"]), "en");
  assert.equal(choisirLangue(null, undefined), "en");
});

test("accueil : toutes les clés utilisées existent, dans les deux modes et les deux langues", () => {
  for (const langue of ["fr", "en"]) {
    changerLangue(langue);
    for (const mode of ["p2p", "serveur"]) {
      const html = vueAccueil(mode);
      assert.doesNotMatch(html, />\s*(accueil|esvp|humeur|modes|savoir|pied)\.\w/, `${langue}, ${mode}`);
      assert.doesNotMatch(html, /undefined|\{\{/);
    }
  }
});

test("écrans : chaque clé écrite en toutes lettres dans js/ existe", () => {
  const dossier = new URL("../site/js/", import.meta.url);
  const connues = new Set(cles(TEXTES.fr));
  for (const f of readdirSync(dossier).filter((f) => f.endsWith(".js"))) {
    for (const [, cle] of readFileSync(new URL(f, dossier), "utf8").matchAll(/\bt\("([\w.]+)"/g)) assert.ok(connues.has(cle), `${f} : ${cle}`);
  }
});
