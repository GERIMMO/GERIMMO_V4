-- Le propriétaire direct peut relire les repères de ses recettes. Les preuves de
-- signature restent privées. Aucun document ni montant n'est recopié ici.
create table if not exists public.sci_references (
  organization_id uuid not null,
  evenement_id uuid not null,
  type text not null check (type in ('bail.signe','ecriture.creee')),
  piece_id uuid not null,
  lot_id uuid not null,
  primary key (organization_id, evenement_id),
  unique (organization_id, type, piece_id),
  foreign key (organization_id, evenement_id) references socle.evenements(organization_id, id)
);
alter table public.sci_references enable row level security;
revoke all on public.sci_references from public, anon, authenticated, service_role;
grant select on public.sci_references to authenticated;
drop policy if exists lecture_sci on public.sci_references;
create policy lecture_sci on public.sci_references for select to authenticated using (
  type='ecriture.creee'
  and organization_id in (
    select m.organization_id from public.memberships m where m.account_id=(select auth.uid())
      and m.status='active' and m.role='proprietaire_direct'
  )
  and exists (select 1 from public.ecritures e where e.organization_id=sci_references.organization_id
    and e.id=sci_references.piece_id and e.lot_id=sci_references.lot_id)
);
drop trigger if exists abonnement_sci_references on public.sci_references;
create trigger abonnement_sci_references before insert or update or delete on public.sci_references
  for each row execute function public.refuser_ecriture_si_fermee();

-- Un seul destinataire, sous verrou. La panne du rapprochement ne doit pas
-- annuler le versement ou la signature. Le journal ne reçoit pas le message brut.
create or replace function socle.livrer_sci(org uuid, fait uuid)
returns void language plpgsql set search_path = '' as $$
declare
  message socle.evenements;
  piece uuid;
  lot uuid;
  resultat text := 'succes';
begin
  select e.* into message from socle.livraisons l join socle.evenements e
    on (e.organization_id,e.id)=(l.organization_id,l.evenement_id)
    where l.organization_id=org and l.evenement_id=fait and l.domaine='06'
      and l.etat='attente' and e.type in ('ecriture.creee','bail.signe') and e.version=1
    for update of l;
  if not found then return; end if;
  begin
    piece := message.cle::uuid;
    if message.type='bail.signe' then
      select b.lot_id into strict lot from socle.archives_bail a join public.baux b
        on (b.organization_id,b.id)=(a.organization_id,a.bail_id)
        where a.organization_id=org and a.evenement_id=fait and a.nature='bail' and a.bail_id=piece
          and message.emetteur='01' and message.donnees=jsonb_build_object('bail_id',piece,'lot_id',b.lot_id);
    else
      -- Un ancien bail n'a pas forcément été signé ici. La pièce probante
      -- est la ligne rapprochée par 05 et non une signature reconstituée.
      select e.lot_id into strict lot from public.fiscal_loyers_rapproches r
        join socle.sources_livre s using(organization_id,encaissement_id)
        join public.ecritures e on (e.organization_id,e.id,e.encaissement_id)=(r.organization_id,r.ecriture_id,r.encaissement_id)
        where r.organization_id=org and r.ecriture_id=piece and e.sens='recette' and e.categorie='loyer'
          and e.contre_ecriture_de is null and e.bail_id=s.bail_id and e.lot_id=s.lot_id
          and e.montant*100=s.centimes and e.date_piece=s.jour and isfinite(e.date_imputation)
          and message.emetteur='05' and message.donnees=jsonb_build_object('ecriture_id',piece);
    end if;
    insert into public.sci_references(organization_id,evenement_id,type,piece_id,lot_id)
      values(org,fait,message.type,piece,lot) on conflict do nothing;
    if not exists (select 1 from public.sci_references r where r.organization_id=org
      and r.evenement_id=fait and r.type=message.type and r.piece_id=piece and r.lot_id=lot) then
      raise exception 'Référence SCI contradictoire';
    end if;
  exception when others then
    resultat := 'echec';
  end;
  update socle.livraisons set etat=resultat, tentatives=tentatives+1
    where organization_id=org and evenement_id=fait and domaine='06';
  insert into socle.journal(organization_id,evenement_id,domaine,etat) values(org,fait,'06',resultat);
end $$;
revoke all on function socle.livrer_sci(uuid,uuid) from public, anon, authenticated, service_role;

-- Pour un bail, le PDF signé n'est archivé qu'après l'émission. Pour une
-- recette, le lien existe déjà. Une reprise avec ticket relit la même preuve.
create or replace function socle.transmettre_sci()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name='journal' then
    if new.etat='attente' and not exists (select 1 from socle.evenements e
      where e.organization_id=new.organization_id and e.id=new.evenement_id
        and e.type='ecriture.creee' and e.cle=e.donnees->>'ecriture_id') then
      return new;
    end if;
  end if;
  perform socle.livrer_sci(new.organization_id,new.evenement_id);
  return new;
end $$;
revoke all on function socle.transmettre_sci() from public, anon, authenticated, service_role;
drop trigger if exists livraison_sci on socle.journal;
create trigger livraison_sci after insert on socle.journal
  for each row when (new.domaine='06' and new.etat in ('attente','reprise'))
  execute function socle.transmettre_sci();
drop trigger if exists signature_sci on socle.archives_bail;
create trigger signature_sci after insert on socle.archives_bail
  for each row when (new.nature='bail') execute function socle.transmettre_sci();

-- Rattraper la file du même circuit, sans réémettre ni relancer un échec.
do $$
declare
  ancien record;
begin
  for ancien in select e.organization_id,e.id from socle.evenements e join socle.livraisons l
    on (l.organization_id,l.evenement_id)=(e.organization_id,e.id)
    where l.domaine='06' and l.etat='attente' and e.version=1
      and ((e.type='ecriture.creee' and e.cle=e.donnees->>'ecriture_id')
        or (e.type='bail.signe' and e.cle=e.donnees->>'bail_id'))
    order by e.cree_le,e.id
  loop
    perform socle.livrer_sci(ancien.organization_id,ancien.id);
  end loop;
end $$;
