// Écran de l'animateur : inviter les participants, voir les résultats en direct, exporter, supprimer.

import { annoncer, dessinerQr, esc, garderEcranAllume, laisserEcranDormir } from "./outils-ecran.js";
import { t } from "./i18n.js";
import { animer as animerP2p, rejoindreTrystero } from "./liaison-p2p.js";
import { animer as animerServeur } from "./liaison-serveur.js";
import { PARTICIPANTS_MAX_P2P } from "./mode.js";
import { ENTETES_CSV, exporterCsv, nomFichierCsv, PROFILS, total } from "./session.js";
import { ecrire, effacer, lire } from "./stockage.js";

const pluriel = (cle, n) => t(`animation.${cle}${n > 1 ? "Plusieurs" : "Un"}`, { n });

/**
 * Une session en pair-à-pair ne s'anime que dans un onglet : deux copies s'effaceraient l'une l'autre.
 * Attend le verrou, puis le garde jusqu'à l'appel de la fonction renvoyée. surAttente : déjà pris ailleurs.
 */
async function prendreVerrou(code, surAttente, signal) {
  if (!navigator.locks) return () => {};
  const nom = `esvp-live:anim:${code}`;
  const demander = (options) =>
    new Promise((ok, ko) => {
      navigator.locks
        .request(nom, options, (verrou) => {
          if (!verrou) return ok(null);
          return new Promise((liberer) => ok(liberer));
        })
        .catch(ko);
    });
  const libre = await demander({ ifAvailable: true });
  if (libre) return libre;
  surAttente();
  return demander({ signal });
}

