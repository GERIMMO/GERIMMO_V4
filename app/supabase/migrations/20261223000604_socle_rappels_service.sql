-- 09 · Le service de rappel et son contrôle juste avant le transport lisent
-- la même liste. Pour 09 la clé fournie au service désigne le créneau confirmé.
-- Un report produit une nouvelle clé, même s’il conserve le jour initial.
alter table socle.rappels_planning drop constraint if exists rappels_planning_etat_check,
  add constraint rappels_planning_etat_check check (etat in ('attente','suspendu','echec','simule','obsolete','envoye'));
alter table socle.traces_rappels drop constraint if exists traces_rappels_etat_check,
  add constraint traces_rappels_etat_check check (etat in ('attente','suspendu','echec','simule','obsolete','envoye'));

create or replace function socle.rappels_admissibles()
returns table (intervention_id uuid, organization_id uuid, echeance text,
  destinataire text, adresse text, prenom text, emetteur text, artisan text,
  lot text, adresse_bien text, debut_prevu timestamptz, fin_prevue timestamptz,
  incident_numero text, categorie text, compte uuid, mission uuid)
language sql stable security invoker set search_path = '' as $$
  with horloge as (select (statement_timestamp() at time zone 'Europe/Paris')::date as aujourd),
  dates as (
    select c.*, m.compte_id as artisan, d.lot_id, d.bail_id,
           case when c.propose_par=m.compte_id then c.confirme_par else c.propose_par end as locataire,
           (c.debut at time zone 'Europe/Paris')::date as jour, h.aujourd
      from socle.creneaux_planning c
      join socle.missions_planning m using (organization_id,intervention_id,artisan_id)
      join socle.dossiers_planning d using (organization_id,incident_id)
      cross join horloge h
     where c.statut='confirme' and c.demarrage_id is null and m.reponse='acceptee'
       and c.confirme_le<=statement_timestamp() and public.envoi_automatique_ouvert('rappel_rendez_vous')
       and not exists (select 1 from public.supervision_arrets s where s.arrete and s.cle in ('global','rappels'))
       and exists (
         select 1 from socle.evenements e where e.organization_id=c.organization_id
           and e.type='intervention.planifiee' and e.cle=c.id::text
           and e.donnees->>'intervention_id'=c.intervention_id::text and e.donnees->>'creneau_id'=c.id::text)
       and not exists (
         select 1 from socle.evenements e where e.organization_id=c.organization_id
           and e.type in ('intervention.demarree','creneau.libere')
           and e.donnees->>'intervention_id'=c.intervention_id::text and e.donnees->>'creneau_id'=c.id::text)
  )
  select d.id,o.id,q.quand,u.qui,btrim(contact.email),null::text,o.name::text,a.raison_sociale::text,
         l.nom::text,coalesce(i.address_line1,'')::text,d.debut,d.fin,
         upper(left(d.intervention_id::text,8)),'Intervention planifiée'::text,u.compte,d.intervention_id
    from dates d
    join public.organizations o on o.id=d.organization_id and o.type='proprietaire_direct'
    join public.lots l on l.organization_id=o.id and l.id=d.lot_id
    join public.biens i on i.organization_id=o.id and i.id=l.bien_id and i.archived_at is null
    join public.artisans a on a.id=d.artisan_id and a.account_id=d.artisan
    join public.accounts artisan on artisan.id=a.account_id and artisan.efface_le is null
    cross join lateral (values ('artisan',d.artisan),('locataire',d.locataire)) u(qui,compte)
    cross join lateral (select case when d.jour=d.aujourd+1 then 'veille'
         when d.jour=d.aujourd+7 and (d.confirme_le at time zone 'Europe/Paris')::date<d.aujourd then 'j7' end as quand) q
    join public.accounts titulaire on titulaire.id=u.compte and titulaire.efface_le is null
    join auth.users contact on contact.id= titulaire.id
   where q.quand is not null and public.org_ecriture_ouverte(o.id)
     and a.statut_plateforme='valide' and a.siret_etat='verifie'
     and contact.email_confirmed_at is not null and length(btrim(contact.email))>0
     and contact.deleted_at is null and (contact.banned_until is null or contact.banned_until<=statement_timestamp())
     and not exists (select 1 from socle.rappels_planning r where r.organization_id=o.id and r.creneau_id=d.id
           and r.destinataire=u.qui and r.echeance=q.quand
           and (r.compte_id<>u.compte or r.etat not in ('attente','suspendu')))
     and (u.qui='artisan' or (d.locataire<>d.artisan and exists (
       select 1 from public.memberships m
         join public.persons p on p.organization_id=m.organization_id and p.account_id=m.account_id
         join public.baux b on b.organization_id=o.id and b.id=d.bail_id and b.lot_id=l.id
        where m.organization_id=o.id and m.account_id=u.compte and m.role='locataire'
          and m.status='active' and p.archived_at is null
          and b.etat in ('actif','preavis') and b.date_debut<=d.aujourd
          and (b.date_fin is null or b.date_fin>=d.jour)
          and (p.id=b.locataire_principal or exists (select 1 from public.bail_personnes bp
             where bp.organization_id=o.id and bp.bail_id=b.id and bp.person_id=p.id
               and bp.role='colocataire' and bp.date_depart is null))
          -- Sans preuve de présence à la date prévue, un congé suspend le rappel.
          and not exists (select 1 from socle.evenements e where e.organization_id=o.id
            and e.type='conge.enregistre' and e.donnees->>'bail_id'=b.id::text)
     )));
