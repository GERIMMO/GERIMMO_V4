-- Les clés générales déjà en vigueur restent le repli des charges sans clé dédiée.
alter table public.cles_repartition add column if not exists categorie_fourniture text
 check (categorie_fourniture in ('eau','electricite_commune','electricite_privative','gaz','chauffage','internet','assurance','entretien','teom','autre'));
create index if not exists cles_repartition_charge_date_idx on public.cles_repartition(bien_id,categorie_fourniture,date_effet desc);

create or replace function public.valider_cle_repartition(
 p_bien uuid,p_mode public.cle_mode,p_lignes jsonb,p_date_effet date,p_categorie text
) returns uuid language plpgsql security invoker set search_path='' as $$
declare
 bien public.biens;
 cle uuid;
 total numeric;
 nb_lots integer;
 categorie text := nullif(p_categorie,'');
begin
 select * into bien from public.biens where id=p_bien for update;
 if not found then raise exception 'Bien introuvable'; end if;
 if p_date_effet is null or not isfinite(p_date_effet) or p_date_effet>public.aujourdhui_paris() then
  raise exception 'Indiquez une date d’effet au plus tard aujourd’hui';
 end if;
 if p_date_effet<public.aujourdhui_paris() and exists(select from public.cles_repartition x
    where x.bien_id=p_bien and x.categorie_fourniture is not distinct from categorie) then
  raise exception 'Seule la première clé de cette catégorie peut être antidatée';
 end if;
 select count(*) into nb_lots from public.lots where bien_id=p_bien and etat<>'archive';
 if jsonb_typeof(p_lignes) is distinct from 'array' or jsonb_array_length(p_lignes)<>nb_lots
   or (select count(distinct x.lot_id) from jsonb_to_recordset(p_lignes) x(lot_id uuid))<>nb_lots
   or exists(select from jsonb_to_recordset(p_lignes) x(lot_id uuid,pourcentage numeric)
     where x.pourcentage is null or x.pourcentage<0 or x.pourcentage>100 or not exists(
       select from public.lots l where l.id=x.lot_id and l.bien_id=p_bien and l.organization_id=bien.organization_id and l.etat<>'archive')) then
  raise exception 'La clé doit couvrir exactement les % lots actifs du bien',nb_lots;
 end if;
 select sum(round(x.pourcentage,2)) into total from jsonb_to_recordset(p_lignes) x(pourcentage numeric);
 if total is distinct from 100.00 then raise exception 'La clé doit totaliser exactement 100 %%'; end if;
 if p_mode='tantiemes' and exists(select from jsonb_to_recordset(p_lignes) x(lot_id uuid,pourcentage numeric)
   join public.lots l on l.id=x.lot_id where (categorie is null or x.pourcentage>0) and coalesce(l.tantieme,0)<=0) then
  raise exception 'Renseignez les tantièmes des lots inclus avant de valider la clé';
 end if;
 update public.cles_repartition set invalidated_at=clock_timestamp()
 where bien_id=p_bien and categorie_fourniture is not distinct from categorie and invalidated_at is null;
 insert into public.cles_repartition(bien_id,organization_id,mode,created_by,date_effet,categorie_fourniture)
 values(p_bien,bien.organization_id,p_mode,(select auth.uid()),p_date_effet,categorie) returning id into cle;
 insert into public.cle_repartition_lignes(cle_id,lot_id,pourcentage)
 select cle,x.lot_id,round(x.pourcentage,2) from jsonb_to_recordset(p_lignes) x(lot_id uuid,pourcentage numeric);
 return cle;
end $$;
revoke all on function public.valider_cle_repartition(uuid,public.cle_mode,jsonb,date,text) from public,anon;
grant execute on function public.valider_cle_repartition(uuid,public.cle_mode,jsonb,date,text) to authenticated,service_role;

create or replace function public.valider_cle_repartition(p_bien uuid,p_mode public.cle_mode,p_lignes jsonb,p_date_effet date)
returns uuid language sql security invoker set search_path='' as $$
 select public.valider_cle_repartition(p_bien,p_mode,p_lignes,p_date_effet,null);
$$;

-- Les deux anciennes mentions libres restent consultables. Aucun nom n’est converti en rôle par déduction.
alter table public.contrats_fourniture
 add column if not exists role_souscripteur text check (role_souscripteur in ('proprietaire','locataire')),
 add column if not exists role_payeur text check (role_payeur in ('proprietaire','locataire'));
