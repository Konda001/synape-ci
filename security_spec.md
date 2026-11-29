# Security Specification — SYNAPE-CI DIGITAL

## 1. Data Invariants
1. **Unicité identitaire et anti-fraude** : Un membre possède un dossier unique (`/members/{memberId}`) avec un `createdBy` vérifié (`request.auth.uid`) et une validation stricte des champs d'identité (`cniNumber`, `firstName`, `lastName`, `region`, `establishment`).
2. **Délivrance de carte conditionnée à la validation** : Une carte officielle (`cardStatus` in `['a_produire', 'produite', 'distribuee']`) et son entrée publique `/card_verifications/{qrToken}` ne peuvent être créées ou activées que par un administrateur ou responsable habilité après validation du dossier (`status == 'actif'`). Un demandeur simple ne peut créer qu'un dossier en statut `en_attente` avec `cardStatus == 'non_emise'`.
3. **Isolation PII** : Les données personnelles sensibles (`cniNumber`, `phone`, `email`, `dateOfBirth`) restent confinées dans `/members/{memberId}` (jamais accessibles publiquement). Seul le registre non-PII `/card_verifications/{qrToken}` expose les données strictement nécessaires au contrôle QR Code.
4. **Intégrité RBAC** : Un utilisateur ne peut jamais s'auto-attribuer le rôle `super_admin` ou `admin_national` lors de son inscription dans `/users/{userId}` (sauf l'administrateur initial vérifié `knpremier1@gmail.com`).
5. **Traçabilité immuable** : Le journal `/audit_logs/{logId}` est en écriture unique (`create` uniquement) ; toute modification ou suppression client est strictement interdite.
6. **Intégrité temporelle** : Tous les horodatages `createdAt` et `updatedAt` sont imposés côté serveur via `request.time`.

## 2. The "Dirty Dozen" Payloads (Adversarial TDD)
1. **Privilege Escalation on User Create** : Un utilisateur non-admin tente de créer `/users/{uid}` avec `role: "super_admin"` et `status: "actif"`. -> **PERMISSION_DENIED**
2. **Email Spoofing** : Un attaquant avec `email: "knpremier1@gmail.com"` mais `email_verified: false` tente de lister `/members`. -> **PERMISSION_DENIED**
3. **Shadow Field Injection on Member** : Création d'un membre avec champ fantôme `isVip: true` non listé dans le schéma. -> **PERMISSION_DENIED**
4. **Pre-Validation Card Forgery** : Un demandeur standard tente de créer un membre directement avec `status: "actif"` et `cardStatus: "distribuee"`. -> **PERMISSION_DENIED**
5. **Identity Spoofing on Member Create** : Création d'un membre avec `createdBy: "autre_uid"` différent de `request.auth.uid`. -> **PERMISSION_DENIED**
6. **ID Poisoning (Resource Exhaustion)** : Tentative de création sur `/members/<1500_chars_id>`. -> **PERMISSION_DENIED**
7. **PII Leak via Unauthenticated Get** : Lecture anonyme de `/members/{memberId}`. -> **PERMISSION_DENIED**
8. **Blanket List Scraping on Members** : Requête `list` sur `/members` par un utilisateur qui n'est ni admin ni autorisé sur ces documents. -> **PERMISSION_DENIED**
9. **Audit Log Tampering** : Tentative de `update` ou `delete` sur `/audit_logs/{logId}`. -> **PERMISSION_DENIED**
10. **Immutable Timestamp Forgery** : Tentative de créer un document avec `createdAt` client antidaté au lieu de `request.time`. -> **PERMISSION_DENIED**
11. **Terminal State Bypass** : Tentative de modifier un dossier radié (`status == "radie"`) par un non-admin. -> **PERMISSION_DENIED**
12. **Public Verification Tampering** : Tentative par un utilisateur non habilité de falsifier `/card_verifications/{qrToken}` pour afficher `cardStatus: "distribuee"`. -> **PERMISSION_DENIED**
