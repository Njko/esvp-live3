// La liaison du mode serveur, contre la vraie application Express.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { app } from "../serveur/app.js";
import { animer, creerSession, participer } from "../site/js/liaison-serveur.js";
import { nouveauJeton, total } from "../site/js/session.js";

let serveur;
let enPanne = false;
let base;
before(async () => {
  serveur = app.listen(0, "127.0.0.1");
  await new Promise((ok) => serveur.once("listening", ok));
  base = `http://127.0.0.1:${serveur.address().port}/`;
});
after(() => serveur.close());

const appel = (chemin, options) => (enPanne ? Promise.reject(new TypeError("réseau coupé")) : fetch(base + chemin, options));
const attendre = async (condition) => {
  for (let i = 0; i < 200 && !condition(); i++) await new Promise((ok) => setTimeout(ok, 10));
  assert.ok(condition(), String(condition));
};
const telephone = (code, profil = { jeton: nouveauJeton() }) => ({ profil, ...participer({ code, profil, sauver() {}, fetch: appel, renvoi: 10 }) });

test("session complète : voter, changer d'avis, recharger, supprimer", async (t) => {
  const session = await creerSession("Atelier", "esvp", appel);
  const animateur = animer({ session, fetch: appel, intervalle: 10 });
  const [un, deux] = [telephone(session.code), telephone(session.code)];
  t.after(() => [animateur, un, deux].forEach((l) => l.fermer()));
  un.voter("EXPLORER"); // avant même d'avoir trouvé la session
  un.voter("PRISONER");
  deux.voter("SHOPPER");
  await attendre(() => total(animateur.resultats()) === 2 && !un.enAttente() && !deux.enAttente());
  assert.equal(animateur.resultats().PRISONER, 1);
  assert.ok(un.profil.recuA);

  un.fermer();
  const revenu = telephone(session.code, un.profil);
  t.after(() => revenu.fermer());
  revenu.voter("VACATIONER");
  await attendre(() => animateur.resultats().VACATIONER === 1);
  assert.equal(total(animateur.resultats()), 2);

  await animateur.supprimer();
  deux.voter("EXPLORER");
  await attendre(() => deux.statut() === "finie");
});

test("coupure : le vote part au retour du réseau, l'animateur est prévenu", async (t) => {
  const session = await creerSession("Atelier", "esvp", appel);
  const animateur = animer({ session, fetch: appel, intervalle: 10 });
  const tel = telephone(session.code);
  t.after(() => {
    enPanne = false;
    [animateur, tel].forEach((l) => l.fermer());
  });
  await attendre(() => tel.statut() === "relie");
  enPanne = true;
  tel.voter("EXPLORER");
  await attendre(() => tel.statut() === "absent" && animateur.statut() === "horsligne");
  enPanne = false;
  await attendre(() => animateur.statut() === "ok" && animateur.resultats().EXPLORER === 1 && !tel.enAttente());
});

test("code inconnu", async (t) => {
  const tel = telephone("ZZZZZZ");
  t.after(() => tel.fermer());
  await attendre(() => tel.statut() === "inconnue");
});

test("plus de 40 participants : tous acceptés", async (t) => {
  const session = await creerSession("Convention", "esvp", appel);
  const tels = Array.from({ length: 60 }, () => telephone(session.code));
  const animateur = animer({ session, fetch: appel, intervalle: 10 });
  t.after(() => [animateur, ...tels].forEach((l) => l.fermer()));
  tels.forEach((tel) => tel.voter("EXPLORER"));
  await attendre(() => animateur.resultats().EXPLORER === 60);
});

test("Mood Swing : outil trouvé d'après le code, historique reçu par morceaux sans doublon", async (t) => {
  const session = await creerSession("Atelier", "humeur", appel);
  const animateur = animer({ session, fetch: appel, intervalle: 10 });
  const tel = telephone(session.code);
  t.after(() => [animateur, tel].forEach((l) => l.fermer()));
  await attendre(() => tel.statut() === "relie");
  assert.equal(tel.profil.outil, "humeur");
  for (const niveau of [2, 9, 6]) {
    tel.voter(niveau);
    await attendre(() => animateur.resultats()[niveau] === 1);
  }
  assert.deepEqual(animateur.historique().map((h) => Object.keys(h.totaux).find((n) => h.totaux[n])), ["2", "9", "6"]);
  assert.ok(Math.abs(animateur.historique()[0].t - Date.now()) < 60000);
});
