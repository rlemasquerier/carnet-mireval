# Carnet d'entraînement · Mireval

Petite SPA statique (HTML/CSS/JS, sans build) pour suivre un plan de 12 semaines jusqu'au trail de Mireval (28 février 2027). Les données sont dans Supabase.

- `index.html` : la vue séances (semaine en cours par défaut, détail de chaque séance, case « faite ») et l'onglet **Volume** (temps et dénivelé faits par semaine, d'après les séances cochées).
- `admin.html` : le backoffice. Connexion avec un compte Supabase admin, modifications enregistrées directement en base.

## Supabase

Projet : `vxqsfeonxxfiwjvtvjih`. Scripts dans `supabase/`, à exécuter dans SQL Editor :

- `01_session_status.sql` : table des séances faites (lecture et cochage avec la clé publique).
- `02_plan.sql` : tables `plan_goal`, `weeks`, `sessions`, `admins`, et la fonction `save_plan` utilisée par l'admin. Lecture publique, écriture réservée aux comptes de `admins`.

La clé publique (publishable) est dans `assets/config.js`. Elle ne permet pas de modifier le plan.

### Donner les droits d'admin

1. Authentication → Users → Add user → Create new user (cocher « Auto Confirm User »).
2. SQL Editor :
   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'ton@email';
   ```
3. Conseillé : Authentication → Sign In / Providers → désactiver « Allow new users to sign up ».

## Hébergement

GitHub Pages depuis `main`, à la racine. Après une modification de JS ou CSS, incrémenter le `?v=N` des imports pour éviter le cache.

## En local

```sh
python3 -m http.server 8000
# http://localhost:8000
```

## Format des étapes

La durée d'une étape (profil et volume) est lue dans son texte :
- en temps : `15 min`, `2:30 min`, `45 sec`, `1h10` ;
- en distance avec une allure : `1 200 m en 5'18" (4'25/km · 13,6 km/h · 53" au 200 m)`.

Si un déploiement Pages reste bloqué « queued », pousser un nouveau commit relance une publication complète.
