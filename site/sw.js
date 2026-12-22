// Service worker : détecte les nouvelles versions du site et garde ses fichiers en cache (secours sans réseau).
// Incrémenter VERSION à chaque mise en ligne qui modifie un fichier du site : c'est ce changement
// d'octets dans sw.js qui fait apparaître le bandeau « nouvelle version » sur les pages ouvertes.
const VERSION = "v5";
// Les sites de njko.github.io partagent la même origine, donc les mêmes caches (prono-party y a les
// siens) : celui-ci est préfixé, et seuls ses propres anciens caches sont supprimés.
const PREFIXE = "esvp-live-";
const CACHE = PREFIXE + VERSION;
// Fichiers préchargés : tous doivent exister (tests/sw.test.js), sinon l'installation échoue.
const ASSETS = [
  "./",
  "css/rouage.css",
  "css/style.css",
  "fonts/AlegreyaSans-400.woff2",
  "fonts/AlegreyaSans-500.woff2",
  "fonts/AlegreyaSans-700.woff2",
  "fonts/BigShouldersDisplay.woff2",
  "fonts/IBMPlexMono-400.woff2",
  "fonts/IBMPlexMono-500.woff2",
  "js/accueil.js",
  "js/animation.js",
  "js/app.js",
  "js/creation.js",
  "js/humeur.js",
  "js/i18n.js",
  "js/liaison-p2p.js",
  "js/liaison-serveur.js",
  "js/maj.js",
  "js/mode.js",
  "js/outils-ecran.js",
  "js/relais.js",
  "js/resultats.js",
  "js/session.js",
  "js/stockage.js",
  "js/textes/en.js",
  "js/textes/fr.js",
  "js/turn.js",
  "js/vote-outils.js",
  "js/vote.js",
  "vendor/qrcode.min.js",
  "vendor/trystero.min.js",
  "manifest.webmanifest",
  "icons/logo.svg",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
];
const ADRESSES = new Set(ASSETS.map((f) => new URL(f, self.registration.scope).href));

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cles) => Promise.all(cles.filter((c) => c.startsWith(PREFIXE) && c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

// Réseau d'abord (toujours la dernière version publiée), cache en secours.
self.addEventListener("fetch", (event) => {
  // Seuls les fichiers du site sont gérés : sur une instance, l'API et les anciens écrans passent tels quels.
  const adresse = event.request.url.split(/[?#]/)[0];
  if (event.request.method !== "GET" || !ADRESSES.has(adresse)) return;
  event.respondWith(
    // « no-cache » revalide auprès du serveur : pas d'ancien fichier servi par le cache HTTP.
    fetch(event.request, { cache: "no-cache" })
      .then((reponse) => {
        // Seules les réponses complètes vont en cache (GitHub Pages a déjà servi des fichiers vides).
        if (reponse.status === 200 && reponse.headers.get("content-length") !== "0") {
          const copie = reponse.clone();
          caches.open(CACHE).then((cache) => cache.put(adresse, copie));
        }
        return reponse;
      })
      .catch(() => caches.match(adresse))
  );
});
