# Premier prompt à donner à Claude Code

> Copie-colle ce texte à Claude Code une fois que tu as ouvert ton dossier de projet
> et placé le fichier CLAUDE.md dedans.

---

Bonjour. Lis d'abord le fichier CLAUDE.md à la racine du projet : il décrit entièrement
l'application YDEM que je veux construire (gestion de chantier pour une entreprise de
sablage et peinture anticorrosion).

On part sur la stack imposée : React + Vite + Tailwind, PWA, et Supabase pour la base,
l'authentification et le stockage des photos.

Je ne suis pas développeur. Explique-moi chaque étape en français simple, dis-moi
exactement quoi installer et quelles commandes lancer, et ce que je dois vérifier à
l'écran à chaque fois.

On construit par phases, comme indiqué dans CLAUDE.md. **Commence uniquement par la
Phase 0 (le socle)** :

1. Crée le projet Vite + React.
2. Ajoute Tailwind et applique le thème Ydem (bleu azur #3FA0D6, style sobre, gros boutons).
3. Configure la PWA (installable sur téléphone/tablette).
4. Mets en place la connexion à Supabase et une authentification simple par rôle
   (opérateur, chef, gestion, admin).
5. Crée la navigation : les barres du bas décrites dans CLAUDE.md
   (4 onglets opérateur, 4 onglets chef, vue direction).
6. Ajoute des données de démonstration (1 chantier, quelques opérateurs, un PIN chef)
   pour qu'on puisse tester, en les marquant clairement comme à supprimer en production.

Important :
- Ne code pas les phases suivantes pour l'instant. On validera la Phase 0 ensemble avant
  de continuer.
- Si tu as besoin que je crée un compte Supabase ou que je te fournisse des clés,
  explique-moi précisément comment faire, étape par étape.
- Respecte les règles métier du CLAUDE.md, en particulier : jamais d'euros dans l'app,
  pas de géolocalisation, le pointage se fait seulement sur la tablette.

Quand la Phase 0 fonctionne et que je l'ai validée, on passera à la Phase 1.

Commence par me dire ce dont tu as besoin de ma part, puis lance-toi.
