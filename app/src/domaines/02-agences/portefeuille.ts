import "server-only";

type Mandat = {
  id: string;
  organization_id: string;
  agent_account_id: string | null;
};

type Delegation = {
  organization_id: string;
  mandat_id: string;
  titulaire_id: string;
  delegue_id: string;
  debut: Date;
  finExclusive: Date;
};

// Données de confiance renouvelées par 00 à chaque accès, jamais issues du formulaire.
// Le socle fournit les délégations non révoquées et convertit les bornes en instants.
export type AccesPortefeuille = {
  compteId: string;
  organisationId: string;
  adhesion: {
    account_id: string;
    organization_id: string | null;
    status: string;
    role: string;
  } | null;
  delegations: readonly Delegation[];
  maintenant: Date;
};

// Portée de consultation uniquement. Ce filtre ne vaut pas autorisation de paiement.
export function peutVoirMandat(acces: AccesPortefeuille, mandat: Mandat): boolean {
  const { compteId, organisationId, adhesion, delegations, maintenant } = acces;
  if (
    !compteId || !organisationId || !mandat.id ||
    mandat.organization_id !== organisationId ||
    adhesion?.status !== "active" ||
    adhesion.account_id !== compteId ||
    adhesion.organization_id !== organisationId
  ) return false;

  if (adhesion.role === "admin_agence") return true;
  if (adhesion.role !== "agent" || !mandat.agent_account_id) return false;
  if (mandat.agent_account_id === compteId) return true;

  // Une réaffectation invalide les délégations de l’ancien titulaire.
  return delegations.some((d) =>
    d.organization_id === organisationId &&
    d.mandat_id === mandat.id &&
    d.titulaire_id === mandat.agent_account_id &&
    d.delegue_id === compteId &&
    d.debut <= maintenant && maintenant < d.finExclusive
  );
}
