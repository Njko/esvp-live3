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

test("fichiers du site et documentation : servis", async () => {
  for (const chemin of ["/js/app.js", "/css/style.css", "/sw.js", "/api-docs/"]) {
    assert.equal((await fetch(base + chemin)).status, 200, chemin);
  }
});

test("adresse inconnue ou ancienne : retour à l'accueil", async () => {
  for (const [chemin, arrivee] of [["/home.html", "/"], ["/esvp-live", "/#/esvp"], ["/esvp-live.html", "/#/esvp"], ["/mood-swing", "/#/mood-swing"]]) {
    const reponse = await fetch(base + chemin, { redirect: "manual" });
    assert.equal(reponse.status, 302, chemin);
    assert.equal(reponse.headers.get("location"), arrivee);
  }
});

test("documentation de l'API : les routes y sont, sans adresse d'hébergement fixe", async () => {
  const script = await (await fetch(`${base}/api-docs/swagger-ui-init.js`)).text();
  assert.match(script, /\/api\/sessions\/join/);
  assert.match(script, /\/api\/mood-swing\/sessions/);
  assert.doesNotMatch(script, /nicolaslinard\.dev/);
});

const creer = async () => (await poster("/api/sessions", { name: "Atelier" })).json();
const avecCle = (cle, options = {}) => ({ ...options, headers: { "X-Facilitator-Key": cle } });

test("ESVP Live : créer, rejoindre (code saisi à la main), voter, revoter, lire les résultats", async () => {
  const session = await creer();
  const saisie = `${session.pinCode.slice(0, 3)} ${session.pinCode.slice(3)}`.toLowerCase();
  assert.deepEqual(await (await poster("/api/sessions/join", { pinCode: saisie })).json(), { id: session.id, name: "Atelier" });
  for (const userId of ["a", "b", "a"]) {
    assert.equal((await poster(`/api/sessions/${session.id}/votes`, { userId, profile: "EXPLORER" })).status, 200);
  }
  const resultats = `${base}/api/sessions/${session.id}/results`;
  assert.equal((await (await fetch(resultats, avecCle(session.facilitatorKey))).json()).results.EXPLORER, 2);
  assert.match((await fetch(`${resultats}?format=csv`, avecCle(session.facilitatorKey))).headers.get("content-type"), /text\/csv/);
  assert.equal((await poster("/api/sessions/join", { pinCode: "ZZZZZZ" })).status, 404);
});

test("ESVP Live : résultats et suppression réservés à l'animateur", async () => {
  const session = await creer();
  const url = `${base}/api/sessions/${session.id}`;
  for (const options of [{}, avecCle("mauvaise")]) {
    assert.equal((await fetch(`${url}/results`, options)).status, 403);
    assert.equal((await fetch(`${url}/results?format=csv`, options)).status, 403);
    assert.equal((await fetch(url, { ...options, method: "DELETE" })).status, 403);
  }
  assert.equal((await fetch(url, avecCle(session.facilitatorKey, { method: "DELETE" }))).status, 204);
  assert.equal((await fetch(`${url}/results`, avecCle(session.facilitatorKey))).status, 404);
  assert.equal((await poster("/api/sessions/join", { pinCode: session.pinCode })).status, 404);
});

test("ESVP Live : un profil inventé est refusé", async () => {
  const session = await creer();
  assert.equal((await poster(`/api/sessions/${session.id}/votes`, { userId: "a", profile: "PIRATE" })).status, 400);
});

test("Mood Swing : créer, voter, revoter ; résultats, historique et suppression réservés à l'animateur", async () => {
  const racine = "/api/mood-swing/sessions";
  const session = await (await poster(racine, { name: "Atelier" })).json();
  assert.deepEqual(await (await poster(`${racine}/join`, { pinCode: session.pinCode })).json(), { id: session.id, name: "Atelier" });
  assert.equal((await poster("/api/sessions/join", { pinCode: session.pinCode })).status, 404); // l'autre outil
  for (const [userId, level] of [["a", 7], ["b", 7], ["a", 4], ["a", 4]]) {
    assert.equal((await poster(`${racine}/${session.id}/votes`, { userId, level })).status, 200);
  }
  for (const level of [0, 11, 5.5, "7", null]) {
    assert.equal((await poster(`${racine}/${session.id}/votes`, { userId: "a", level })).status, 400, String(level));
  }
  const url = `${base}${racine}/${session.id}`;
  assert.equal((await fetch(`${url}/results`)).status, 403);
  const { current, history } = await (await fetch(`${url}/results`, avecCle(session.facilitatorKey))).json();
  assert.equal(current.averageMood, 5.5);
  assert.deepEqual(history.map((h) => h.averageMood), [7, 7, 5.5]); // revoter pareil n'ajoute rien
  assert.equal((await (await fetch(`${url}/results?since=2`, avecCle(session.facilitatorKey))).json()).history.length, 1);
  assert.match(await (await fetch(`${url}/results?format=csv`, avecCle(session.facilitatorKey))).text(), /Average Mood,5\.5/);
  assert.equal((await fetch(url, { method: "DELETE" })).status, 403);
  assert.equal((await fetch(url, avecCle(session.facilitatorKey, { method: "DELETE" }))).status, 204);
  assert.equal((await poster(`${racine}/join`, { pinCode: session.pinCode })).status, 404);
});
