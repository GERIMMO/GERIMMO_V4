// Audit « concurrent hostile » du 01/12/2026 : la fiche créée dans « Personnes » depuis un bail en préparation revient à
// l'étape du bail d'où l'on est parti, la personne proposée ; sans contexte, la fin de la création propose une suite.
import { describe, expect, it, vi } from "vitest";
import {
  choixPourPersonneProposee, lienCreationPersonneDepuisBail, lienRetourBailApresPersonne, lienRetourBailApresSociete, lirePersonneProposee,
  joindreRetourBail, lireBailBrouillonDeRetour, lireRetourBailPersonne, suiteCreationPersonne,
} from "@/lib/retour-bail-personne";
import { indexEtapeBail } from "@/lib/champs-etape-bail";

const BAIL = "6f1c1f3e-2a4b-4c5d-8e9f-0a1b2c3d4e5f";
const PERSONNE = "11111111-2222-4333-8444-555555555555";
const LOT = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

describe("retour au bail depuis le profil ou le justificatif d’une société", () => {
  it.each([`/espace/org/profil`, `/espace/org/personnes/${PERSONNE}#pieces`])("transmet le bail et conserve l’ancre de %s", (destination) => {
    const href = new URL(joindreRetourBail(destination, BAIL), "http://localhost");
    expect(href.searchParams.get("retourBail")).toBe(BAIL);
    expect(href.searchParams.get("retourEtape")).toBe("2");
    expect(`${href.pathname}${href.hash}`).toBe(destination);
  });

  it("réserve le retour depuis la société au bail du logement qu'elle détient", () => {
    const bail = { bailId: BAIL, lotId: LOT, etape: 2 };
    const lien = (detentions: { lot_id: string }[] | null) => lienRetourBailApresSociete("org", "/espace", bail, detentions);
    expect(lien([{ lot_id: "autre" }, { lot_id: LOT }])).toBe(`/espace/org/baux/${BAIL}#etape-bail-2`);
    expect(lien([{ lot_id: "autre" }])).toBeNull();
    expect(lien(null)).toBeNull();
    expect(lienRetourBailApresSociete("org", "/espace", null, [{ lot_id: LOT }])).toBeNull();
  });

  it("ne propose le retour qu’après lecture du brouillon par l’utilisateur dans son espace", async () => {
    const maybeSingle = vi.fn().mockResolvedValueOnce({ data: { id: BAIL, lot_id: LOT }, error: null })
      .mockResolvedValueOnce({ data: null, error: null });
    const eq = vi.fn<(colonne: string, valeur: string) => unknown>();
    eq.mockImplementation(() => ({ eq, maybeSingle }));
    const db = { from: vi.fn(() => ({ select: () => ({ eq }) })) };
    const lire = (id: string) => lireBailBrouillonDeRetour(db as never, "org", { retourBail: id, retourEtape: "2" });
    expect(await lire(BAIL)).toEqual({ bailId: BAIL, etape: 2, lotId: LOT });
    expect(eq.mock.calls).toEqual([["id", BAIL], ["organization_id", "org"], ["etat", "brouillon"]]);
    expect(await lire(BAIL)).toBeNull();
    expect(await lire("https://exemple.invalid")).toBeNull();
    expect(db.from).toHaveBeenCalledTimes(2);
  });
});

describe("aller-retour entre le bail et la création d'une fiche", () => {
  it("le lien de création porte le bail, l'étape et le rôle, et ouvre le formulaire", () => {
    const url = new URL(lienCreationPersonneDepuisBail("org", BAIL, "garant", 2, "/espace"), "http://localhost");
    expect(url.pathname).toBe("/espace/org/personnes");
    expect(url.hash).toBe("#creer-fiche");
    expect(lireRetourBailPersonne(Object.fromEntries(url.searchParams))).toEqual({ bailId: BAIL, etape: 2, role: "garant" });
  });

  it("ignore un contexte qui n'est pas un identifiant de bail, ou un rôle inconnu : création ordinaire", () => {
    for (const retourBail of ["https://exemple.fr", "../../admin", "", undefined, [BAIL, BAIL]]) expect(lireRetourBailPersonne({ retourBail })).toBeNull();
    expect(lireRetourBailPersonne({ retourBail: BAIL, role: "proprietaire" })).toBeNull();
  });

  it.each([["9", 2], ["0", 2], [undefined, 2], ["5", 5]])("borne l'étape de retour (%s → %s)", (retourEtape, attendue) => {
    expect(lireRetourBailPersonne({ retourBail: BAIL, retourEtape })?.etape).toBe(attendue);
  });

  it("le retour mène à l'étape d'origine et propose la fiche créée", () => {
    const url = new URL(lienRetourBailApresPersonne("org", BAIL, 2, { id: PERSONNE, role: "locataire" }), "http://localhost");
    expect(url.pathname).toBe(`/agence/org/baux/${BAIL}`);
    expect(indexEtapeBail(url.hash)).toBe(1);
    expect(lirePersonneProposee(Object.fromEntries(url.searchParams))).toEqual({ id: PERSONNE, role: "locataire" });
  });

  it("sans fiche créée, le retour ne propose personne", () => {
    expect(lienRetourBailApresPersonne("org", BAIL, 2, null, "/espace")).toBe(`/espace/org/baux/${BAIL}#etape-bail-2`);
    expect(lienRetourBailApresPersonne("org", BAIL, 42, { id: "pas-un-uuid", role: "locataire" })).toBe(`/agence/org/baux/${BAIL}#etape-bail-2`);
  });

  it("ne lit qu'un identifiant de personne bien formé", () => {
    expect(lirePersonneProposee({ personne: "<script>" })).toBeNull();
    expect(lirePersonneProposee({ personne: PERSONNE, role: "proprietaire" })).toBeNull();
    expect(lirePersonneProposee({ personne: PERSONNE })).toEqual({ id: PERSONNE, role: "locataire" });
  });
});