$$;
revoke all on function socle.rappels_admissibles() from public,anon,authenticated,service_role;

-- Les fonctions historiques restent intactes dans le schéma privé. Le retour
-- les remet à leur place sans recopier une ancienne version des règles.
do $$
begin
  if to_regprocedure('socle.rendez_vous_a_rappeler(integer)') is null then
    -- La migration historique refuse à juste titre tout changement de signature
    -- qui perdrait la date de la précédente confirmation. Vérifier les deux règles
    -- avant de les déléguer, y compris si un environnement est en retard.
    -- Un reformatage peut suffire à bloquer ce contrôle textuel. Dans ce cas,
    -- relire D22 et ajuster les repères avant de relancer la migration.
    if position('r.debut_prevu = c.debut_prevu' in pg_get_functiondef(
        'public.rendez_vous_a_rappeler(integer)'::regprocedure))=0
      or position('on conflict (intervention_id, echeance, destinataire, debut_prevu)' in pg_get_functiondef(
        'public.marquer_rappel_envoye(uuid,text,text,text)'::regprocedure))=0 then
      raise exception 'La gestion des rappels par date de D22 est requise';
    end if;
    alter function public.rendez_vous_a_rappeler(integer) set schema socle;
    alter function public.marquer_rappel_envoye(uuid,text,text,text) set schema socle;
  end if;
end $$;
revoke all on function socle.rendez_vous_a_rappeler(integer),socle.marquer_rappel_envoye(uuid,text,text,text)
  from public,anon,authenticated,service_role;

create or replace function public.rendez_vous_a_rappeler(p_limite integer default 200)
returns table (intervention_id uuid, organization_id uuid, echeance text,
  destinataire text, adresse text, prenom text, emetteur text, artisan text,
  lot text, adresse_bien text, debut_prevu timestamptz, fin_prevue timestamptz,
  incident_numero text, categorie text)
language sql stable security definer set search_path = '' as $$
  -- Décision D22 (LOC-21) : l’historique exclut la seule date déjà rappelée.
  -- Pour 09, la confirmation identifie également la date après report.
  select * from socle.rendez_vous_a_rappeler(p_limite)
  union all
  select r.intervention_id,r.organization_id,r.echeance,r.destinataire,r.adresse,r.prenom,
         r.emetteur,r.artisan,r.lot,r.adresse_bien,r.debut_prevu,r.fin_prevue,r.incident_numero,r.categorie
    from socle.rappels_admissibles() r where (select auth.uid()) is null
  order by debut_prevu,intervention_id,destinataire
  limit greatest(1,least(p_limite,500));
$$;

create or replace function public.marquer_rappel_envoye(
  p_intervention uuid, p_echeance text, p_destinataire text, p_adresse text
) returns boolean language plpgsql security definer set search_path = '' as $$
declare cible record; rappel uuid;
begin
  if not exists (select 1 from socle.creneaux_planning where id=p_intervention) then
    -- Décision D22 (LOC-21) : conserver le début prévu dans la clé historique.
    return socle.marquer_rappel_envoye(p_intervention,p_echeance,p_destinataire,p_adresse);
  end if;
  if (select auth.uid()) is not null then return false; end if;
  -- Deux passages après le même accusé de réception conservent une seule trace.
  select * into strict cible from socle.rappels_admissibles() r
   where r.intervention_id=p_intervention and r.echeance=p_echeance
     and r.destinataire=p_destinataire and r.adresse=p_adresse;
  insert into socle.rappels_planning as r
    (organization_id,intervention_id,creneau_id,destinataire,compte_id,echeance,etat)
    values (cible.organization_id,cible.mission,p_intervention,p_destinataire,cible.compte,p_echeance,'envoye')
    on conflict (organization_id,creneau_id,destinataire,echeance)
      do update set etat='envoye' where r.etat in ('attente','suspendu') and r.compte_id=excluded.compte_id
    returning id into rappel;
  if rappel is not null then
    insert into socle.traces_rappels(organization_id,rappel_id,etat) values (cible.organization_id,rappel,'envoye');
  end if;
  return true;
exception when no_data_found then
  return exists (select 1 from socle.rappels_planning r where r.creneau_id=p_intervention
      and r.destinataire=p_destinataire and r.echeance=p_echeance and r.etat='envoye');
end $$;
revoke all on function public.rendez_vous_a_rappeler(integer),public.marquer_rappel_envoye(uuid,text,text,text)
  from public,anon,authenticated,service_role;
grant execute on function public.rendez_vous_a_rappeler(integer),public.marquer_rappel_envoye(uuid,text,text,text)
  to service_role;
notify pgrst, 'reload schema';
