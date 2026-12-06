// Photo du dirigeant (04/12) : dans l'espace d'un propriétaire, la fenêtre d'une alerte proposait « Confier à », dont
// la seule option était « Toute l’agence », et disait « confiée à » sa propre adresse. Seul dans son espace, il n'a
// personne à qui confier : la fenêtre ne le propose plus (le serveur, lui, n'a jamais accepté un destinataire hors de
// l'espace : `escaladerAlerte` et `refusDestinataire`).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { confierPossible, type Membre } from "../src/app/agence/[orgId]/alertes/modale-alerte";

const membre = (n: number): Membre => ({ account_id: `a${n}`, email: `m${n}@exemple.fr`, role: "agent" });
const modale = readFileSync(resolve(__dirname, "..", "src/app/agence/[orgId]/alertes/modale-alerte.tsx"), "utf8");

describe("alerte d'un gestionnaire seul dans son espace", () => {
  const alerte = { criticite: "importante" } as const;
  it("ne propose de confier qu'à plusieurs, et jamais une alerte informative (branche de Codex, 05/12)", () => {
    expect(confierPossible([], alerte)).toBe(false);
    expect(confierPossible([membre(1)], alerte)).toBe(false);
    expect(confierPossible([membre(1), membre(2)], alerte)).toBe(true);
    expect(confierPossible([membre(1), membre(2)], { criticite: "informative" })).toBe(false);
  });
  it("la fenêtre cache « Confier à » et « confiée à » quand personne d'autre ne peut la recevoir", () => {
    expect(modale).toContain("{confierPossible(membres, alerte) && (");
    expect(modale).toContain("surtitre={membres.length > 1 ? `${niveau} · confiée à ${nomAssignation(alerte, membres)}` : niveau}");
    expect(modale.match(/confiée à \$\{nomAssignation/g)).toHaveLength(1);
  });
});
