# Journal du projet

Une entrée par version. Objectif affiché : V1 → V40.

## V1 (nuit du 17 au 18 octobre 2026)

**Construit par Claude (session de nuit), cadré avec Arnaud le 17/10.**

Contenu :
- Authentification par lien magique (Supabase), verrou mono-utilisateur
  `OWNER_EMAIL`.
- Fiches de connaissance (profil, objectifs, positions, régime, santé) :
  éditables dans l'appli, chaque sauvegarde archive la version
  précédente (historique daté). Import JSON local, export Markdown et
  JSON complets.
- Repas : photo (appareil du téléphone), note, type de repas ; analyse
  par le coach LLM qui lit d'abord les fiches ; verdict
  valide / à compléter + ajouts concrets ; photo stockée en bucket privé,
  servie par URL signées ; historique des repas.
- Pesée hebdomadaire : saisie rapide, courbe, écart vs pesée précédente.
- Adaptateur LLM : `anthropic` (défaut, modèle via `LLM_MODEL`) et
  `mock` (simulé, sans clé) ; bascule automatique en mock si pas de clé.
- PWA : manifest, icônes, installable sur l'écran d'accueil iPhone.

Vérifié cette nuit :
- `npm run build` : succès (Next 16.4.2, TypeScript strict).
- `node scripts/test-llm.mjs` : 5/5 (parseur de réponse coach).
- Test de fumée sur le serveur de production local : redirection des
  pages protégées vers /connexion, page de connexion rendue, API repas
  refusée sans session (401).

