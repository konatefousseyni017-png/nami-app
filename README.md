# NAMI

Application web installable (PWA) pour regarder gratuitement des animés, films et séries autorisés. React, TypeScript, sans serveur.

## Sur ordinateur

Installer [Node.js 22 ou plus](https://nodejs.org), puis, dans ce dossier :

```
npm install
npm start
```

Ouvrir l'adresse affichée. L'adresse « Network » marche aussi sur un iPhone du même Wi-Fi, mais l'installation hors connexion demande une adresse HTTPS (ci-dessous).

## Mettre en ligne gratuitement (GitHub Pages)

1. Envoyer ce dossier dans un dépôt GitHub public, branche `main`.
2. Dans **Settings › Pages**, choisir **Source : GitHub Actions**.
3. Dans **Actions › NAMI**, lancer **Run workflow**. L'adresse du site s'affiche à la fin.

Le même automatisme vérifie les sources chaque jour et republie le catalogue.

Facultatif : ajouter le secret `YT_API_KEY` (clé gratuite « YouTube Data API v3 ») dans **Settings › Secrets and variables › Actions** pour découvrir les nouveaux épisodes des chaînes officielles, dont Détective Conan en français.

## Sources

| Source | Contenu | Vérification quotidienne |
|---|---|---|
| Internet Archive | Films libres, téléchargeables | Lecture des premiers octets |
| Chaînes YouTube officielles | Séries animées | Existence, intégration autorisée, nom de la chaîne |
| ONF | Films gratuits, surtout en français | Présence d'une vidéo dans le lecteur public |

Ajouter un titre : `scripts/sources.config.json`, puis `npm run sources`. N'y mettre que des éditeurs identifiés ou des œuvres libres.

Fiches : Jikan (relais automatique : AniList) et TMDB avec une clé personnelle saisie dans Profil.

## Organisation

- `src/api` catalogues et sources ; `src/player` lecteurs ; `src/pages` écrans ; `src/lib` données locales
- `scripts/refresh.mjs` robot des sources ; `tests` tests (`npm test`)
