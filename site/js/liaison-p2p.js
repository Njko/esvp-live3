// Liaison pair-à-pair (WebRTC, bibliothèque Trystero). Topologie en étoile : un téléphone ne garde de
// liaison qu'avec l'animateur, dont la page détient la session.
//
//   1. Accueil : l'animateur et les nouveaux venus rejoignent la salle « <code>-accueil ». L'animateur
//      envoie « invitation » à chaque arrivant, qui lui répond « bonjour » avec son jeton.
//   2. L'animateur lui donne une salle à lui, au nom tiré au hasard (« place »), et l'y attend. Le
//      téléphone quitte l'accueil ; il retournera directement dans sa salle après une coupure.
//   3. Dans la salle : « etat » (animateur → téléphone), puis « vote » et son accusé « recu ».
//      Un vote non accusé repart à chaque retour de l'animateur, et régulièrement.
//
// Le téléphone ne donne son jeton et son vote qu'à l'animateur qui l'a invité en premier (hote).
// `rejoindre(salle)` ouvre une salle : Trystero en vrai, un faux réseau dans les tests.

import { PARTICIPANTS_MAX_P2P } from "./mode.js";
import { RELAIS } from "./relais.js";
import { choixValide, compter, jetonValide, lireOutil, nettoyerNom, noterVote, nouveauJeton } from "./session.js";
import { serveursTurn } from "./turn.js";

const APP_ID = "njko.github.io/esvp-live";
/** Intervalle de renvoi d'un vote qui n'a pas été accusé. */
const RENVOI_MS = 5000;

/** Ouvre les salles d'une session avec Trystero ; le code sert de mot de passe à la mise en relation. */
export async function rejoindreTrystero(code) {
  const [{ joinRoom }, turnConfig] = await Promise.all([import("../vendor/trystero.min.js"), serveursTurn()]);
  return (salle) =>
    joinRoom(
      { appId: APP_ID, password: code, identity: "none", relayConfig: { urls: RELAIS, warnOnRelayFailure: false }, turnConfig },
      `${code}-${salle}`
    );
}

// Trystero passe aux écouteurs un objet { peerId, … } ; on n'en garde que l'identifiant.
const idPair = (pair) => (typeof pair === "string" ? pair : pair?.peerId);
const envoyer = (action, donnees, cible) => Promise.resolve(action.send(donnees, { target: cible })).catch(() => {});

/**
 * Session telle que l'animateur l'enregistre : un participant = { jeton, salle, vote? } ; historique = les
 * changements de Mood Swing (humeur.js).
 */
export const nouvelleSession = (code, nom, outil) => ({ code, nom, outil, hote: nouveauJeton(), participants: [], historique: [] });

/** Côté animateur : tient la session et enregistre chaque vote (sauver) avant de l'accuser. */
export function animer({ rejoindre, session, sauver, surChange = () => {}, max = PARTICIPANTS_MAX_P2P, maintenant = Date.now }) {
  const salles = new Map(); // nom de la salle → { room, etat, pairs }
  let ferme = false;
  const outil = lireOutil(session.outil);
  const infos = () => ({ hote: session.hote, nom: session.nom, outil });
  const resultats = () => compter(session.participants.map((p) => p.vote), outil);

  const accueil = rejoindre("accueil");
  const invitation = accueil.makeAction("invitation");
  const bonjour = accueil.makeAction("bonjour");
  const place = accueil.makeAction("place");
  accueil.onError?.(() => {});
  accueil.onPeerJoin((p) => envoyer(invitation, infos(), idPair(p)));

  bonjour.onMessage((data, expediteur) => {
    if (ferme || !jetonValide(data?.jeton)) return;
    const pair = idPair(expediteur);
    let participant = session.participants.find((p) => p.jeton === data.jeton);
    if (!participant) {
      if (session.participants.length >= max) return void envoyer(place, { hote: session.hote, plein: true }, pair);
      participant = { jeton: data.jeton, salle: nouveauJeton() };
      session.participants.push(participant);
      sauver();
    }
    ouvrir(participant);
    envoyer(place, { hote: session.hote, salle: participant.salle }, pair);
    surChange();
  });

  function ouvrir(participant) {
    if (salles.has(participant.salle)) return;
    const room = rejoindre(participant.salle);
    const etat = room.makeAction("etat");
    const vote = room.makeAction("vote");
    const recu = room.makeAction("recu");
    const pairs = new Set();
    room.onError?.(() => {});
    room.onPeerJoin((p) => {
      pairs.add(idPair(p));
      envoyer(etat, infos(), idPair(p));
      surChange();
    });
    room.onPeerLeave((p) => {
      pairs.delete(idPair(p));
      surChange();
    });
    vote.onMessage((data, expediteur) => {
      if (ferme || !choixValide(outil, data?.choix)) return;
      if (participant.vote !== data.choix) {
        participant.vote = data.choix;
        if (outil === "humeur") session.historique.push({ t: maintenant(), totaux: resultats() });
        sauver();
      }
      envoyer(recu, { n: data.n }, idPair(expediteur));
      surChange();
    });
    salles.set(participant.salle, { room, etat, pairs });
  }

  session.participants.forEach(ouvrir);

  function fermer() {
    ferme = true;
    accueil.leave();
    salles.forEach(({ room }) => room.leave());
  }

  return {
    resultats,
    historique: () => session.historique ?? [],
    /** Participants dont le téléphone est relié en ce moment. */
    relies: () => [...salles.values()].filter((s) => s.pairs.size).length,
    statut: () => "ok",
    fermer,
    /** Prévient les téléphones reliés que la session est finie, puis ferme tout. */
    async supprimer() {
      ferme = true;
      await Promise.all([...salles.values()].flatMap(({ etat, pairs }) => [...pairs].map((p) => envoyer(etat, { hote: session.hote, fin: true }, p))));
      await new Promise((ok) => setTimeout(ok, 300)); // laisse partir les derniers messages
      fermer();
    },
  };
}

