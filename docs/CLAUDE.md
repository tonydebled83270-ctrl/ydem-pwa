# YDEM — Application de gestion de chantier

> Fichier d'instructions pour Claude Code. À lire en premier, à chaque session.

## 1. Le projet en bref

YDEM est une entreprise de **sablage, préparation de surface et peinture anticorrosion** (naval et industriel, région PACA). Cette application est un **carnet de chantier numérique** orienté **preuve, qualité et traçabilité** — pas un simple pointage.

Trois publics :
- **Opérateur** (téléphone) : exécute, pointe, photographie, signale. Zéro friction.
- **Chef d'équipe** (tablette sur site) : pilote, valide, gère heures et écarts, fait les rapports.
- **Direction / gestion** (tablette ou web) : suit les KPI (heures, consommables), pilote plusieurs chantiers.

Principe directeur : **alerter tôt, rester simple, quasi aucune saisie sur le terrain, valeur de preuve**.

## 2. Stack technique imposée

- **Frontend** : React + Vite, PWA (installable, fonctionne hors-ligne).
- **Styles** : Tailwind CSS. Couleur principale **bleu azur `#3FA0D6`**, neutres gris/blanc. Style industriel, sobre, gros boutons (utilisé avec des gants, en plein soleil).
- **Backend / base / auth / stockage photos** : **Supabase** (PostgreSQL, Auth, Storage).
- **Hébergement** : Vercel ou Netlify.
- **Hors-ligne** : crucial — l'app est utilisée dans des tanks/ballasts SANS réseau. Les données se saisissent hors-ligne et se synchronisent au retour du réseau. À traiter et tester TÔT.

Nom de l'app : **Ydem**. Logo : mot « Ydem » en italique rond + swoosh ovale, couleur `#3FA0D6`.

## 3. Règles métier essentielles (NE PAS dévier)

1. **Pas d'argent dans l'app.** On suit des HEURES et des QUANTITÉS (consommables), jamais d'euros, de coût horaire ou de marge. Les chiffres sont visibles par tous.
2. **6 opérations type** par chantier, dans l'ordre : Installation, Protection/masquage, Sablage, Rinçage/re-sablage, Peinture, Repli/contrôle final.
3. **Heures par opération.** L'opérateur pointe seulement arrivée/départ. Les heures se rattachent à l'opération ACTIVE du chantier. Quand le chef valide une opération, le chantier passe à la suivante et les heures basculent automatiquement. Une seule opération active à la fois. Le chef peut revenir à une opération précédente (re-sablage).
4. **Anti-fraude heures (5 verrous)** : pointage UNIQUEMENT sur la tablette du chantier (pas depuis le téléphone opérateur) ; créneaux matin/midi/soir ; horodatage SERVEUR non modifiable ; validation de la feuille d'heures par le chef le soir ; corrections tracées (qui/quand). Plan B : si tablette HS, saisie manuelle par le chef, marquée « saisie manuelle ». PAS de géolocalisation.
5. **Consommables en prévisionnel + écarts.** On charge un prévisionnel au départ ; on ne saisit que les ÉCARTS. Suivis : abrasif, petit consommable (disques/filtres/buses), EPI jetables. Pas la peinture.
6. **Seuils d'alerte (voyants)** : VERT à 0% ou en dessous du prévu ; ORANGE jusqu'à +15% ; ROUGE au-delà de +15%. Sur heures et consommables.
7. **Checklists** : (a) checklist début de journée en 2 versions — normale + espace confiné (ajoute permis/ventilation/contrôle atmosphère/surveillant) ; points bloquants empêchent de démarrer. (b) checklist qualité de FIN par opération. L'opérateur coche, le CHEF revérifie à la validation.
8. **Photos obligatoires (bloquantes)** sur 3 opérations : Sablage (surface sablée + rugosité), Peinture (jauge WFT + zone peinte), Repli/contrôle final (mesure DFT + zone livrée). Conseillées ailleurs.
9. **Validation critique par PIN** : les opérations critiques (sablage, peinture) exigent le PIN du chef + checklist + photos + conditions déclarées.
10. **Rapports générés automatiquement** à partir des données saisies ; le chef vérifie et valide ; une fois validé, horodaté et NON modifiable. Deux rapports : avancement quotidien + fin de chantier (interne, valeur de preuve).
11. **Guidage opérateur** : guide « comment bien faire » REPLIÉ par défaut + 1 checklist courte de fin + alertes auto (photo manquante bloque la fin ; délai de recouvrement peinture). L'opérateur NE voit PAS l'avance/retard (pousse à bâcler) ; il voit objectif + progression. Le rythme réel est réservé au chef et à la direction.
12. **Signalements à 3 niveaux** : 1 Info/besoin (liste) ; 2 Blocage chantier (notif chef) ; 3 Urgence sécurité (alerte forte, accessible partout).

## 4. Interfaces (barres de navigation)