alter table public.compteurs_consommation add column if not exists contrat_id uuid;
do $$
begin
 if not exists(select from pg_constraint where conrelid='public.compteurs_consommation'::regclass and conname='compteur_contrat_meme_organisation') then
  alter table public.compteurs_consommation add constraint compteur_contrat_meme_organisation
   foreign key(contrat_id,organization_id) references public.contrats_fourniture(id,organization_id);
 end if;
end $$;
create index if not exists compteurs_contrat_organisation_idx on public.compteurs_consommation(contrat_id,organization_id);

create or replace function consommations_interne.garder_compteur_contrat()
returns trigger language plpgsql security invoker set search_path='' as $$
declare contrat public.contrats_fourniture;
begin
 if new.contrat_id is null then return new; end if;
 select * into contrat from public.contrats_fourniture where id=new.contrat_id and organization_id=new.organization_id;
 if not found or contrat.bien_id<>new.bien_id or (contrat.lot_id is not null and contrat.lot_id is distinct from new.lot_id)
   or not ((contrat.categorie='eau' and new.type in ('eau_froide','eau_chaude'))
    or (contrat.categorie in ('electricite_commune','electricite_privative') and new.type='electricite')
    or (contrat.categorie='gaz' and new.type='gaz') or (contrat.categorie='chauffage' and new.type='chauffage')) then
  raise exception 'Choisissez un contrat du même bien, du même fluide et du lot concerné';
 end if;
 return new;
end $$;
revoke execute on function consommations_interne.garder_compteur_contrat() from public,anon,authenticated;
drop trigger if exists conso_compteur_contrat on public.compteurs_consommation;
create trigger conso_compteur_contrat before insert or update of contrat_id,organization_id,bien_id,lot_id,type
 on public.compteurs_consommation for each row execute function consommations_interne.garder_compteur_contrat();

create or replace function consommations_interne.garder_contrat_avec_compteurs()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if (new.bien_id,new.lot_id,new.categorie) is distinct from (old.bien_id,old.lot_id,old.categorie)
   and exists(select from public.compteurs_consommation where contrat_id=old.id) then
  raise exception 'Détachez d’abord les compteurs avant de changer le périmètre du contrat';
 end if;
 return new;
end $$;
revoke execute on function consommations_interne.garder_contrat_avec_compteurs() from public,anon,authenticated;
drop trigger if exists conso_contrat_avec_compteurs on public.contrats_fourniture;
create trigger conso_contrat_avec_compteurs before update of bien_id,lot_id,categorie on public.contrats_fourniture
 for each row execute function consommations_interne.garder_contrat_avec_compteurs();

-- Le remplaçant reprend le même contrat avec la chaîne de mesures déjà enregistrée.
create or replace function consommations_interne.reprendre_contrat_compteur()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 update public.compteurs_consommation set contrat_id=(select contrat_id from public.compteurs_consommation where id=new.ancien_id)
 where id=new.nouveau_id;
 return new;
end $$;
revoke execute on function consommations_interne.reprendre_contrat_compteur() from public,anon,authenticated;
drop trigger if exists conso_reprendre_contrat_compteur on public.remplacements_compteur;
create trigger conso_reprendre_contrat_compteur after insert on public.remplacements_compteur
 for each row execute function consommations_interne.reprendre_contrat_compteur();

-- Un règlement direct du locataire n’est pas une dépense à inscrire dans le journal du bailleur.
create or replace function consommations_interne.garder_paiement_bailleur()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if exists (select from public.factures_fourniture f join public.contrats_fourniture c on c.id=f.contrat_id
   where f.id=new.facture_id and f.organization_id=new.organization_id and c.role_payeur='locataire') then
  raise exception 'Le locataire règle cette facture directement au fournisseur';
 end if;
 return new;
end $$;
revoke execute on function consommations_interne.garder_paiement_bailleur() from public,anon,authenticated;
drop trigger if exists conso_paiement_bailleur on public.paiements_factures_fourniture;
create trigger conso_paiement_bailleur before insert on public.paiements_factures_fourniture
 for each row execute function consommations_interne.garder_paiement_bailleur();

