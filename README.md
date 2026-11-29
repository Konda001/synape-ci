# synape-ci — SYNAPE-CI DIGITAL

Plateforme nationale unifiée (site vitrine + console syndicale 10 modules) d'identification numérique et de gestion des membres du **SYNAPE-CI**.

## Déploiement & Import dans GitLab

Ce dépôt est préconfiguré pour **GitLab** (`synape-ci`) avec un pipeline CI/CD complet (`.gitlab-ci.yml`) incluant :
1. Vérification TypeScript (`npm run lint`) et audit des règles Firestore (`npm run lint:rules`).
2. Compilation Vite de production (`npm run build`).
3. Déploiement automatique sur **GitLab Pages** avec support du sous-chemin `/${CI_PROJECT_NAME}/` (`VITE_BASE_PATH`).

### Importer et pousser le projet vers GitLab

```bash
git remote add origin https://gitlab.com/<votre-utilisateur>/synape-ci.git
git branch -M main
git push -u origin main
```

### Important pour l'authentification Google sur GitLab Pages

Si vous hébergez l'application sur GitLab Pages (`https://<votre-utilisateur>.gitlab.io/synape-ci/`), pensez à autoriser le domaine `<votre-utilisateur>.gitlab.io` dans :
**Firebase Console → Authentication → Settings → Authorized domains**.
