# NAMI

Application web installable (PWA) pour suivre et regarder des animés, films, séries et dramas, en français. Gratuite, sans compte, sans publicité, sans serveur. React et TypeScript.

NAMI sépare deux choses :

- **les fiches** (affiches, résumés, épisodes, calendrier) couvrent des milliers de titres ;
- **la lecture** n'existe que pour les vidéos libres ou diffusées gratuitement par leur éditeur, et pour tes propres fichiers.

Une fiche sans vidéo affiche « Indisponible en streaming ». Aucun lien ne sort de l'application.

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
3. Dans **Actions › NAMI**, lancer **Run workflow**. Mettre `300` la première fois pour remplir tout le catalogue de films.

Le même automatisme tourne chaque nuit : il relit les vidéos, retire celles qui ont disparu et actualise les fiches et les classements.

## Lecture (`src/streaming`, `scripts/sources`)

| Source | Contenu | Contrôle quotidien |
|---|---|---|
| Internet Archive | Œuvres du domaine public ou Creative Commons, téléchargeables | Lecture des premiers octets de chaque fichier |
| Office national du film du Canada | Films gratuits, surtout en français | Présence d'une vidéo dans le lecteur public |
| Tes vidéos | Fichiers ajoutés sur l'appareil | Aucun envoi sur Internet |

Ajouter un titre : une ligne dans `scripts/sources.config.json`, puis `npm run sources`. Plusieurs identifiants dans une langue donnent plusieurs lecteurs, avec bascule automatique.

Ajouter une source : un module dans `scripts/sources/`, puis son nom et son domaine dans `src/streaming/providers.ts` et dans la règle de sécurité de `vite.config.ts`. Seules les sources qui détiennent les droits de diffusion sont acceptées.

## Fiches (`src/metadata`)

| Service | Contenu | Clé |
|---|---|---|
| AniList, relais Jikan | Animés, calendrier, tendances | Non |
| TVmaze | Séries et dramas | Non |
| Wikipédia en français | Films, résumés, popularité | Non |
| AniSkip | Minutages des génériques | Non |
| TMDB | Affiches et notes des films | Facultative, saisie dans Profil et gardée sur l'appareil |

## Organisation

- `src/pages` écrans ; `src/player` lecteur ; `src/lib` données de l'appareil ; `src/components` éléments communs
- `scripts/refresh.mjs` vidéos ; `series.mjs`, `films.mjs`, `resumes.mjs`, `rankings.mjs` fiches, résumés et classements
- `npm test` tests ; `npm run build` version publiée, dans `dist`
