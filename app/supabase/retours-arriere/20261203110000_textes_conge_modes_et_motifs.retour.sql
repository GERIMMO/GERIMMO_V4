-- RETOUR ARRIÈRE de 20261203110000_textes_conge_modes_et_motifs.sql : rend à mon_conge_locataire et à enregistrer_conge
-- leurs trois textes d'avant (« … à réception de votre lettre recommandée », « … — lettre recommandée à venir »,
-- « … (mutation, santé, perte d'emploi, RSA/AAH…) »), puis retire la version du registre. Chaque texte est vérifié avant
-- d'être remplacé ; une forme inattendue arrête le retour sans rien modifier. Règles, droits et données inchangés (les
-- alertes ouvertes entre-temps gardent leur titre). Rejouable. Une seule instruction DO.
do $retour_textes_conge$
declare
  r record;
  definition text;
begin
  for r in
    select * from (values
      ('public.mon_conge_locataire(uuid,text)'::regprocedure,
       $ancien$'Votre demande est déjà transmise — votre gestionnaire la confirmera à réception de votre lettre recommandée'$ancien$,
       $nouveau$'Votre départ est déjà annoncé — votre gestionnaire confirmera la date de fin de bail à réception de votre congé'$nouveau$),
      ('public.mon_conge_locataire(uuid,text)'::regprocedure,
       $ancien$'Intention de congé du locataire — lettre recommandée à venir'$ancien$,
       $nouveau$'Intention de congé du locataire — congé à recevoir'$nouveau$),
      ('public.enregistrer_conge(uuid,public.conge_par,date,smallint,text,uuid,numeric,text)'::regprocedure,
       $ancien$'Préavis réduit à 1 mois hors zone tendue : un justificatif est obligatoire (mutation, santé, perte d''emploi, RSA/AAH…)'$ancien$,
       $nouveau$'Préavis réduit à 1 mois hors zone tendue : le justificatif du motif de préavis réduit est obligatoire'$nouveau$)
    ) as t(fonction, avant, apres)
  loop
    definition := pg_get_functiondef(r.fonction);
    if cardinality(string_to_array(definition, r.apres)) = 2 and strpos(definition, r.avant) = 0 then
      execute replace(definition, r.apres, r.avant);
    elsif cardinality(string_to_array(definition, r.avant)) <> 2 or strpos(definition, r.apres) <> 0 then
      raise exception 'Définition inattendue de % : textes du congé inchangés.', r.fonction;
    end if;
  end loop;
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    delete from supabase_migrations.schema_migrations where version = '20261203110000';
  end if;
end $retour_textes_conge$;
