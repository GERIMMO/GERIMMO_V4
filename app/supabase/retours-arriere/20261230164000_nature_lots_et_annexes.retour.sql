begin;
set local lock_timeout='10s';
do $$
begin
  if exists(select from public.lots l join public.biens b on b.id=l.bien_id and b.organization_id=l.organization_id
    where l.type_lot is distinct from public.nature_lot_du_bien(b.type)) then
    raise exception 'Retour refusé : des lots ont une nature propre. Conservez leurs données et corrigez en avant.';
  end if;
end $$;
do $migration$
declare
 definition text;
 sig text;
 avant text;
 apres text;
begin
 sig := 'public.lot_blocages_location(uuid)';
 definition := pg_get_functiondef(sig::regprocedure);
 avant := $a$v_habitation := v_bien.type in ('appartement', 'maison', 'immeuble');$a$;
 apres := $b$v_habitation := v_lot.type_lot = 'logement';$b$;
 if strpos(definition,apres)=0 then raise exception 'Définition inattendue de %',sig; end if;
 execute replace(definition,apres,avant);

 sig := 'public.decouper_bien(uuid,jsonb)';
 definition := pg_get_functiondef(sig::regprocedure);
 avant := $a$insert into public.lots (bien_id, organization_id, nom, surface_m2, pieces)$a$;
 apres := $b$insert into public.lots (bien_id, organization_id, nom, surface_m2, pieces, type_lot)$b$;
 if strpos(definition,apres)=0 then raise exception 'Définition inattendue de %',sig; end if;
 definition := replace(definition,apres,avant);
 avant := $a$nullif(v_lot->>'pieces', '')::integer)$a$;
 apres := $b$nullif(v_lot->>'pieces', '')::integer, nullif(v_lot->>'type_lot',''))$b$;
 if strpos(definition,apres)=0 then raise exception 'Définition inattendue de %',sig; end if;
 execute replace(definition,apres,avant);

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
 if strpos(definition,apres)=0 then raise exception 'Définition inattendue de %',sig; end if;
 definition := replace(definition,apres,avant);
 avant := $a$select id into strict v_lot from public.lots where bien_id=v_bien;$a$;
 apres := $b$select id into strict v_lot from public.lots where bien_id=v_bien;
 update public.lots set type_lot=coalesce(nullif(v_item->>'type_lot',''),public.nature_lot_du_bien(v_type)) where id=v_lot;$b$;
 if strpos(definition,apres)=0 then raise exception 'Définition inattendue de %',sig; end if;
 definition := replace(definition,apres,avant);
 avant := $a$'surface_m2',value->'surface_m2','pieces',value->'pieces')$a$;
 apres := $b$'surface_m2',value->'surface_m2','pieces',value->'pieces','type_lot',value->'type_lot')$b$;
 if strpos(definition,apres)=0 then raise exception 'Définition inattendue de %',sig; end if;
 execute replace(definition,apres,avant);

 sig := 'public.importer_parc(uuid,jsonb,boolean)';
 definition := pg_get_functiondef(sig::regprocedure);
 avant := $a$    -- Quote-part : absente vaut 100 (un seul propriétaire, le cas courant).$a$;
 apres := $b$    if v_erreur is null and nullif(btrim(l->>'type_lot'),'') is not null
      and lower(btrim(l->>'type_lot')) not in ('logement','cave','parking_garage','local','autre') then
      v_erreur := 'Type de lot inconnu. Choisissez logement, cave, parking_garage, local ou autre.';
    end if;

    -- Quote-part : absente vaut 100 (un seul propriétaire, le cas courant).$b$;
 if strpos(definition,apres)=0 then raise exception 'Définition inattendue de %',sig; end if;
 definition := replace(definition,apres,avant);
 avant := $a$insert into public.lots (bien_id, organization_id, nom, etage, surface_m2, pieces)$a$;
 apres := $b$insert into public.lots (bien_id, organization_id, nom, etage, surface_m2, pieces, type_lot)$b$;
 if strpos(definition,apres)=0 then raise exception 'Définition inattendue de %',sig; end if;
 definition := replace(definition,apres,avant);
 avant := $a$nullif(btrim(coalesce(l->>'pieces','')),'')::integer)$a$;
 apres := $b$nullif(btrim(coalesce(l->>'pieces','')),'')::integer, nullif(lower(btrim(l->>'type_lot')),''))$b$;
 if strpos(definition,apres)=0 then raise exception 'Définition inattendue de %',sig; end if;
 execute replace(definition,apres,avant);
end $migration$;
do $$
declare
 definition text := pg_get_functiondef('public.lot_blocages_location(uuid)'::regprocedure);
 avant text := $a$if v_lot.surface_m2 is null then$a$;
 apres text := $b$if v_lot.type_lot='logement' and v_lot.surface_m2 is null then$b$;
begin
 if strpos(definition,apres)=0 then raise exception 'Le contrôle de surface du lot a changé'; end if;
 execute replace(definition,apres,avant);
end $$;
drop trigger nature_lot on public.lots;
drop trigger nature_lot_insertion on public.lots;
drop function public.garder_type_lot();
alter table public.lots drop column type_lot;
drop function public.nature_lot_du_bien(public.bien_type);
delete from supabase_migrations.schema_migrations where version in ('20261230164000','20261230164000_nature_lots_et_annexes');
commit;