describe("le choix que l'étape Personnes ouvre pour la fiche proposée", () => {
  it("le locataire principal s'il manque, un colocataire dans un bail commun", () => {
    expect(choixPourPersonneProposee("locataire", { principalId: null, colocation: false })).toBe("principal");
    expect(choixPourPersonneProposee("locataire", { principalId: "x", colocation: true })).toBe("colocataire");
  });
  it("ne remplace jamais d'office un locataire déjà choisi", () => {
    expect(choixPourPersonneProposee("locataire", { principalId: "x", colocation: false })).toBeNull();
  });
  it("un garant attend que le locataire soit désigné", () => {
    expect(choixPourPersonneProposee("garant", { principalId: null, colocation: false })).toBeNull();
    expect(choixPourPersonneProposee("garant", { principalId: "x", colocation: false })).toBe("garant");
  });
});

describe("la suite proposée à la fin de la création d'une fiche", () => {
  const lots = [{ id: LOT, nom: "Appartement 2", bien_id: "bien" }];
  const detentions = [{ lot_id: LOT, date_fin: null }];
  const base = { lots, detentions, aujourdhui: "2026-12-01" };
  const retour = { bailId: BAIL, etape: 2, role: "locataire" as const };

  it("revient au bail d'origine quand il est encore en préparation", () => {
    const baux = [{ id: BAIL, etat: "brouillon", lot_id: LOT, locataire_principal: null }];
    expect(suiteCreationPersonne({ ...base, retour, baux })).toEqual({ type: "retour", bailId: BAIL, etape: 2, role: "locataire", lot: "Appartement 2" });
  });

  it("un bail d'origine activé entre-temps n'est plus une destination", () => {
    const baux = [{ id: BAIL, etat: "actif", lot_id: LOT, locataire_principal: "x" }];
    expect(suiteCreationPersonne({ ...base, retour, baux })).toBeNull();
  });

  it("sans contexte, propose l'unique bail en préparation sans locataire", () => {
    const baux = [{ id: BAIL, etat: "brouillon", lot_id: LOT, locataire_principal: null }, { id: "autre", etat: "termine", lot_id: LOT, locataire_principal: "x" }];
    expect(suiteCreationPersonne({ ...base, retour: null, baux })).toEqual({ type: "brouillon", bailId: BAIL, lot: "Appartement 2" });
  });

  it("plusieurs baux en préparation sans locataire : aucune suite devinée", () => {
    const baux = [{ id: BAIL, etat: "brouillon", lot_id: LOT, locataire_principal: null }, { id: "second", etat: "brouillon", lot_id: LOT, locataire_principal: null }];
    expect(suiteCreationPersonne({ ...base, retour: null, baux })).toBeNull();
  });

  it("premier bail : l'unique logement détenu et libre de tout contrat", () => {
    expect(suiteCreationPersonne({ ...base, retour: null, baux: [] })).toEqual({ type: "lot", lotId: LOT, bienId: "bien", lot: "Appartement 2" });
  });

  it("pas de premier bail proposé pour un logement sans propriétaire, occupé, ou parmi plusieurs", () => {
    expect(suiteCreationPersonne({ ...base, retour: null, baux: [], detentions: [{ lot_id: LOT, date_fin: "2026-01-01" }] })).toBeNull();
    expect(suiteCreationPersonne({ ...base, retour: null, baux: [{ id: "b", etat: "actif", lot_id: LOT, locataire_principal: "x" }] })).toBeNull();
    expect(suiteCreationPersonne({ ...base, retour: null, baux: [], lots: [...lots, { id: "autre", nom: "Studio", bien_id: "bien" }] })).toBeNull();
  });

  it("une lecture en échec ne devine rien", () => {
    expect(suiteCreationPersonne({ ...base, retour, baux: null })).toBeNull();
    expect(suiteCreationPersonne({ ...base, retour: null, baux: [], detentions: null })).toBeNull();
    expect(suiteCreationPersonne({ ...base, retour: null, baux: [], lots: null })).toBeNull();
  });
});
