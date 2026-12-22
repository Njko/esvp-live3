import test from "node:test";
import assert from "node:assert/strict";
import { lireMode } from "../site/js/mode.js";
import { vueAccueil } from "../site/js/accueil.js";
import { changerLangue } from "../site/js/i18n.js";

const page = (valeur) => ({ querySelector: () => (valeur === null ? null : { getAttribute: () => valeur }) });

test("lireMode : valeur de la balise, pair-à-pair par défaut", () => {
  assert.equal(lireMode(page("serveur")), "serveur");
  assert.equal(lireMode(page("p2p")), "p2p");
  assert.equal(lireMode(page("autre")), "p2p");
  assert.equal(lireMode(page(null)), "p2p");
});

test("accueil : chaque mode propose ce qu'il sait faire et repère sa colonne", () => {
  changerLangue("fr");
  const p2p = vueAccueil("p2p");
  assert.match(p2p, /href="#\/esvp"/);
  assert.match(p2p, /href="#\/mood-swing"/);
  assert.doesNotMatch(p2p, /api-docs/);
  assert.match(p2p, /Sans installation <span class="etiquette repere">Vous êtes ici/);
  assert.match(p2p, /40 au maximum/);
  const serveur = vueAccueil("serveur");
  assert.match(serveur, /href="#\/esvp"/);
  assert.match(serveur, /href="#\/mood-swing"/);
  assert.match(serveur, /Avec votre serveur <span class="etiquette repere">Vous êtes ici/);
});
