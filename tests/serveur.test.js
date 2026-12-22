import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { app, pageModeServeur } from "../serveur/app.js";

let serveur;
let base;
before(async () => {
  serveur = app.listen(0, "127.0.0.1");
  await new Promise((ok) => serveur.once("listening", ok));
  base = `http://127.0.0.1:${serveur.address().port}`;
});
after(() => serveur.close());

const poster = (chemin, corps) =>
  fetch(base + chemin, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corps) });

test("accueil : annonce le mode serveur, à / comme à /index.html", async () => {
  for (const chemin of ["/", "/index.html"]) {
    const html = await (await fetch(base + chemin)).text();
    assert.match(html, /name="esvp-mode" content="serveur"/, chemin);
  }
});

test("pageModeServeur : refuse une page sans la balise de mode", () => {
  assert.throws(() => pageModeServeur("<html></html>"), /esvp-mode/);
});

test("fichiers du site, anciens écrans et leurs textes : servis", async () => {
  for (const chemin of ["/js/app.js", "/css/style.css", "/sw.js", "/esvp-live", "/mood-swing", "/i18n/i18n.js", "/api/translations/fr", "/api-docs/"]) {
    assert.equal((await fetch(base + chemin)).status, 200, chemin);
  }
});

test("adresse inconnue ou ancienne : retour à l'accueil", async () => {
  const reponse = await fetch(`${base}/home.html`, { redirect: "manual" });
  assert.equal(reponse.status, 302);
  assert.equal(reponse.headers.get("location"), "/");
});

test("documentation de l'API : les routes y sont, sans adresse d'hébergement fixe", async () => {
  const script = await (await fetch(`${base}/api-docs/swagger-ui-init.js`)).text();
  assert.match(script, /\/api\/sessions\/join/);
  assert.match(script, /\/api\/mood-swing\/sessions/);
  assert.doesNotMatch(script, /nicolaslinard\.dev/);
});

for (const [outil, racine, vote, lire] of [
  ["ESVP Live", "/api/sessions", { profile: "EXPLORER" }, (r) => r.results.EXPLORER],
  ["Mood Swing", "/api/mood-swing/sessions", { level: 7 }, (r) => r.current.results[7]],
]) {
  test(`${outil} : créer, rejoindre, voter, revoter, lire les résultats`, async () => {
    const session = await (await poster(racine, { name: "Atelier" })).json();
    const rejointe = await (await poster(`${racine}/join`, { pinCode: session.pinCode })).json();
    assert.deepEqual(rejointe, { id: session.id, name: "Atelier" });
    for (const userId of ["a", "b", "a"]) {
      assert.equal((await poster(`${racine}/${session.id}/votes`, { userId, ...vote })).status, 200);
    }
    assert.equal(lire(await (await fetch(`${base}${racine}/${session.id}/results`)).json()), 2);
    const csv = await fetch(`${base}${racine}/${session.id}/results?format=csv`);
    assert.match(csv.headers.get("content-type"), /text\/csv/);
    assert.equal((await poster(`${racine}/join`, { pinCode: "000-000" })).status, 404);
  });
}
