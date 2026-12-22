type Selection = { candidature_id: string; lot_id: string };
type Lease = { bail_id: string; lot_id: string };

export type SelectionFact = { organization_id: string; version: 1 } & (
  | { type: "candidature.retenue"; donnees: Selection }
  | { type: "bail.signe"; donnees: Lease }
);

// Entrée locale déjà vérifiée par le futur raccordement de 00, hors contrat v1.
export type VerifiedLink = Selection & Lease & { organization_id: string };

export type Preparation = Selection & { organization_id: string; bail_id: string | null };

function recordUnique(index: Map<string, string>, key: string, value: string) {
  if (index.has(key) && index.get(key) !== value) {
    throw new Error("Références incompatibles pour la préparation de garantie.");
  }
  index.set(key, value);
}

// Recalcul sur les faits connus d’une seule organisation, sans dépendre de leur ordre.
export function projectPreparations(
  organizationId: string,
  facts: readonly SelectionFact[],
  links: readonly VerifiedLink[],
): Preparation[] {
  const selections = new Map<string, string>();
  const leases = new Map<string, string>();
  const linkedLeases = new Map<string, string>();

  for (const fact of facts) {
    if (fact.organization_id !== organizationId) throw new Error("Organisation incorrecte.");
    if (fact.type === "candidature.retenue") {
      recordUnique(selections, fact.donnees.candidature_id, fact.donnees.lot_id);
    } else {
      recordUnique(leases, fact.donnees.bail_id, fact.donnees.lot_id);
    }
  }

  for (const link of links) {
    if (link.organization_id !== organizationId) throw new Error("Organisation incorrecte.");
    const selectedLot = selections.get(link.candidature_id);
    const signedLot = leases.get(link.bail_id);
    if ((selectedLot !== undefined && selectedLot !== link.lot_id) ||
        (signedLot !== undefined && signedLot !== link.lot_id)) {
      throw new Error("Le lot du lien ne correspond pas aux faits reçus.");
    }
    recordUnique(linkedLeases, link.candidature_id, link.bail_id);
  }

  return Array.from(selections, ([candidature_id, lot_id]) => {
    const leaseId = linkedLeases.get(candidature_id);
    return {
      organization_id: organizationId,
      candidature_id,
      lot_id,
      bail_id: leaseId !== undefined && leases.has(leaseId) ? leaseId : null,
    };
  });
}
