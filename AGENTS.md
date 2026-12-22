# Consignes pour les agents de code

Deux outils de vote pour ateliers (ESVP Live, Mood Swing), utilisables en pair-à-pair sur GitHub Pages ou avec une instance Express. Une seule interface sert les deux modes.

## Structure

| Chemin | Rôle |
| --- | --- |
| `site/` | Site statique commun aux deux modes : HTML, CSS et modules ES, sans étape de build |
| `site/js/app.js` | Point d'entrée et routeur (fragment d'URL `#/…`) |
| `site/js/mode.js` | Mode lu dans la balise `esvp-mode` (`p2p` ou `serveur`) |
| `site/js/session.js`, `humeur.js` | Règles communes (codes, décompte, CSV) et règles de Mood Swing (moyenne, relevés), partagées avec le serveur |
| `site/js/liaison-p2p.js`, `liaison-serveur.js` | Un module par mode, mêmes objets `animer` et `participer` : les écrans ne changent pas |
| `site/js/creation.js`, `animation.js`, `vote.js` | Écrans : créer ou rejoindre, animateur, participant |
| `site/js/resultats.js`, `vote-outils.js` | Ce qui diffère entre ESVP Live et Mood Swing : résultats de l'animateur, boutons de vote |
| `site/js/relais.js`, `turn.js` | Relais publics et TURN du pair-à-pair, repris dans la CSP |
| `site/vendor/` | Bibliothèques copiées telles quelles : Trystero (WebRTC) et QR code |
| `site/js/textes/` | Textes français et anglais, mêmes clés dans les deux fichiers |
| `site/css/rouage.css` | Jetons, polices et composants du design system Rouage (thème Atelier) |
| `site/css/style.css` | Mise en page des écrans, uniquement avec les jetons de `rouage.css` |
| `site/sw.js` | Service worker : réseau d'abord, cache en secours, détection des nouvelles versions |
| `serveur/app.js` | Application Express : API, documentation Swagger, site en mode serveur |
| `server.js` | Démarrage d'une instance (HTTP, HTTPS) |
| `tests/` | Tests `node --test` |

## Règles

- **Nouvelle version** : à chaque modification d'un fichier de `site/`, incrémenter `VERSION` dans `site/sw.js`. Un nouveau module de `site/js/` s'ajoute à `ASSETS`.
- **Chemins relatifs** dans `site/` : GitHub Pages publie dans le sous-dossier `/esvp-live3/`.
- **Stockage préfixé** : clés `esvp:…` dans `localStorage`, caches `esvp-live-…`. Tous les sites de `njko.github.io` partagent la même origine.
- **CSP stricte** : seuls les relais de `relais.js` et le TURN de `turn.js` sont contactés, pas de script ni de style écrit dans le HTML.
- **Design** : suivre [Rouage](https://claude.ai/artifact/EYX9LmgXkPBoig64UE1yqj). Une seule action `btn-laiton` par écran, `verdigris` pour un succès, `signal` pour un problème, codes et cotes en mono. Jamais de couleur en dur hors de `rouage.css`.
- **Textes** : jamais en dur dans les écrans, toujours par `t("clé")`, en français et en anglais.
- **Anonymat** : ne jamais demander ni afficher de nom de participant ; seul l'animateur voit les résultats, sous forme de totaux.
- **Votes** : enregistrer avant d'accuser réception, numéroter chaque envoi. Un rechargement ne doit ni perdre un vote ni en compter un deux fois.
- Travailler directement sur `main` : chaque push publie le site une fois les tests passés.
- Lancer `npm test` après toute modification.
