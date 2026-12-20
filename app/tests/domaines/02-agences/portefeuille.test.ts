import { describe, expect, it } from "vitest";
import { peutVoirMandat, type AccesPortefeuille } from "@/domaines/02-agences/portefeuille";

const adhesion = { account_id: "alice", organization_id: "A", status: "active", role: "agent" };
const acces: AccesPortefeuille = {
  compteId: "alice", organisationId: "A", adhesion, delegations: [],
  maintenant: new Date("2026-12-19T12:00:00Z"),
};
const propre = { id: "m1", organization_id: "A", agent_account_id: "alice" };
const autre = { ...propre, id: "m2", agent_account_id: "bob" };
const libre = { ...propre, id: "m3", agent_account_id: null };
const externe = { ...propre, id: "m4", organization_id: "B" };
const delegation = {
  organization_id: "A", mandat_id: "m2", titulaire_id: "bob", delegue_id: "alice",
  debut: new Date("2026-12-18T23:00:00Z"), finExclusive: new Date("2026-12-19T23:00:00Z"),
};
const temporaire = { ...acces, delegations: [delegation] };
const admin = { ...acces, adhesion: { ...adhesion, role: "admin_agence" } };

function visibles(droits: AccesPortefeuille) {
  return [propre, autre, libre, externe].filter((m) => peutVoirMandat(droits, m));
}

describe("C01 — consultation du portefeuille de l’agence", () => {
  it("réserve les mandats sans titulaire à l’administration de leur agence", () => {
    expect(visibles(admin)).toEqual([propre, autre, libre]);
    expect(visibles(acces)).toEqual([propre]);
    expect(visibles(temporaire)).toEqual([propre, autre]);
  });

  it.each([acces, temporaire, admin])("refuse les droits périmés ou étrangers pour le rôle $adhesion.role", (droits) => {
    expect(visibles({ ...droits, adhesion: null })).toEqual([]);
    expect(visibles({ ...droits, adhesion: { ...droits.adhesion!, status: "inactive" } })).toEqual([]);
    expect(visibles({ ...droits, organisationId: "B" })).toEqual([]);
    expect(visibles({ ...droits, compteId: "bob" })).toEqual([]);
  });

  it("ne transporte pas le rôle administrateur après changement d’agence", () => {
    const dansB = { ...admin, organisationId: "B", adhesion: { ...adhesion, organization_id: "B" } };
    expect(visibles(dansB)).toEqual([externe]);
    expect(peutVoirMandat(dansB, { ...libre, organization_id: "B" })).toBe(false);
  });

  it.each(["proprietaire_direct", "locataire", "inconnu"])("refuse le rôle %s même avec délégation", (role) => {
    expect(visibles({ ...temporaire, adhesion: { ...adhesion, role } })).toEqual([]);
  });

  it("ne donne aucun accès par défaut à un agent sans portefeuille", () => {
    expect(visibles({ ...acces, compteId: "eve", adhesion: { ...adhesion, account_id: "eve" } })).toEqual([]);
  });

  it("inclut le début de la délégation et exclut le premier instant après sa fin", () => {
    const autorise = (maintenant: Date) => peutVoirMandat({ ...temporaire, maintenant }, autre);
    expect(autorise(new Date(delegation.debut.getTime() - 1))).toBe(false);
    expect(autorise(delegation.debut)).toBe(true);
    expect(autorise(new Date(delegation.finExclusive.getTime() - 1))).toBe(true);
    expect(autorise(delegation.finExclusive)).toBe(false);
    expect(autorise(new Date(NaN))).toBe(false);
  });

  it.each([
    { organization_id: "B" }, { mandat_id: "m3" }, { delegue_id: "eve" },
    { titulaire_id: "eve" }, { finExclusive: delegation.debut },
  ])("rejette une délégation incompatible %o", (changement) => {
    const delegations = [{ ...delegation, ...changement }];
    expect(peutVoirMandat({ ...acces, delegations }, autre)).toBe(false);
  });

  it("retire immédiatement la portée après réaffectation ou révocation", () => {
    expect(peutVoirMandat(temporaire, { ...autre, agent_account_id: "eve" })).toBe(false);
    expect(peutVoirMandat(temporaire, { ...autre, agent_account_id: null })).toBe(false);
    expect(peutVoirMandat({ ...temporaire, delegations: [] }, autre)).toBe(false);
  });
});