Non vérifié (impossible sans les comptes d'Arnaud) :
- Appels réels à l'API Anthropic (testé en mock uniquement).
- Parcours complet lien magique + Storage sur un vrai projet Supabase.
- Déploiement Vercel.

## V1 en production (18 octobre 2026, matin)

Mise en ligne guidée avec Arnaud : Supabase, Vercel
(nutri-sport-coach.vercel.app), connexion par lien magique (Mac et iPhone),
installation sur l'écran d'accueil, import des 5 fiches, crédits API du
forfait Max liés à « Arnaud's Individual Org ».

Bugs trouvés et corrigés en conditions réelles :
- Marge haute iPhone (contenu sous la barre d'état) : zone sûre ajoutée.
- Envoi photo « Cannot convert argument to a ByteString » : caractère
  invisible U+2028 collé en fin de clé dans Vercel. Toutes les variables
  sont désormais nettoyées (`src/lib/env.ts`). Reproduit puis vérifié.
- Réponse du coach affichée en JSON brut : réponse probablement tronquée
  (1024 jetons). Passage à 4096 et sortie via outil `verdict_repas`.
- `tool_choice` forcé refusé par Sonnet 5.5 (erreur 400) : passage en
  `auto`, avec repli sur la lecture du texte.
- Heures affichées en UTC : fuseau Europe/Paris partout.
Vérifié par Arnaud : analyse réelle d'un déjeuner avec claude-sonnet-5-5,
qui s'appuie bien sur les fiches.

Non résolu : bande vide sous la barre d'onglets sur iPhone (cosmétique,
cause inconnue).

## V1.1 (18 octobre 2026, midi) : discussion avec le coach

- Fil de discussion sous chaque repas (`/repas/[id]`) et onglet Coach
  (`/coach`). Contexte : fiches, repas des 7 derniers jours, pesées.
- Propositions de modification de fiche, validées par Arnaud (décision 10).
- Migration `0002_coach.sql` (table `coach_messages`) à exécuter une fois.
- Italique Markdown corrigé (ne casse plus `invalid_request_error`).
Vérifié : build, lint, application des propositions (4 cas).
Non vérifié au moment du commit : appel réel de la discussion (pas de clé
côté développement), rendu sur iPhone.

Reste V2 : journal des selles (échelle de Bristol), séances et charges,
revue hebdomadaire automatique, programme 6 mois.
Reste V3 : import Garmin, multi-utilisateurs
(Aurore), notifications.

## V1.2 (18 octobre 2026, après-midi) : la journée nutritionnelle

Décisions 11 à 18 (DECISIONS.md). Migration `0003_journee.sql`.
- Accueil = journée en cours (4h à 4h) : score sur 100, jauges énergie et
  protéines (estimations en fourchette), qualité sur 5 catégories, prises.
  Flèches pour naviguer d'un jour à l'autre (`/jour/[date]`).
- Onglet Historique (remplace Repas) : 30 jours, moyennes sur 7 jours.
- Six créneaux, photo facultative partout, saisie texte seule possible.
  Collations estimées sans commentaire du coach.
- Heure de prise modifiable ; lue dans l'EXIF de la photo quand il existe.
- Modifier, réanalyser, supprimer une prise (`/api/meals/[id]`).
- Le coach reçoit la journée en cours (déjà mangé, reste à atteindre).
- Cibles datées dans Réglages (départ : 3 000 kcal, 115 g, 5 prises).
- Journal des selles (Bristol, flottent, remarque), transmis au coach.
- Export : selles et cibles ajoutées (format version 2).
Vérifié : build, lint, tests (journée, EXIF, estimation, LLM), migration
exécutée sur un Postgres embarqué (y compris relance), rendu des écrans en
clair et sombre à 390 px avec des données fictives.
Non vérifié : appel réel au modèle avec le nouvel outil (pas de clé ici),
lecture EXIF sur iPhone réel, rendu sur iPhone.

## Correctifs de lenteur (18 octobre 2026, soir), en production

`/api/ping` (diagnostic), fonctions à Paris (`vercel.json`), un seul appel
Auth par requête, `loading.tsx`, retour tactile. Vérifié après déploiement :
région `cdg1`, aller-retour Supabase passé d'environ 100 ms à 40 à 60 ms.
Non vérifié : ressenti sur iPhone.

## V1.3 (18 octobre 2026, soir) : glucides, lipides, fibres, fiche cuisine

Décisions 19 à 21. Migration `0004_macros_cuisine.sql`.
- Estimation des glucides, lipides et fibres par prise, contrôle de
  cohérence avec les calories (« à vérifier » au-delà de 25 % d'écart).
- Jauges hors score sur l'accueil ; cibles saisissables ou calculées
  (repères ANSES 2016) dans Réglages, avec aperçu du calcul.
- Fiche « Cuisine et matériel », contenu importé par Réglages.
- Le coach reçoit les totaux et repères ; export enrichi.

## V2.0 (12 décembre 2026) : entraînement, calendrier mictionnel, dictée, connecteur Claude

Décisions 23 à 30. Migration `0005_v2_sport_urines.sql`. Branche `v2`,
non fusionnée : la migration doit être exécutée avant.
- Onglet Sport : semaine du programme (phase, consignes, séances clés
  faites), journal des 30 derniers jours, programme complet, coach sport.
- Saisie de séance : récit dicté ou écrit, structuré par le coach, puis
  relu champ par champ ; modification et suppression.
- Coach sport : fil séparé ; propose d'enregistrer une séance racontée ;
  peut proposer une modification de la fiche Entraînement.
- Calendrier mictionnel : chronomètre, couleur (échelle d'Armstrong),
  signalements, bilan du jour ; dans la journée, le contexte du coach,
  l'export.
- Accueil : boutons Miction et Séance ; mictions et séances du jour.
- Dictée (micro du navigateur) : notes de repas, séances, fils du coach.
- Connecteur Claude (MCP) protégé par `MCP_SECRET`.
- Import étendu (fiches, programme, séances) ; export version 3 (programme,
  séances, mictions, messages du coach).
- Rendu des tableaux et listes numérotées dans le Markdown (programme).

Vérifié :
- `npm run build` et `npm run lint` : succès.
- Tests : `scripts/test-sport.mts` (10), `scripts/test-coach-sport.mts`
  (6, faux appels à l'API), `scripts/test-mcp.mts` (client officiel du SDK
  MCP sur un serveur HTTP local), plus les tests existants (journée, EXIF,
  estimation, LLM).
- Migration 0005 exécutée deux fois sur un PostgreSQL 16 local (schémas
  `auth` et `storage` simulés), contraintes vérifiées (couleur 9 refusée).
- Rendu à 390 px, clair et sombre, avec des données fictives : accueil,
  saisie de séance, miction (chronomètre, couleur, alerte), tableaux.
- Fichier d'import personnel validé par les fonctions de l'appli
  (programme : 7 semaines ; 12 séances).

Non vérifié :
- Appels réels au modèle pour le coach sport et la structuration (pas de
  clé ici) : format testé avec de faux appels seulement.
- Dictée sur iPhone, en particulier dans l'appli installée sur l'écran
  d'accueil.
- Connecteur depuis Claude (claude.ai) : protocole testé avec le SDK MCP,
  pas avec Claude lui-même.
- Requêtes Supabase réelles (RLS, service) des nouvelles routes.
- `npm audit` signale des vulnérabilités modérées dans Next.js 16.4.2
  (npm audit : versions 16.0.0 à 16.4.4 concernées) : montée de version non
  faite, à décider.

## V2.1 (13 décembre 2026) : journal du jour, retouche graphique

Décisions 31 et 32. Migration `0006_journal_du_jour.sql` (après 0005).
- Accueil : carte « Journal du jour » (traitement pris ou non, stress pro
  sur 10).
- Retouche graphique : polices, palette, cartes, icônes, contraste en mode
  sombre.

Vérifié : build, lint, tests (`test-sport.mts` : 11), migration sur
PostgreSQL 16 local, rendu à 390 px clair et sombre, polices chargées
(vérifié dans le navigateur), détecteur Impeccable sans alerte.
Non vérifié : rendu sur iPhone réel.
