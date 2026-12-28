-- 00 · Coffre du parcours d’intervention. Le navigateur n’accède jamais à la table.
-- Une pièce ne change ni d’organisation, ni de logement, ni de mission.
create table if not exists socle.pieces_interventions (
  organization_id uuid not null references public.organizations(id),
  id uuid not null default gen_random_uuid(),
  auteur_id uuid not null references public.accounts(id),
  cle uuid not null,
  type_piece text not null check (type_piece in ('signalement','apres','facture')),
  lot_id uuid,
  bail_id uuid,
  intervention_id uuid,
  centimes bigint,
  contenu bytea not null check (octet_length(contenu) between 1 and 4194304),
  cree_le timestamptz not null default clock_timestamp(),
  primary key (organization_id,id),
  unique (organization_id,auteur_id,type_piece,cle),
  foreign key (organization_id,intervention_id) references socle.missions_artisans(organization_id,id),
  check (case when type_piece='signalement' then lot_id is not null and bail_id is not null and intervention_id is null
              else lot_id is null and bail_id is null and intervention_id is not null end),
  check (case when type_piece='facture' then centimes is not null and centimes>0 else centimes is null end)
);
-- Un identifiant de bail isolé ne suffit pas à reconnaître un logement.
do $logement$
begin
  if not exists (select 1 from pg_constraint where conrelid='socle.pieces_interventions'::regclass
                  and conname='piece_logement') then
    alter table socle.pieces_interventions add constraint piece_logement
      foreign key (bail_id,lot_id,organization_id) references public.baux(id,lot_id,organization_id);
  end if;
end $logement$;
create index if not exists pieces_par_bail on socle.pieces_interventions(bail_id,lot_id,organization_id);
create index if not exists pieces_par_mission on socle.pieces_interventions(organization_id,intervention_id);
create index if not exists pieces_par_auteur on socle.pieces_interventions(auteur_id);
alter table socle.pieces_interventions enable row level security;
revoke all on socle.pieces_interventions from public,anon,authenticated,service_role;
