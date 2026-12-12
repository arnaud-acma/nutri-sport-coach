-- V2.0 : entraînement (programme + journal des séances + coach sport),
-- calendrier mictionnel, fils de discussion séparés.
-- Voir DECISIONS.md, décisions 23 à 30.
-- À exécuter UNE fois dans Supabase > SQL Editor (après 0004_macros_cuisine.sql).
-- Uniquement des ajouts : aucune donnée existante modifiée ni supprimée.
-- Peut être relancée sans erreur.

-- 1. Fils de discussion : « nutrition » (onglet Coach, fils des repas,
--    tout l'historique existant) et « sport » (coach de l'onglet Sport).
alter table public.coach_messages
  add column if not exists thread text not null default 'nutrition';
alter table public.coach_messages drop constraint if exists coach_messages_thread_check;
alter table public.coach_messages
  add constraint coach_messages_thread_check check (thread in ('nutrition', 'sport'));
create index if not exists coach_messages_thread_idx
  on public.coach_messages (user_id, thread, meal_id, created_at);

-- 2. Programme d'entraînement : un texte complet (Markdown) et le
--    découpage en semaines (consignes par semaine), importés par Réglages.
--    Le contenu réel n'est jamais dans le dépôt (décision 2).
create table if not exists public.training_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  start_date date not null,
  end_date date not null,
  content_md text not null default '',
  -- [{"code":"S1","debut":"2026-11-22","fin":"2026-11-29","phase":"Construire",
  --   "consignes":{"J":"...","P":"...","M":"...","H":"..."},"note":"..."}]
  weeks jsonb not null default '[]'::jsonb,
  -- Séances clés attendues chaque semaine, par ordre de priorité
  -- [{"code":"J","nom":"Jambes lourdes","duree":"55 à 60 min"}]
  key_sessions jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

alter table public.training_plans enable row level security;
drop policy if exists "plans_own" on public.training_plans;
create policy "plans_own" on public.training_plans
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 3. Journal des séances
create table if not exists public.training_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  performed_at timestamptz not null default now(),
  -- J, P, M, H, C (séances du programme) ou activité libre
  kind text not null check (kind in (
    'J', 'P', 'M', 'H', 'C', 'salle', 'surf', 'velo', 'trail', 'rando',
    'ski', 'padel', 'tennis', 'natation', 'autre'
  )),
  title text,
  duration_min int check (duration_min is null or duration_min between 0 and 1440),
  forme_avant smallint check (forme_avant is null or forme_avant between 0 and 10),
  forme_apres smallint check (forme_apres is null or forme_apres between 0 and 10),
  -- Résultat de l'exercice repère (★), texte libre
  repere text,
  -- [{"nom":"Pistol squat","detail":"3 × 6 par jambe, gilet 10 kg, RIR 2"}]
  exercises jsonb not null default '[]'::jsonb,
  douleurs text,
  note text,
  -- Texte dicté ou écrit d'origine, conservé tel quel
  raw_text text,
  source text not null default 'manuel' check (source in ('manuel', 'coach', 'import', 'claude')),
  created_at timestamptz not null default now(),
  updated_at timestamptz
);

create index if not exists training_sessions_user_time
  on public.training_sessions (user_id, performed_at);

alter table public.training_sessions enable row level security;
drop policy if exists "sessions_own" on public.training_sessions;
create policy "sessions_own" on public.training_sessions
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 4. Calendrier mictionnel : heure, couleur (échelle d'Armstrong 1994,
--    1 à 8), durée en secondes. Couleur anormale notée à part.
create table if not exists public.urinations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  occurred_at timestamptz not null default now(),
  couleur smallint check (couleur is null or couleur between 1 and 8),
  -- rouge, marron, trouble, mousseuse (signalements, hors échelle)
  anomalie text check (anomalie is null or anomalie in ('rouge', 'marron', 'trouble', 'mousseuse')),
  duree_s int check (duree_s is null or duree_s between 0 and 600),
  note text,
  created_at timestamptz not null default now()
);

create index if not exists urinations_user_time
  on public.urinations (user_id, occurred_at);

alter table public.urinations enable row level security;
drop policy if exists "urinations_own" on public.urinations;
create policy "urinations_own" on public.urinations
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 5. Septième fiche : entraînement (règles, profil sportif, contraintes,
--    matériel, alertes). Contenu importé par Réglages, jamais dans le dépôt.
insert into public.knowledge_pages (slug, title, sort_order, content_md)
  values ('entrainement', 'Entraînement', 70, '')
  on conflict (slug) do nothing;
