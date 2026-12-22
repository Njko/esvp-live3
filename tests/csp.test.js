import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { vueAccueil } from "../site/js/accueil.js";

const html = readFileSync(new URL("../site/index.html", import.meta.url), "utf8");
const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
const directive = (nom) => csp.split(";").map((d) => d.trim().split(/\s+/)).find(([n]) => n === nom)?.slice(1);

test("scripts, styles et connexions : seulement ce site", () => {
  for (const nom of ["default-src", "script-src", "style-src", "connect-src"]) assert.deepEqual(directive(nom), ["'self'"], nom);
});

test("ni script, ni style, ni gestionnaire écrit dans le HTML", () => {
  for (const source of [html, vueAccueil("p2p"), vueAccueil("serveur")]) {
    assert.doesNotMatch(source, /<script(?![^>]*\bsrc=)[^>]*>/);
    assert.doesNotMatch(source, /\sstyle="/);
    assert.doesNotMatch(source, /\son[a-z]+="/);
  }
});

test("chemins relatifs : GitHub Pages publie dans un sous-dossier", () => {
  assert.doesNotMatch(html + vueAccueil("p2p") + vueAccueil("serveur"), /(?:src|href)="\//);
});
