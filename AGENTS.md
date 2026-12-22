# Consignes pour les agents de code

Deux outils de vote pour ateliers (ESVP Live, Mood Swing), utilisables en pair-à-pair sur GitHub Pages ou avec une instance Express. Une seule interface sert les deux modes.

## Structure

| Chemin | Rôle |
| --- | --- |
| `site/` | Site statique commun aux deux modes : HTML, CSS et modules ES, sans dépendance ni étape de build |
| `site/js/app.js` | Point d'entrée et routeur (fragment d'URL `#/…`) |
| `site/js/mode.js` | Mode lu dans la balise `esvp-mode` (`p2p` ou `serveur`) |
| `site/js/textes/` | Textes français et anglais, mêmes clés dans les deux fichiers |
| `site/sw.js` | Service worker : réseau d'abord, cache en secours, détection des nouvelles versions |
| `serveur/app.js` | Application Express : API, documentation Swagger, site en mode serveur |
| `server.js` | Démarrage d'une instance (HTTP, HTTPS) |
| `anciens-ecrans/` | Écrans d'origine, servis en mode serveur jusqu'à la migration de chaque outil |
| `tests/` | Tests `node --test` |

## Règles

- **Nouvelle version** : à chaque modification d'un fichier de `site/`, incrémenter `VERSION` dans `site/sw.js`. Un nouveau module de `site/js/` s'ajoute à `ASSETS`.
- **Chemins relatifs** dans `site/` : GitHub Pages publie dans le sous-dossier `/espv-live3/`.
- **Stockage préfixé** : clés `esvp:…` dans `localStorage`, caches `esvp-live-…`. Tous les sites de `njko.github.io` partagent la même origine.
- **CSP stricte** : aucun autre domaine contacté, pas de script ni de style écrit dans le HTML.
- **Textes** : jamais en dur dans les écrans, toujours par `t("clé")`, en français et en anglais.
- **Anonymat** : ne jamais demander ni afficher de nom de participant ; seul l'animateur voit les résultats, sous forme de totaux.
- Lancer `npm test` après toute modification.
