-- Comptes Riftdex : à coller une seule fois dans Supabase > SQL Editor > New query > Run.
-- Une ligne par utilisateur ; chacun ne peut lire et modifier que la sienne (RLS).
create table public.sauvegardes (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  donnees jsonb not null,
  version integer not null default 1,
  maj timestamptz not null default now(),
  appareil text
);
alter table public.sauvegardes enable row level security;
create policy "lire" on public.sauvegardes for select to authenticated using (auth.uid() = user_id);
create policy "creer" on public.sauvegardes for insert to authenticated with check (auth.uid() = user_id);
create policy "modifier" on public.sauvegardes for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "supprimer" on public.sauvegardes for delete to authenticated using (auth.uid() = user_id);
grant select, insert, update, delete on public.sauvegardes to authenticated;

-- Chaque envoi augmente la version : un appareil qui envoie sur une version dépassée est refusé
-- (le site propose alors de fusionner ou de choisir), au lieu d'écraser les données d'un autre appareil.
create function public.sauvegardes_version() returns trigger language plpgsql as $$
begin new.version := old.version + 1; new.maj := now(); return new; end $$;
create trigger sauvegardes_version before update on public.sauvegardes
  for each row execute function public.sauvegardes_version();

-- Bouton « Supprimer mon compte » : supprime l'utilisateur connecté (et sa sauvegarde, par cascade).
create function public.supprimer_mon_compte() returns void
  language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid(); $$;
revoke execute on function public.supprimer_mon_compte() from public, anon;
grant execute on function public.supprimer_mon_compte() to authenticated;
