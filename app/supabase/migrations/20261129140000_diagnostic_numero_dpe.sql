-- Rénovation et aides : le numéro du DPE enregistré avec le diagnostic (décision du dirigeant du 29/11/2026 :
-- « Oui, enregistre le numéro du DPE, continue »).
--
-- L'écran « Rénovation et aides » vérifie un DPE auprès de l'ADEME à partir de son numéro (20261129130000). Tant que ce
-- numéro n'est pas conservé, le propriétaire le retape à chaque vérification. La colonne `diagnostics.numero_dpe` le
-- garde avec le diagnostic : la vérification se lance alors depuis la carte du logement, sans rien retaper.
--
--  · Facultatif : aucun diagnostic existant n'est modifié, aucun dépôt n'est bloqué.
--  · Réservé au DPE, au format publié par l'ADEME : 13 caractères, quatre chiffres, une lettre majuscule, sept chiffres,
--    une lettre majuscule (relevé le 29/11/2026 sur 2 000 DPE des données ouvertes ; mémo des aides, § 10).
--  · Pas d'unicité : un DPE collectif vaut pour plusieurs logements d'un immeuble avec le même rapport (X07).
--  · Les droits ne changent pas : la table garde ses règles d'accès par ligne (gérants de l'organisation) ; la colonne
--    hérite des droits de la table.
--
-- À appliquer AVANT le code : l'écran lit la colonne. Rejouable.
alter table public.diagnostics add column if not exists numero_dpe text;

comment on column public.diagnostics.numero_dpe is
  'Numéro du DPE tel que l''ADEME le publie (13 caractères), recopié du rapport ; facultatif, DPE seulement.';

do $numero$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.diagnostics'::regclass and conname = 'diagnostics_numero_dpe_check'
  ) then
    alter table public.diagnostics add constraint diagnostics_numero_dpe_check
      check (numero_dpe is null or (type = 'dpe' and numero_dpe ~ '^[0-9]{4}[A-Z][0-9]{7}[A-Z]$'));
  end if;
end $numero$;

select public.fermer_fonctions_a_anon();
