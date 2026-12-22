// Nouvelle version du site : le service worker (sw.js) la détecte, un bandeau propose de recharger sans
// l'imposer. Sans effet hors contexte sécurisé (instance en HTTP simple).

const INTERVALLE_MS = 10 * 60 * 1000;

export function surveillerNouvelleVersion() {
  const bandeau = document.getElementById("maj");
  document.getElementById("maj-recharger").addEventListener("click", () => location.reload());
  document.getElementById("maj-plus-tard").addEventListener("click", () => (bandeau.hidden = true));

  if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
  // La première prise en main (première visite) n'est pas une mise à jour : pas de bandeau.
  let dejaControlee = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (dejaControlee) bandeau.hidden = false;
    dejaControlee = true;
  });
  navigator.serviceWorker
    .register("sw.js")
    .then((enregistrement) => {
      // Une page d'animateur reste ouverte longtemps : on vérifie aussi à chaque retour au premier plan.
      const verifier = () => enregistrement.update().catch(() => {});
      document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && verifier());
      setInterval(verifier, INTERVALLE_MS);
    })
    .catch(() => {});
}
