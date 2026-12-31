-- La nature appartient au lot, y compris dans un même immeuble mixte.
create or replace function public.nature_lot_du_bien(p_type public.bien_type)
returns text language sql immutable strict security invoker set search_path='' as $$
 select case when p_type in ('appartement','maison','immeuble') then 'logement'
  when p_type='parking' then 'parking_garage' when p_type='local' then 'local' else 'autre' end;
$$;
revoke all on function public.nature_lot_du_bien(public.bien_type) from public,anon;
grant execute on function public.nature_lot_du_bien(public.bien_type) to authenticated,service_role;

alter table public.lots add column if not exists type_lot text
 check (type_lot in ('logement','cave','parking_garage','local','autre'));
update public.lots l set type_lot=public.nature_lot_du_bien(b.type) from public.biens b
 where b.id=l.bien_id and b.organization_id=l.organization_id and l.type_lot is null;
-- `lots_coherence_bail` est différé : sur une base qui a déjà des lots, ses contrôles en attente de la mise à jour ci-dessus
-- interdiraient de modifier la table dans la même transaction. On les fait passer maintenant, puis on rend le différé.
set constraints public.lots_coherence_bail immediate;
alter table public.lots alter column type_lot set not null;
set constraints public.lots_coherence_bail deferred;

create or replace function public.garder_type_lot()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.type_lot is null then
  select public.nature_lot_du_bien(b.type) into new.type_lot from public.biens b
  where b.id=new.bien_id and b.organization_id=new.organization_id;
 end if;
 if tg_op='UPDATE' and new.type_lot is distinct from old.type_lot and old.etat<>'brouillon' then
  raise exception 'Le type de lot se corrige pendant la préparation de la fiche';
 end if;
 return new;
end $$;
revoke all on function public.garder_type_lot() from public,anon,authenticated;
drop trigger if exists nature_lot on public.lots;
create trigger nature_lot before update of type_lot on public.lots
 for each row execute function public.garder_type_lot();
-- À l'insertion, les chargements historiques sans type doivent aussi remplir la colonne en mode réplica.
drop trigger if exists nature_lot_insertion on public.lots;
create trigger nature_lot_insertion before insert on public.lots
 for each row execute function public.garder_type_lot();
alter table public.lots enable always trigger nature_lot_insertion;

-- Les fonctions en vigueur gardent tous leurs contrôles et les signatures utilisées par les appels historiques.
do $migration$
declare
 definition text;
 sig text;
 avant text;
 apres text;
