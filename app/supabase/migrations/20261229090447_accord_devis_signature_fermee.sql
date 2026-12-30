-- Un budget maintenu ne peut pas rendre la signature obligatoire quand le superviseur ferme le service.
-- Le seul renseignement exposé est le résultat des deux interrupteurs, sans le montant du budget.
create or replace function public.signature_devis_ouverte()
returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null
    and public.service_payant_ouvert('signature_electronique')
    and coalesce((select devis_actif from public.signature_budget where singleton), false);
$$;
revoke all on function public.signature_devis_ouverte() from public, anon, service_role;
grant execute on function public.signature_devis_ouverte() to authenticated;

-- Garder la transaction de sélection (accord daté, auteur et événement) et les contrôles d'un circuit existant.
do $migration$
declare
  definition text := pg_get_functiondef('public.retenir_devis(uuid,uuid)'::regprocedure);
  ancien constant text := '(select devis_actif from public.signature_budget where singleton)';
  nouveau constant text := 'public.signature_devis_ouverte()';
begin
  if strpos(definition, nouveau) > 0 and strpos(definition, ancien) = 0 then return; end if;
  if strpos(definition, nouveau) > 0
    or (length(definition) - length(replace(definition, ancien, ''))) / length(ancien) <> 1 then
    raise exception 'La définition de retenir_devis ne correspond pas au contrôle attendu.';
  end if;
  execute replace(definition, ancien, nouveau);
end $migration$;
