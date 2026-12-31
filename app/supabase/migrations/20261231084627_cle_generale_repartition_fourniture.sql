-- Le calcul utilise la clé générale quand la charge n’a pas de clé dédiée.
create or replace function consommations_interne.garder_cadre_repartition()
returns trigger language plpgsql security invoker set search_path='' as $$
declare
 facture public.factures_fourniture;
 contrat public.contrats_fourniture;
 cle uuid;
 repli_general boolean := false;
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

  -- Les index seuls calculent la part variable. La clé générale reste nécessaire pour les frais fixes.
  repli_general := cle is null and (mode='cle' or facture.frais_fixes_cents>0);
  if repli_general then
   select c.id into cle from public.cles_repartition c
   where c.organization_id=new.organization_id and c.bien_id=contrat.bien_id and c.categorie_fourniture is null
     and c.date_effet<=facture.periode_debut
   order by c.date_effet desc,c.invalidated_at desc nulls first,c.created_at desc,c.id limit 1;
  end if;

  if exists(select from public.cles_repartition c where c.organization_id=new.organization_id and c.bien_id=contrat.bien_id
      and (c.categorie_fourniture=contrat.categorie or (repli_general and c.categorie_fourniture is null))
      and c.date_effet>facture.periode_debut and c.date_effet<=facture.periode_fin) then
   raise exception 'La clé de cette charge a changé pendant la facture. Séparez les périodes';
  end if;
 end if;

 -- Un brouillon antérieur sans clé générale tracée peut être validé après contrôle de ses parts.
 if tg_op='UPDATE' and new.statut='validee' and (old.source->>'cle_categorie') is distinct from cle::text
   and not (repli_general and old.source->>'cle_categorie' is null) then
  raise exception 'La clé de cette charge a changé. Recalculez la répartition avant de valider';
 end if;
 if cle is null then return new; end if;
 if exists(
  with lots_repartis as (
   select distinct x.lot_id from jsonb_to_recordset(new.lignes) x(lot_id uuid,poids_fixe numeric)
   -- Au compteur, la clé générale gouverne les frais fixes seulement.
   where not (repli_general and mode='consommations') or x.poids_fixe>0
  ), lots_cle as (
   select l.lot_id from public.cle_repartition_lignes l where l.cle_id=cle and l.pourcentage>0
  )
  select from lots_repartis r full join lots_cle l using(lot_id)
  where r.lot_id is null or l.lot_id is null
 ) then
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
 -- Garder l’empreinte que le gérant a lue en cas de retransmission de la validation d’un ancien brouillon.
 if tg_op='UPDATE' and new.statut='validee' and old.source->>'cle_categorie' is null then return new; end if;
 new.source:=jsonb_set(new.source,'{cle_categorie}',to_jsonb(cle));
 return new;
end $$;

revoke execute on function consommations_interne.garder_cadre_repartition() from public,anon,authenticated;
