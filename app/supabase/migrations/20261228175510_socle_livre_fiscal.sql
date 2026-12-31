-- 05. Photo privée du versement pour résister à une annulation avant livraison.
-- Rien n'est réémis pour les encaissements antérieurs.
create table if not exists socle.sources_livre (
  organization_id uuid not null,
  evenement_id uuid not null,
  encaissement_id uuid not null,
  bail_id uuid not null,
  lot_id uuid not null,
  jour date not null,
  centimes bigint not null check (centimes between 1 and 9007199254740991),
  circuit_historique boolean not null,
  primary key (organization_id, evenement_id),
  unique (organization_id, encaissement_id),
  foreign key (organization_id, evenement_id) references socle.evenements(organization_id, id)
);
alter table socle.sources_livre enable row level security;
revoke all on socle.sources_livre from public, anon, authenticated, service_role;

-- Pas de montant ni de donnée personnelle dans les références des pièces.
create table if not exists socle.pieces_livre (
  organization_id uuid not null,
  evenement_id uuid not null,
  type text not null check (type in ('bail.signe', 'facture.validee', 'depot.restitue')),
  piece_id uuid not null,
  dossier_id uuid not null,
  primary key (organization_id, type, piece_id),
  unique (organization_id, evenement_id),
  foreign key (organization_id, evenement_id) references socle.evenements(organization_id, id)
);
-- Des baux successifs peuvent concerner le même lot.
create unique index if not exists pieces_livre_dossier
  on socle.pieces_livre (organization_id, type, dossier_id) where type <> 'bail.signe';
alter table socle.pieces_livre enable row level security;
revoke all on socle.pieces_livre from public, anon, authenticated, service_role;

-- Seul le lien vers une ligne déjà visible est lisible depuis le livre du propriétaire.
create table if not exists public.fiscal_loyers_rapproches (
  organization_id uuid not null,
  encaissement_id uuid not null,
  ecriture_id uuid not null,
  primary key (organization_id, encaissement_id),
  unique (organization_id, ecriture_id),
  foreign key (organization_id, encaissement_id) references socle.sources_livre(organization_id, encaissement_id)
);
alter table public.fiscal_loyers_rapproches enable row level security;
revoke all on public.fiscal_loyers_rapproches from public, anon, authenticated, service_role;
grant select on public.fiscal_loyers_rapproches to authenticated;
drop trigger if exists abonnement_fiscal_loyers_rapproches on public.fiscal_loyers_rapproches;
create trigger abonnement_fiscal_loyers_rapproches
  before insert or update or delete on public.fiscal_loyers_rapproches
  for each row execute function public.refuser_ecriture_si_fermee();
drop policy if exists lecture_livre on public.fiscal_loyers_rapproches;
create policy lecture_livre on public.fiscal_loyers_rapproches for select to authenticated using (
  organization_id in (select public.org_ids_avec_roles(array['proprietaire_direct']::public.membership_role[]))
  and exists (select 1 from public.ecritures e where e.organization_id = fiscal_loyers_rapproches.organization_id
    and e.id = fiscal_loyers_rapproches.ecriture_id and e.encaissement_id = fiscal_loyers_rapproches.encaissement_id)
);

-- Même verrou et mêmes contrôles pour PostgREST et le serveur de livraison.
-- Le serveur précise l'identifiant qu'il vient de rapprocher. Le déclencheur cherche
-- directement l'unique ligne. La clé de sortie est toujours celle de cette écriture.
create or replace function socle.rapprocher_recette(org uuid, fait uuid, attendue uuid)
returns void language plpgsql set search_path = '' as $$
declare
  source socle.sources_livre;
  ligne public.ecritures;
  connue uuid;
begin
  select s.* into strict source from socle.sources_livre s
    join socle.evenements e on (e.organization_id,e.id)=(s.organization_id,s.evenement_id)
    where s.organization_id=org and s.evenement_id=fait and e.type='loyer.recu' and e.version=1
      and e.donnees=jsonb_build_object('encaissement_id',s.encaissement_id,'bail_id',s.bail_id)
    for update of s;
  select * into strict ligne from public.ecritures
    where organization_id=org and encaissement_id=source.encaissement_id and categorie='loyer'
      and sens='recette' and contre_ecriture_de is null for share;
  if (attendue is not null and attendue <> ligne.id) or ligne.bail_id is distinct from source.bail_id
     or ligne.lot_id is distinct from source.lot_id or ligne.montant * 100 <> source.centimes
     or ligne.date_piece <> source.jour or not isfinite(ligne.date_imputation) then
    raise exception 'Écriture de loyer incohérente';
  end if;
  insert into public.fiscal_loyers_rapproches(organization_id,encaissement_id,ecriture_id)
    values(org,source.encaissement_id,ligne.id) on conflict (organization_id,encaissement_id) do nothing;
  if not found then
    select ecriture_id into strict connue from public.fiscal_loyers_rapproches
      where organization_id=org and encaissement_id=source.encaissement_id;
    if connue <> ligne.id then raise exception 'Rapprochement contradictoire'; end if;
    return;
  end if;
  perform socle.emettre(org,'ecriture.creee',ligne.id::text,jsonb_build_object('ecriture_id',ligne.id));