-- Le contrôle s’exécute dans les mêmes RPC que le calcul existant, y compris les reprises automatiques.
create or replace function consommations_interne.garder_cadre_repartition()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
 facture public.factures_fourniture;
 contrat public.contrats_fourniture;
 cle uuid;
 mode text := new.source->>'mode';
begin
 if tg_op='UPDATE' and old.statut='validee' then return new; end if;
 select * into facture from public.factures_fourniture where id=new.facture_id and organization_id=new.organization_id;
 select * into contrat from public.contrats_fourniture where id=facture.contrat_id and organization_id=new.organization_id;
 if contrat.role_payeur='locataire' and exists(select from jsonb_array_elements(new.lignes) x where (x->>'recuperable')::boolean) then
  raise exception 'Cette charge est payée directement par le locataire et ne peut pas être récupérée une seconde fois';
 end if;
 if mode='consommations' and exists(
   select from jsonb_to_recordset(new.lignes) x(compteur_id uuid)
   join public.compteurs_consommation m on m.id=x.compteur_id
   where (m.contrat_id is not null and m.contrat_id<>contrat.id)
      or (m.contrat_id is null and exists(select from public.compteurs_consommation lie
         where lie.contrat_id=contrat.id and lie.lot_id is not distinct from m.lot_id and lie.date_index_initial<=facture.periode_fin))
 ) then raise exception 'Choisissez les compteurs rattachés au contrat de cette facture'; end if;
 if contrat.lot_id is null then
  perform 1 from public.biens b where b.id=contrat.bien_id and b.organization_id=contrat.organization_id for share;
  select c.id into cle from public.cles_repartition c
  where c.organization_id=new.organization_id and c.bien_id=contrat.bien_id and c.categorie_fourniture=contrat.categorie
    and c.date_effet<=facture.periode_debut
  order by c.date_effet desc,c.invalidated_at desc nulls first,c.created_at desc,c.id limit 1;
  if exists(select from public.cles_repartition c where c.bien_id=contrat.bien_id and c.categorie_fourniture=contrat.categorie
      and c.date_effet>facture.periode_debut and c.date_effet<=facture.periode_fin) then
   raise exception 'La clé de cette charge a changé pendant la facture. Séparez les périodes';
  end if;
 end if;
 if tg_op='UPDATE' and new.statut='validee' and (old.source->>'cle_categorie') is distinct from cle::text then
  raise exception 'La clé de cette charge a changé. Recalculez la répartition avant de valider';
 end if;
 if cle is null then return new; end if;
 if exists(select from jsonb_to_recordset(new.lignes) x(lot_id uuid) where not exists(
   select from public.cle_repartition_lignes l where l.cle_id=cle and l.lot_id=x.lot_id and l.pourcentage>0))
  or exists(select from public.cle_repartition_lignes l where l.cle_id=cle and l.pourcentage>0 and not exists(
   select from jsonb_to_recordset(new.lignes) x(lot_id uuid) where x.lot_id=l.lot_id)) then
  raise exception 'Les lots répartis doivent correspondre à ceux inclus dans la clé de cette charge';
 end if;
 if (mode='cle' or facture.frais_fixes_cents>0) and exists(
   with poids as (
    select x.lot_id,sum(x.poids) variable,sum(x.poids_fixe) fixe
    from jsonb_to_recordset(new.lignes) x(lot_id uuid,poids numeric,poids_fixe numeric) group by x.lot_id
   ), total as (select sum(variable) variable,sum(fixe) fixe from poids)
   select from poids p cross join total t join public.cle_repartition_lignes l on l.cle_id=cle and l.lot_id=p.lot_id
   where (mode='cle' and p.variable*100<>t.variable*l.pourcentage)
      or (facture.frais_fixes_cents>0 and p.fixe*100<>t.fixe*l.pourcentage)
 ) then raise exception 'Les proportions réparties doivent reprendre la clé de cette charge'; end if;
 new.source:=jsonb_set(new.source,'{cle_categorie}',to_jsonb(cle));
 return new;
end $$;
revoke execute on function consommations_interne.garder_cadre_repartition() from public,anon,authenticated;
-- Avant conso_empreinte_repartition : la clé sélectionnée fait partie de la preuve figée.
drop trigger if exists conso_cadre_repartition on public.repartitions_fourniture;
create trigger conso_cadre_repartition before insert or update of lignes,source,statut on public.repartitions_fourniture
 for each row execute function consommations_interne.garder_cadre_repartition();
