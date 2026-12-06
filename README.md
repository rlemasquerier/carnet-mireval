# Carnet d'entraînement · Mireval

Petite SPA statique (HTML/CSS/JS, sans build) pour suivre un plan de 12 semaines jusqu'au trail de Mireval (28 février 2027).

- `index.html` : la vue séances. Semaine en cours par défaut, détail de chaque séance avec son profil d'intensité, case « faite ».
- `admin.html` : le backoffice pour modifier le plan (objectif, semaines, séances, blocs, étapes).
- `plan.json` : toutes les données du plan. C'est le seul fichier que le backoffice modifie.

## Hébergement

Servi par GitHub Pages depuis la branche `main`, à la racine. Aucun build.

## Séances « faites »

Elles sont gardées dans le navigateur de la personne qui coche (localStorage), donc par appareil.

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
