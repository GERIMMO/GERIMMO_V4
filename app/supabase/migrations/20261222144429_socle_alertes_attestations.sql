-- 08 · Les pièces du réseau appartiennent à l’entreprise, jamais à une agence.
-- Seule la supervision avec second facteur voit le dernier seuil atteint.
create table if not exists socle.alertes_attestations (
  piece_id uuid not null references public.artisan_pieces(id) on delete cascade,
  seuil integer not null check (seuil in (60,30,7,0)),
  signalee_le timestamptz not null default clock_timestamp(),
  primary key (piece_id,seuil)
);
alter table socle.alertes_attestations enable row level security;
revoke all on socle.alertes_attestations from public,anon,authenticated,service_role;

-- Les quatre contrôles historiques utilisent current_date. Leur journée doit
-- être celle de Paris, comme le dépôt et la maintenance, y compris à minuit.
alter function public.artisan_decennale_valide(uuid) set timezone = 'Europe/Paris';
alter function public.artisan_assurance_deposee(uuid) set timezone = 'Europe/Paris';
alter function public.artisans_a_valider() set timezone = 'Europe/Paris';
alter function public.traiter_inscription_artisan_atomique(uuid,text,text,boolean,boolean) set timezone = 'Europe/Paris';

-- En reprise après un arrêt, prévenir au seuil utile, sans rafale de rappels
-- obsolètes. Les pièces retirées sont exclues dès la transaction du dépôt.
create or replace function socle.signaler_echeances_pieces(p_jour date)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if not public.tache_planifiee_autorisee('maintenance-artisans') then return; end if;
  insert into socle.alertes_attestations(piece_id,seuil)
  select p.id,case when p.expire_le<=p_jour then 0
                   when p.expire_le<=p_jour+7 then 7
                   when p.expire_le<=p_jour+30 then 30 else 60 end
    from public.artisan_pieces p
   where p.retiree_le is null and p.expire_le<=p_jour+60
   order by p.id
  on conflict do nothing;
end;
$$;
revoke all on function socle.signaler_echeances_pieces(date) from public,anon,authenticated,service_role;

-- Même passage quotidien et même reprise que les devis. Conserver les
-- révisions D18, l’arrêt D06 et le nombre de devis retourné à la console.
do $raccord$
declare
  definition text := pg_get_functiondef('public.maintenance_artisans_interne()'::regprocedure);
  positionnement text := 'perform public.expirer_revisions_devis(v_jour);';
  ajout text := E'\n  perform socle.signaler_echeances_pieces(v_jour);';
begin
  if position(ajout in definition) > 0 then return; end if;
  if length(definition)-length(replace(definition,positionnement,'')) <> length(positionnement)
     or position('tache_planifiee_autorisee' in definition) = 0 then
    raise exception 'Maintenance modifiée, vérifier le raccordement des attestations';
  end if;
  execute replace(definition,positionnement,positionnement || ajout);
end $raccord$;

-- Liaison SQL à la création. L’appelant ne reçoit ni USAGE sur le schéma
-- privé ni accès à la table. Aucune référence de stockage dans le résultat.
create schema if not exists reseau_prive;
revoke all on schema reseau_prive from public,anon,authenticated,service_role;
create or replace function reseau_prive.alertes_attestations()
returns table (artisan_id uuid, entreprise text, nature text, expiration date, seuil integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null or not public.is_super_admin() then raise exception 'Accès refusé'; end if;
  return query
    select p.artisan_id,a.raison_sociale::text,p.type::text,p.expire_le,min(r.seuil)
      from socle.alertes_attestations r
      join public.artisan_pieces p on p.id=r.piece_id
      join public.artisans a on a.id=p.artisan_id
     where p.retiree_le is null
     group by p.id,a.id
     order by p.expire_le,p.id;
end;
$$;
revoke all on function reseau_prive.alertes_attestations() from public,anon,authenticated,service_role;
grant execute on function reseau_prive.alertes_attestations() to authenticated;

create or replace function public.alertes_attestations()
returns table (artisan_id uuid, entreprise text, nature text, expiration date, seuil integer)
language sql stable security invoker set search_path = ''
begin atomic
  select * from reseau_prive.alertes_attestations();
end;
revoke all on function public.alertes_attestations() from public,anon,authenticated,service_role;
grant execute on function public.alertes_attestations() to authenticated;