**Opérateur (téléphone)** — barre du bas 4 onglets : Mon opération · Photos · Mon chantier · Signaler. Niveau « urgence sécurité » accessible en haut partout.
**Chef (tablette)** — barre du bas 4 onglets : Le chantier · Valider · Équipe & heures · Rapport. Cloche de notification avec badge (demandes remontées des opérateurs).
**Direction** — 3 niveaux : vue d'ensemble (voyants par chantier) → détail d'un chantier (heures par opération, rapports, réserves) → vues transversales (toutes réserves, journal, blocages).

## 5. Modèle de données (Supabase / PostgreSQL)

Tables principales et champs clés :

- **users** : id, name, initials, role (operator|chef|gestion|admin), pin, email
- **worksites** : id, name, detail, client, location, paint_system, coats, status (preparation|en_cours|termine), created_by
- **zones** : id, worksite_id, name
- **operations** : id, worksite_id, type (installation|protection|sablage|rincage|peinture|repli), order, status (a_venir|en_cours|terminee), planned_hours, started_at, validated_at, validated_by, reopened (bool)
- **timeentries** : id, user_id, worksite_id, operation_id (opération active au pointage), date, clock_in, clock_out, pause_min, source (tablette|manuelle), server_timestamp, corrected_by, corrected_at
- **checklist_templates** : id, scope (debut_journee|debut_journee_confine|operation), operation_type, items (jsonb), defined_by_gestion
- **checklist_instances** : id, operation_id ou worksite_id+date, template_id, checked_items (jsonb), checked_by, verified_by_chef
- **photos** : id, operation_id, worksite_id, type (obligatoire|conseillee + libellé), url (Supabase Storage), taken_by, taken_at
- **consumables_planned** : id, worksite_id, kind (abrasif|petit|epi), label, qty_planned, unit
- **consumables_variances** : id, worksite_id, operation_id, kind, qty_extra, reason, reported_by, at
- **reserves** : id, worksite_id, zone_id, title, photo_url, severity, status (ouverte|traitee), assigned_to, created_by, created_at, resolved_at
- **requests** : id, user_id, worksite_id, level (1|2|3), kind (info|materiel|panne|securite), article, qty, description, at, handled
- **measurements** : id, operation_id, kind (SA|rugosite|bresle|temp_air|temp_support|HR|point_rosee|WFT|DFT), value, unit, photo_url (photo de l'appareil), at, by  // module à venir, prévoir la table
- **equipment** : id, name, type (compresseur|HP|depoussiereur|autre), engine_hours, last_maintenance, next_maintenance  // module à venir
- **reports** : id, worksite_id, kind (avancement|fin), date, content (jsonb auto-généré), validated_by, validated_at, locked (bool)
- **journal** : id, type, author, role, at, action, detail, conditions, reason  // immuable

Relations : un worksite a plusieurs zones, operations, photos, reserves ; une operation a une checklist_instance, des photos, des measurements, des timeentries. **reports et journal sont immuables une fois validés/créés.**

## 6. Comportement attendu de Claude Code

- **Construis par phases** (voir §7), pas tout d'un coup. À la fin de chaque phase, montre le résultat et attends le feu vert.
- Explique en français, simplement. Le commanditaire n'est pas développeur.
- À chaque étape : dis quoi installer/lancer, et quoi vérifier.
- Préfère la simplicité et la robustesse à l'élégance. Code commenté en français.
- Le hors-ligne est un risque majeur : propose une stratégie (service worker + file d'attente de synchro) et fais-la tester tôt.
- Ne mets jamais de montants en euros, de coût ou de marge.
- Mets des données de démonstration (1 chantier, quelques opérateurs, PIN chef) pour pouvoir tester sans tout ressaisir. Marque-les clairement comme à supprimer en production.

## 7. Phases de construction

**Phase 0 — Socle** : projet Vite + React + Tailwind + PWA, connexion Supabase, auth par rôle, navigation (les barres du bas), thème Ydem. Données de démo.
**Phase 1 — Chantier & opérations** : créer un chantier + prévisionnel (gestion) ; les 6 opérations ; démarrage/validation d'opération par le chef (avec bascule des heures).
**Phase 2 — Pointage & heures** : pointage tablette matin/midi/soir, horodatage serveur, feuille d'heures, validation chef, corrections tracées.
**Phase 3 — Qualité** : checklists (début journée 2 versions + fin d'opération), photos (dont obligatoires bloquantes), réserves.
**Phase 4 — Suivi** : consommables prévisionnel/écarts, tableau de bord direction (voyants, heures par opération), signalements 3 niveaux.
**Phase 5 — Rapports** : génération auto avancement quotidien + fin de chantier, validation et verrouillage.
**Phase 6 — Hors-ligne & déploiement** : synchro hors-ligne robuste, tests sur vrais appareils, déploiement Vercel.
**Plus tard** : module mesures techniques (SA, rugosité, Bresle, DFT, WFT) qui alimente le rapport de fin ; suivi matériel (compresseurs, HP, dépoussiéreur) ; prime équipes conditionnée qualité ; signature client.

## 8. Ce qui n'est PAS dans le périmètre (pour l'instant)
- Aucune donnée financière (coût, marge, prix).
- Pas de géolocalisation.
- Pas d'IA de reconnaissance photo (analyse auto Sa 2.5, détection de défauts) — hors sujet pour longtemps.
- Pas de remise/signature client (évolution future).