/**
 * Côté participant. profil : { jeton, hote?, nom?, outil?, salle?, envoye?, recu?, recuA? }, enregistré par sauver().
 * statut() : « recherche », « relie », « absent » (animateur injoignable), « plein » ou « finie ».
 */
export function participer({ rejoindre, profil, sauver, surChange = () => {}, renvoi = RENVOI_MS, maintenant = Date.now }) {
  let statut = "recherche";
  let room = null;
  let actionVote = null;
  let pairHote = null;
  let ferme = false;

  const changer = (nouveau) => {
    statut = nouveau;
    surChange();
  };
  const estHote = (data) => jetonValide(data?.hote) && (!profil.hote || profil.hote === data.hote);
  const enAttente = () => Boolean(profil.envoye) && profil.envoye.n !== profil.recu?.n;
  const envoyerVote = () => pairHote && actionVote && enAttente() && envoyer(actionVote, profil.envoye, pairHote);

  function quitter() {
    room?.leave();
    room = null;
    actionVote = null;
    pairHote = null;
  }

  function allerAccueil() {
    const accueil = rejoindre("accueil");
    room = accueil;
    const invitation = accueil.makeAction("invitation");
    const bonjour = accueil.makeAction("bonjour");
    const place = accueil.makeAction("place");
    accueil.onError?.(() => {});
    invitation.onMessage((data, expediteur) => {
      if (ferme || room !== accueil || !estHote(data)) return;
      profil.hote = data.hote;
      profil.nom = nettoyerNom(data.nom);
      profil.outil = lireOutil(data.outil);
      sauver();
      envoyer(bonjour, { jeton: profil.jeton }, idPair(expediteur));
    });
    place.onMessage((data) => {
      if (ferme || room !== accueil || !profil.hote || !estHote(data)) return;
      if (data.plein) {
        quitter();
        return changer("plein");
      }
      if (!jetonValide(data.salle)) return;
      profil.salle = data.salle;
      sauver();
      quitter();
      allerSalle();
    });
  }

  function allerSalle() {
    const salle = rejoindre(profil.salle);
    room = salle;
    const etat = salle.makeAction("etat");
    actionVote = salle.makeAction("vote");
    const recu = salle.makeAction("recu");
    salle.onError?.(() => {});
    etat.onMessage((data, expediteur) => {
      if (ferme || room !== salle || !estHote(data)) return;
      if (data.fin) {
        quitter();
        return changer("finie");
      }
      profil.nom = nettoyerNom(data.nom);
      profil.outil = lireOutil(data.outil);
      sauver();
      pairHote = idPair(expediteur);
      changer("relie");
      envoyerVote();
    });
    recu.onMessage((data, expediteur) => {
      if (ferme || idPair(expediteur) !== pairHote || !enAttente() || data?.n !== profil.envoye.n) return;
      profil.recu = profil.envoye;
      profil.recuA = maintenant();
      sauver();
      surChange();
    });
    salle.onPeerLeave((p) => {
      if (room !== salle || idPair(p) !== pairHote) return;
      pairHote = null;
      changer("absent");
    });
  }

  if (profil.salle) allerSalle();
  else allerAccueil();
  const minuteur = setInterval(envoyerVote, renvoi);

  return {
    statut: () => statut,
    enAttente,
    voter(choix) {
      noterVote(profil, choix);
      sauver();
      envoyerVote();
      surChange();
    },
    fermer() {
      ferme = true;
      clearInterval(minuteur);
      quitter();
    },
  };
}
