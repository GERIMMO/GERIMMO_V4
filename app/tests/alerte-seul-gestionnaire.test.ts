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
  it("ne propose de confier qu'à plusieurs", () => {
    expect(confierPossible([])).toBe(false);
    expect(confierPossible([membre(1)])).toBe(false);
    expect(confierPossible([membre(1), membre(2)])).toBe(true);
  });
  it("la fenêtre cache « Confier à » et « confiée à » quand personne d'autre ne peut la recevoir", () => {
    expect(modale).toContain('alerte.criticite !== "informative" && confierPossible(membres) && (');
    expect(modale).toContain("${confierPossible(membres) ? ` · confiée à ${nomAssignation(alerte, membres)}` : \"\"}");
    expect(modale.match(/confiée à \$\{nomAssignation/g)).toHaveLength(1);
  });
});
