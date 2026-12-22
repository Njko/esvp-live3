import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";

const site = new URL("../site/", import.meta.url);
const sw = readFileSync(new URL("sw.js", site), "utf8");
const assets = JSON.parse(sw.match(/const ASSETS = (\[[\s\S]*?\]);/)[1].replace(/,\s*\]/, "]"));

test("sw.js : une version déclarée et un cache propre à ce site", () => {
  assert.match(sw, /const VERSION = "v\d+";/);
  assert.match(sw, /const PREFIXE = "esvp-live-";/);
});

test("sw.js : chaque fichier préchargé existe (sinon l'installation échoue)", () => {
  for (const f of assets) assert.ok(existsSync(new URL(f, site)), `fichier absent : ${f}`);
});

test("sw.js : tous les modules de js/ et vendor/ sont préchargés", () => {
  for (const dossier of ["js/", "vendor/"]) {
    for (const f of readdirSync(new URL(dossier, site), { recursive: true }).filter((f) => f.endsWith(".js"))) {
      assert.ok(assets.includes(dossier + f), `sw.js : ${dossier}${f}`);
    }
  }
});
