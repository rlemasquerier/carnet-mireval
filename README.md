# Carnet d'entraînement · Mireval

Petite SPA statique (HTML/CSS/JS, sans build) pour suivre un plan de 12 semaines jusqu'au trail de Mireval (28 février 2027).

- `index.html` : la vue séances. Semaine en cours par défaut, détail de chaque séance avec son profil d'intensité, case « faite ».
- `admin.html` : le backoffice pour modifier le plan (objectif, semaines, séances, blocs, étapes).
- `plan.json` : toutes les données du plan. C'est le seul fichier que le backoffice modifie.

## Hébergement

Servi par GitHub Pages depuis la branche `main`, à la racine. Aucun build.

## Séances « faites » (Supabase)

L'état fait / pas fait est stocké dans Supabase, dans la table `session_status`, et partagé entre tous les appareils.

1. Créer un projet gratuit sur [supabase.com](https://supabase.com).
2. SQL Editor → coller le contenu de `supabase.sql` → Run.
3. Project Settings → API : copier l'URL du projet et la clé `anon` `public` dans `assets/config.js`.

Si `config.js` est vide, les séances cochées restent dans le navigateur (localStorage). Au premier chargement avec Supabase, les cases déjà cochées sur un appareil y sont envoyées.

La clé anon est publique par conception. Avec les règles de `supabase.sql`, elle permet seulement de lire, cocher et décocher des séances, rien d'autre.

## Backoffice

1. Créer un *fine-grained personal access token* sur GitHub : Settings → Developer settings → Fine-grained tokens.
   - Repository access : uniquement ce dépôt.
   - Permissions : **Contents : Read and write**.
2. Ouvrir `/admin.html` sur le site, coller le token, puis « Charger le plan ».
3. Modifier, puis « Publier » : un commit met à jour `plan.json`. Le site se met à jour en environ une minute.

Le token reste dans ton navigateur. Il n'est jamais commité.

## En local

```sh
python3 -m http.server 8000
# http://localhost:8000
```
