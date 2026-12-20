-- Aucun état inconnu ne doit passer dans le journal, même lors d'une reprise.
-- Retour sans perte dans supabase/retours-arriere/20261219232435_socle_etats_journal.retour.sql
do $$
begin
  if not exists (
    select 1 from pg_catalog.pg_constraint
    where conrelid = 'socle.journal'::regclass and conname = 'journal_etat_connu'
  ) then
    alter table socle.journal add constraint journal_etat_connu
      check (etat in ('attente', 'succes', 'echec', 'reprise'));
  end if;
end $$;