end $$;
revoke all on function socle.rapprocher_recette(uuid,uuid,uuid) from public, anon, authenticated, service_role;

-- L'action historique passe par PostgREST, sans connexion privilégiée dans Next.
-- Ce déclencheur vient après encaissement_ecritures et encaissement_quittances.
-- Le circuit de 00 utilise la même clé, puis livre séparément après les imputations.
create or replace function socle.figer_source_livre()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  fait uuid;
  lot uuid;
  historique boolean := current_setting('socle.circuit_loyer',true) is distinct from 'imputations';
  resultat text := 'succes';
begin
  if new.cle_envoi is null or auth.uid() is null then return new; end if;
  select b.lot_id into lot from public.baux b join public.organizations o on o.id=b.organization_id
    where b.organization_id=new.organization_id and b.id=new.bail_id and o.type='proprietaire_direct';
  if not found then return new; end if;
  if new.montant*100 <> trunc(new.montant*100) or not isfinite(new.date_paiement) then
    raise exception 'Versement à vérifier';
  end if;
  fait := socle.emettre(new.organization_id,'loyer.recu',new.cle_envoi::text,
    jsonb_build_object('encaissement_id',new.id,'bail_id',new.bail_id));
  insert into socle.sources_livre(organization_id,evenement_id,encaissement_id,bail_id,lot_id,jour,centimes,circuit_historique)
    values(new.organization_id,fait,new.id,new.bail_id,lot,new.date_paiement,new.montant*100,historique);
  if historique then
    -- Une erreur du destinataire annule le lien et son émission, sans perdre le paiement.
    begin
      perform socle.rapprocher_recette(new.organization_id,fait,null);
    exception when others then
      resultat := 'echec';
    end;
    update socle.livraisons set etat=resultat, tentatives=tentatives+1
      where organization_id=new.organization_id and evenement_id=fait and domaine='05' and etat='attente';
    if not found then raise exception 'Livraison du livre absente'; end if;
    insert into socle.journal(organization_id,evenement_id,domaine,etat)
      values(new.organization_id,fait,'05',resultat);
  end if;
  return new;
end $$;
revoke all on function socle.figer_source_livre() from public, anon, authenticated, service_role;
drop trigger if exists z_source_livre on public.encaissements;
create trigger z_source_livre after insert on public.encaissements
  for each row execute function socle.figer_source_livre();

-- Les commandes déjà en file avant la migration conservent leurs imputations.
-- Reprendre une source seulement si leurs montants et références concordent.
insert into socle.sources_livre(organization_id,evenement_id,encaissement_id,bail_id,lot_id,jour,centimes,circuit_historique)
select e.organization_id,e.id,p.id,p.bail_id,b.lot_id,p.date_paiement,p.montant*100,false
from socle.evenements e
join public.encaissements p on p.organization_id=e.organization_id and p.cle_envoi::text=e.cle
join public.baux b on b.organization_id=p.organization_id and b.id=p.bail_id
where e.type='loyer.recu' and e.version=1 and b.lot_id is not null
  and e.donnees=jsonb_build_object('encaissement_id',p.id,'bail_id',p.bail_id)
  and (select sum(i.montant_centimes) from socle.imputations_loyer i
       where i.organization_id=e.organization_id and i.evenement_id=e.id
         and i.encaissement_id=p.id and i.bail_id=p.bail_id and i.date_paiement=p.date_paiement)=p.montant*100
on conflict (organization_id,evenement_id) do nothing;

-- Lecture cohérente de l'original, de son éventuel inverse et de leur ventilation.
-- La vue conserve les politiques de chaque table et ne retourne aucune pièce privée.
create or replace view public.fiscal_controles_livre with (security_invoker = true) as
select e.organization_id, e.id, e.encaissement_id, e.bail_id, e.lot_id, e.categorie, e.sens,
       e.contre_ecriture_de, to_char(e.date_piece,'YYYY-MM-DD') as date_piece,
       to_char(e.date_imputation,'YYYY-MM-DD') as date_imputation, (e.montant * 100)::text as centimes,
       ((case when q.id is not null then q.loyer_hc else c.loyer_hc end)*100)::text as hors_charges,
       ((case when q.id is not null then q.charges else c.charges end)*100)::text as charges,
       ((case when q.id is not null then 0 else c.non_ventile end)*100)::text as reste
from public.fiscal_loyers_rapproches r
join public.ecritures e on e.organization_id=r.organization_id
  and coalesce(e.contre_ecriture_de,e.id)=r.ecriture_id
left join public.fiscal_encaissements_composantes c
  on c.organization_id=e.organization_id and c.ecriture_id=e.id
left join lateral (
  select x.id,x.loyer_hc,x.charges,x.nature,x.rubrique
  from public.fiscal_qualifications_ecritures x
  where x.organization_id=e.organization_id and x.ecriture_id=r.ecriture_id
  order by x.version desc limit 1
) q on (c.ecriture_id is null or c.non_ventile>0)
  and q.nature='recette' and q.rubrique='211' and q.loyer_hc is not null and q.charges is not null;
revoke all on public.fiscal_controles_livre from public, anon, authenticated, service_role;
grant select on public.fiscal_controles_livre to authenticated;
