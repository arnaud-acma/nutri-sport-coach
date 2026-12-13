-- V2.1 : journal du jour (traitement pris ou non, stress professionnel
-- ressenti). Voir DECISIONS.md, décision 31.
-- À exécuter UNE fois dans Supabase > SQL Editor, APRÈS 0005.
-- Uniquement des ajouts. Peut être relancée sans erreur.

create table if not exists public.daily_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Journée de l'appli (4 h à 4 h, heure de Paris), AAAA-MM-JJ
  day date not null,
  -- Spécialité de méthylphénidate (liste dans src/lib/journal.ts)
  medication text,
  medication_taken boolean,
  -- Stress professionnel ressenti dans la journée, de 0 à 10
  stress smallint check (stress is null or stress between 0 and 10),
  note text,
  updated_at timestamptz not null default now(),
  unique (user_id, day)
);

alter table public.daily_logs enable row level security;
drop policy if exists "daily_logs_own" on public.daily_logs;
create policy "daily_logs_own" on public.daily_logs
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
