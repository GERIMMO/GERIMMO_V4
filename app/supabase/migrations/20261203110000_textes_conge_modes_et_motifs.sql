-- Audit Codex du 02/12/2026 (LA-01), « corrige tout » du dirigeant (03/12/2026) : trois textes écrits en base disaient
-- encore la lettre recommandée comme seul mode de congé, ou une liste de motifs tronquée.
--  · mon_conge_locataire, refus d'une seconde annonce : « … à réception de votre lettre recommandée » ;
--  · mon_conge_locataire, titre de l'alerte au gestionnaire : « … — lettre recommandée à venir » ;
--  · enregistrer_conge, refus d'un préavis réduit sans pièce : « … (mutation, santé, perte d'emploi, RSA/AAH…) ».
-- L'article 15 I de la loi du 6 juillet 1989 (25-8 en meublé ; lu sur Légifrance le 03/12/2026) admet aussi l'acte de
-- commissaire de justice et la remise en main propre contre récépissé ou émargement ; il prévoit six cas de préavis
-- réduit. Seuls ces trois textes changent : chaque remplacement vérifie que l'ancien texte figure une seule fois, sinon
-- la migration s'arrête sans rien modifier. Règles, droits et données inchangés (les alertes déjà ouvertes gardent leur
-- titre). Rejouable : un texte déjà remplacé est laissé tel quel.
do $textes_conge$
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
      continue;
    end if;
    if cardinality(string_to_array(definition, r.avant)) <> 2 or strpos(definition, r.apres) <> 0 then
      raise exception 'Définition inattendue de % : textes du congé inchangés.', r.fonction;
    end if;
    execute replace(definition, r.avant, r.apres);
  end loop;
end $textes_conge$;

select public.fermer_fonctions_a_anon();