begin
 if strpos(pg_get_functiondef('public.lot_blocages_location(uuid)'::regprocedure),'v_habitation := v_lot.type_lot')>0
    and strpos(pg_get_functiondef('public.decouper_bien(uuid,jsonb)'::regprocedure),$marque$v_lot->>'type_lot'$marque$)>0
    and strpos(pg_get_functiondef('public.creer_bien_complet(uuid,uuid,jsonb)'::regprocedure),$marque$v_item->>'type_lot'$marque$)>0
    and strpos(pg_get_functiondef('public.importer_parc(uuid,jsonb,boolean)'::regprocedure),$marque$l->>'type_lot'$marque$)>0 then
  return;
 end if;
 sig := 'public.lot_blocages_location(uuid)';
 definition := pg_get_functiondef(sig::regprocedure);
 avant := $a$v_habitation := v_bien.type in ('appartement', 'maison', 'immeuble');$a$;
 apres := $b$v_habitation := v_lot.type_lot = 'logement';$b$;
 if strpos(definition,avant)=0 then raise exception 'Définition inattendue de %',sig; end if;
 execute replace(definition,avant,apres);

 sig := 'public.decouper_bien(uuid,jsonb)';
 definition := pg_get_functiondef(sig::regprocedure);
 avant := $a$insert into public.lots (bien_id, organization_id, nom, surface_m2, pieces)$a$;
 apres := $b$insert into public.lots (bien_id, organization_id, nom, surface_m2, pieces, type_lot)$b$;
 if strpos(definition,avant)=0 then raise exception 'Définition inattendue de %',sig; end if;
 definition := replace(definition,avant,apres);
 avant := $a$nullif(v_lot->>'pieces', '')::integer)$a$;
 apres := $b$nullif(v_lot->>'pieces', '')::integer, nullif(v_lot->>'type_lot',''))$b$;
 if strpos(definition,avant)=0 then raise exception 'Définition inattendue de %',sig; end if;
 execute replace(definition,avant,apres);

 sig := 'public.creer_bien_complet(uuid,uuid,jsonb)';
 definition := pg_get_functiondef(sig::regprocedure);
 avant := $a$if v_surface is null or v_surface::text in ('NaN','Infinity','-Infinity') or v_surface<=0
   or v_pieces is null or v_pieces::text in ('NaN','Infinity','-Infinity') or v_pieces<1 or v_pieces<>trunc(v_pieces) then
   raise exception 'Surface et nombre de pièces valides obligatoires pour chaque lot.';$a$;
 apres := $b$if coalesce(nullif(v_item->>'type_lot',''),public.nature_lot_du_bien(v_type)) not in ('logement','cave','parking_garage','local','autre') then
   raise exception 'Choisissez un type de lot proposé.';
  end if;
  if (v_surface is not null and (v_surface::text in ('NaN','Infinity','-Infinity') or v_surface<=0))
   or (v_pieces is not null and (v_pieces::text in ('NaN','Infinity','-Infinity') or v_pieces<1 or v_pieces<>trunc(v_pieces)))
   or (coalesce(nullif(v_item->>'type_lot',''),public.nature_lot_du_bien(v_type))='logement' and (v_surface is null or v_pieces is null)) then
   raise exception 'Surface et nombre de pièces valides obligatoires pour chaque logement.';$b$;
 if strpos(definition,avant)=0 then raise exception 'Définition inattendue de %',sig; end if;
 definition := replace(definition,avant,apres);
 avant := $a$select id into strict v_lot from public.lots where bien_id=v_bien;$a$;
 apres := $b$select id into strict v_lot from public.lots where bien_id=v_bien;
 update public.lots set type_lot=coalesce(nullif(v_item->>'type_lot',''),public.nature_lot_du_bien(v_type)) where id=v_lot;$b$;
 if strpos(definition,avant)=0 then raise exception 'Définition inattendue de %',sig; end if;
 definition := replace(definition,avant,apres);
 avant := $a$'surface_m2',value->'surface_m2','pieces',value->'pieces')$a$;
 apres := $b$'surface_m2',value->'surface_m2','pieces',value->'pieces','type_lot',value->'type_lot')$b$;
 if strpos(definition,avant)=0 then raise exception 'Définition inattendue de %',sig; end if;
 execute replace(definition,avant,apres);

 sig := 'public.importer_parc(uuid,jsonb,boolean)';
 definition := pg_get_functiondef(sig::regprocedure);
 avant := $a$    -- Quote-part : absente vaut 100 (un seul propriétaire, le cas courant).$a$;
 apres := $b$    if v_erreur is null and nullif(btrim(l->>'type_lot'),'') is not null
      and lower(btrim(l->>'type_lot')) not in ('logement','cave','parking_garage','local','autre') then
      v_erreur := 'Type de lot inconnu. Choisissez logement, cave, parking_garage, local ou autre.';
    end if;

    -- Quote-part : absente vaut 100 (un seul propriétaire, le cas courant).$b$;
 if strpos(definition,avant)=0 then raise exception 'Définition inattendue de %',sig; end if;
 definition := replace(definition,avant,apres);
 avant := $a$insert into public.lots (bien_id, organization_id, nom, etage, surface_m2, pieces)$a$;
 apres := $b$insert into public.lots (bien_id, organization_id, nom, etage, surface_m2, pieces, type_lot)$b$;
 if strpos(definition,avant)=0 then raise exception 'Définition inattendue de %',sig; end if;
 definition := replace(definition,avant,apres);
 avant := $a$nullif(btrim(coalesce(l->>'pieces','')),'')::integer)$a$;
 apres := $b$nullif(btrim(coalesce(l->>'pieces','')),'')::integer, nullif(lower(btrim(l->>'type_lot')),''))$b$;
 if strpos(definition,avant)=0 then raise exception 'Définition inattendue de %',sig; end if;
 execute replace(definition,avant,apres);
end $migration$;

-- La surface d'une annexe peut être encore inconnue, sans règle de surface habitable.
do $$
declare
 definition text := pg_get_functiondef('public.lot_blocages_location(uuid)'::regprocedure);
 avant text := $a$if v_lot.surface_m2 is null then$a$;
 apres text := $b$if v_lot.type_lot='logement' and v_lot.surface_m2 is null then$b$;
begin
 if strpos(definition,apres)>0 then return; end if;
 if strpos(definition,avant)=0 then raise exception 'Le contrôle de surface du lot a changé'; end if;
 execute replace(definition,avant,apres);
end $$;