export function ecranAnimation(racine, { mode, code }) {
  if (!lire(`anim:${code}`)) {
    racine.innerHTML = `<section class="etroit"><h1>${t("animation.absente")}</h1><p>${t("animation.absenteAide")}</p><p><a class="btn btn-laiton" href="#/esvp">${t("animation.retour")}</a></p></section>`;
    return {};
  }
  const depart = new AbortController(); // l'écran a été quitté
  let liaison = null;
  let liberer = null;
  let session = null;
  let echecSauvegarde = false;
  let echecLiaison = false;
  let redessiner = () => {}; // après un changement de langue, sans couper la liaison

  const surRetour = () => garderEcranAllume();

  async function demarrer() {
    try {
      if (mode === "p2p") {
        liberer = await prendreVerrou(code, () => {
          redessiner = dessinerAttente;
          redessiner();
        }, depart.signal);
        if (depart.signal.aborted) return liberer?.();
      }
    } catch {
      return; // écran quitté pendant l'attente
    }
    session = lire(`anim:${code}`); // relue : un autre onglet a pu la modifier
    if (!session) return void (location.hash = "#/esvp");
    redessiner = () => {
      dessiner();
      actualiser();
    };
    dessiner();
    garderEcranAllume();
    document.addEventListener("visibilitychange", surRetour);
    try {
      if (mode === "p2p") {
        const rejoindre = await rejoindreTrystero(code);
        if (depart.signal.aborted) return;
        liaison = animerP2p({ rejoindre, session, sauver, surChange: actualiser });
      } else {
        liaison = animerServeur({ session, surChange: actualiser });
      }
    } catch {
      echecLiaison = true;
    }
    actualiser();
  }

  function dessinerAttente() {
    racine.innerHTML = `<section class="etroit"><h1>${t("animation.dejaOuverte")}</h1><p>${t("animation.dejaOuverteAide")}</p></section>`;
  }

  function sauver() {
    echecSauvegarde = !ecrire(`anim:${code}`, session);
  }

  function dessiner() {
    const adresse = `${location.origin}${location.pathname}#/rejoindre/${code}`;
    racine.innerHTML = `
      <section class="animation">
        <h1 class="titre-session">${esc(session.nom)}</h1>
        <div class="alerte" id="alerte" role="alert" hidden></div>
        <div class="plaque invitation">
          <div class="qr" id="qr" role="img" aria-label="${t("animation.qr")}"></div>
          <div>
            <h2>${t("animation.rejoindre")}</h2>
            <p>${t("animation.consigne", { adresse: esc(location.host + location.pathname) })}</p>
            <p class="creux code">${esc(code)}</p>
            <button type="button" class="btn" id="copier">${t("animation.copier")}</button>
          </div>
        </div>
        <div class="plaque resultats">
          <div class="plaque-tete">
            <h2>${t("animation.resultats")}</h2>
            <button type="button" class="btn" id="masquer" aria-expanded="true" aria-controls="barres">${t("animation.masquer")}</button>
          </div>
          <p id="total"></p>
          <ul class="barres" id="barres">
            ${PROFILS.map((p) => `<li class="barre-vote" data-profil="${p}"><strong>${t(`esvp.${p}.nom`)}</strong><span class="creux piste" aria-hidden="true"></span><span class="nombre">0</span></li>`).join("")}
          </ul>
        </div>
        <div class="actions">
          <button type="button" class="btn btn-laiton" id="exporter">${t("animation.exporter")}</button>
          <button type="button" class="btn" id="supprimer">${t("animation.supprimer")}</button>
        </div>
        <dialog class="plaque" id="confirmation" aria-labelledby="confirmation-titre">
          <h2 id="confirmation-titre">${t("animation.confirmerTitre")}</h2>
          <p>${t("animation.confirmerTexte")}</p>
          <p class="erreur" id="erreur-suppression" role="alert"></p>
          <div class="actions">
            <button type="button" class="btn btn-ghost" id="annuler" autofocus>${t("animation.annuler")}</button>
            <button type="button" class="btn btn-danger" id="confirmer">${t("animation.supprimer")}</button>
          </div>
        </dialog>
      </section>`;
    dessinerQr(racine.querySelector("#qr"), adresse);

    const barres = racine.querySelector("#barres");
    const boutonMasquer = racine.querySelector("#masquer");
    boutonMasquer.addEventListener("click", () => {
      barres.hidden = !barres.hidden;
      boutonMasquer.setAttribute("aria-expanded", String(!barres.hidden));
      boutonMasquer.textContent = t(barres.hidden ? "animation.montrer" : "animation.masquer");
    });
    racine.querySelector("#copier").addEventListener("click", async (e) => {
      try {
        await navigator.clipboard.writeText(adresse);
        e.target.textContent = t("animation.copie");
        annoncer(t("animation.copie"));
        setTimeout(() => (e.target.textContent = t("animation.copier")), 2000);
      } catch {
        // Presse-papiers interdit (instance en HTTP simple) : le lien est montré pour être copié à la main.
        e.target.replaceWith(Object.assign(document.createElement("p"), { className: "lien-brut", textContent: adresse }));
      }
    });
    racine.querySelector("#exporter").addEventListener("click", telechargerCsv);
    const dialogue = racine.querySelector("#confirmation");
    racine.querySelector("#supprimer").addEventListener("click", () => dialogue.showModal());
    racine.querySelector("#annuler").addEventListener("click", () => dialogue.close());
    racine.querySelector("#confirmer").addEventListener("click", supprimer);
  }

  const resultats = () => liaison?.resultats() ?? Object.fromEntries(PROFILS.map((p) => [p, 0]));

  /** Met à jour les nombres sans redessiner l'écran : focus et boîte de dialogue restent en place. */
  function actualiser() {
    if (depart.signal.aborted) return;
    const totaux = resultats();
    const votes = total(totaux);
    for (const ligne of racine.querySelectorAll(".barre-vote")) {
      const n = totaux[ligne.dataset.profil];
      ligne.querySelector(".nombre").textContent = n;
      ligne.style.setProperty("--part", votes ? n / votes : 0);
    }
    const relies = liaison?.relies() ?? null;
    racine.querySelector("#total").textContent =
      pluriel("votes", votes) + (relies === null ? "" : ` ${pluriel("relies", relies)}`);

    const complet = mode === "p2p" && session.participants.length >= PARTICIPANTS_MAX_P2P;
    const alerte =
      echecLiaison ? "alerteLiaison"
      : echecSauvegarde ? "alerteSauvegarde"
      : liaison?.statut() === "finie" ? "alerteFinie"
      : liaison?.statut() === "horsligne" ? "alerteHorsLigne"
      : complet ? "alerteComplet"
      : null;
    const zone = racine.querySelector("#alerte");
    const texte = alerte ? t(`animation.${alerte}`, { max: PARTICIPANTS_MAX_P2P }) : "";
    if (zone.textContent !== texte) zone.textContent = texte;
    zone.hidden = !alerte;
  }

  function telechargerCsv() {
    const entetes = Object.fromEntries(Object.keys(ENTETES_CSV).map((k) => [k, t(`csv.${k}`)]));
    const contenu = exporterCsv({ nom: session.nom, totaux: resultats() }, entetes, (p) => t(`esvp.${p}.nom`));
    const url = URL.createObjectURL(new Blob([contenu], { type: "text/csv;charset=utf-8" }));
    Object.assign(document.createElement("a"), { href: url, download: nomFichierCsv(session.nom) }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function supprimer(e) {
    e.target.disabled = true;
    try {
      await liaison?.supprimer();
      effacer(`anim:${code}`);
      location.hash = "#/esvp";
    } catch {
      e.target.disabled = false;
      racine.querySelector("#erreur-suppression").textContent = t("animation.erreurSuppression");
    }
  }

  function fermer() {
    depart.abort();
    liaison?.fermer();
    liberer?.();
    document.removeEventListener("visibilitychange", surRetour);
    laisserEcranDormir();
  }

  demarrer();
  return { fermer, redessiner: () => redessiner() };
}
