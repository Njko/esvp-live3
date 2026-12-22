import test from "node:test";
import assert from "node:assert/strict";
import { fauxReseau } from "./faux-reseau.js";
import { animer, nouvelleSession, participer } from "../site/js/liaison-p2p.js";
import { nouveauJeton, total } from "../site/js/session.js";

const calme = () => new Promise((ok) => setTimeout(ok, 15));

/** Un atelier : ce que chaque appareil enregistre survit à la fermeture de sa page. */
function atelier(t, { max, outil = "esvp" } = {}) {
  const client = fauxReseau();
  const ouverts = [];
  t.after(() => ouverts.forEach((l) => l.fermer()));
  const disque = { session: JSON.stringify(nouvelleSession("K7PX4M", "Atelier", outil)) };
  return {
    disque,
    animateur() {
      const session = JSON.parse(disque.session);
      const liaison = animer({ rejoindre: client(), session, sauver: () => (disque.session = JSON.stringify(session)), max });
      ouverts.push(liaison);
      return liaison;
    },
    telephone(memoire = {}) {
      memoire.profil ??= JSON.stringify({ jeton: nouveauJeton() });
      const profil = JSON.parse(memoire.profil);
      const liaison = participer({ rejoindre: client(), profil, sauver: () => (memoire.profil = JSON.stringify(profil)), renvoi: 5, maintenant: () => 1000 });
      ouverts.push(liaison);
      return { ...liaison, profil, memoire };
    },
  };
}

test("rejoindre, voter, changer d'avis : un seul vote compté, heure de prise en compte reçue", async (t) => {
  const a = atelier(t);
  const animateur = a.animateur();
  const tel = a.telephone();
  await calme();
  assert.equal(tel.statut(), "relie");
  assert.equal(tel.profil.nom, "Atelier");
  assert.equal(animateur.relies(), 1);
  tel.voter("EXPLORER");
  assert.equal(tel.enAttente(), true);
  await calme();
  assert.equal(tel.enAttente(), false);
  assert.equal(tel.profil.recuA, 1000);
  tel.voter("PRISONER");
  await calme();
  assert.deepEqual(animateur.resultats(), { EXPLORER: 0, SHOPPER: 0, VACATIONER: 0, PRISONER: 1 });
});

test("participant arrivé avant l'animateur : relié dès que la session s'ouvre", async (t) => {
  const a = atelier(t);
  const tel = a.telephone();
  await calme();
  assert.equal(tel.statut(), "recherche");
  a.animateur();
  await calme();
  assert.equal(tel.statut(), "relie");
});

test("recharger les deux pages : aucun vote perdu, aucun compté deux fois", async (t) => {
  const a = atelier(t);
  let animateur = a.animateur();
  let tel = a.telephone();
  await calme();
  tel.voter("SHOPPER");
  await calme();
  tel.fermer();
  tel = a.telephone(tel.memoire);
  await calme();
  assert.equal(tel.enAttente(), false);
  tel.voter("VACATIONER");
  await calme();
  animateur.fermer();
  animateur = a.animateur();
  await calme();
  assert.equal(tel.statut(), "relie");
  assert.equal(animateur.resultats().VACATIONER, 1);
  assert.equal(total(animateur.resultats()), 1);
});

test("vote pendant l'absence de l'animateur : gardé, même après rechargement, puis envoyé", async (t) => {
  const a = atelier(t);
  const animateur = a.animateur();
  let tel = a.telephone();
  await calme();
  animateur.fermer();
  await calme();
  assert.equal(tel.statut(), "absent");
  tel.voter("EXPLORER");
  tel.fermer();
  tel = a.telephone(tel.memoire);
  await calme();
  assert.equal(tel.enAttente(), true);
  const retour = a.animateur();
  await calme();
  assert.equal(tel.enAttente(), false);
  assert.equal(retour.resultats().EXPLORER, 1);
});

test("41e participant : prévenu que la session est complète ; les 40 premiers reviennent librement", async (t) => {
  const a = atelier(t);
  const animateur = a.animateur();
  const tels = [];
  for (let i = 0; i < 40; i++) tels.push(a.telephone());
  await calme();
  tels.forEach((tel) => tel.voter("EXPLORER"));
  await calme();
  const enTrop = a.telephone();
  await calme();
  assert.equal(enTrop.statut(), "plein");
  assert.equal(animateur.resultats().EXPLORER, 40);
  tels[0].fermer();
  const revenu = a.telephone(tels[0].memoire);
  await calme();
  assert.equal(revenu.statut(), "relie");
  assert.equal(total(animateur.resultats()), 40);
});

test("suppression : les téléphones reliés l'apprennent", async (t) => {
  const a = atelier(t);
  const animateur = a.animateur();
  const tel = a.telephone();
  await calme();
  await animateur.supprimer();
  assert.equal(tel.statut(), "finie");
});

test("messages mal formés ou d'un faux animateur : ignorés", async (t) => {
  const client = fauxReseau();
  const session = nouvelleSession("K7PX4M", "Atelier", "esvp");
  const animateur = animer({ rejoindre: client(), session, sauver() {} });
  const intrus = client()("accueil");
  const bonjour = intrus.makeAction("bonjour");
  const invitation = intrus.makeAction("invitation");
  const profil = { jeton: nouveauJeton() };
  const tel = participer({ rejoindre: client(), profil, sauver() {}, renvoi: 5 });
  t.after(() => [animateur, tel].forEach((l) => l.fermer()));
  await calme();
  for (const mauvais of [null, {}, { jeton: 12 }, { jeton: "x" }]) bonjour.send(mauvais);
  invitation.send({ hote: nouveauJeton(), nom: "Piège" });
  await calme();
  assert.equal(session.participants.length, 1);
  assert.equal(profil.hote, session.hote);
  assert.equal(profil.nom, "Atelier");
});

test("Mood Swing : le téléphone apprend l'outil, l'historique garde chaque changement et survit au rechargement", async (t) => {
  const a = atelier(t, { outil: "humeur" });
  const animateur = a.animateur();
  const [un, deux] = [a.telephone(), a.telephone()];
  await calme();
  assert.equal(un.profil.outil, "humeur");
  for (const [tel, niveau] of [[un, 8], [deux, 3], [un, 5]]) {
    tel.voter(niveau);
    await calme();
  }
  un.voter("EXPLORER"); // pas un choix de cet outil : ni compté, ni accusé
  await calme();
  assert.equal(un.enAttente(), true);
  animateur.fermer();
  const retour = a.animateur();
  assert.equal(total(retour.resultats()), 2);
  assert.deepEqual(retour.historique().map((h) => total(h.totaux)), [1, 2, 2]);
  assert.equal(retour.historique().at(-1).totaux[5], 1);
});
