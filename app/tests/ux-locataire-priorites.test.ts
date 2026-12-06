import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { identiteContactLocataire } from "@/lib/identite-contact-locataire";
import { CONSERVATION_DOCUMENTS_LOCATAIRE } from "@/lib/locataire-textes";

const banc = vi.hoisted(() => ({ actif: true, donnees: {} as Record<string, unknown>, erreurs: {} as Record<string, unknown> }));
vi.mock("next/navigation", () => ({ usePathname: () => "/locataire/org/documents", useSearchParams: () => new URLSearchParams(), useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/components/suivi-echeanciers-charges", () => ({ SuiviEcheanciersCharges: () => null }));
vi.mock("@/components/assistant-prive", () => ({ AssistantPrive: () => createElement("div", null, "Assistant facultatif") }));
vi.mock("@/app/locataire/[orgId]/formulaire-attestation", () => ({ FormulaireAttestation: () => createElement("div", null, "Formulaire assurance conservé") }));
vi.mock("@/app/locataire/[orgId]/documents/depot-piece", () => ({ DepotPiece: () => createElement("div", null, "Dépôt demandé conservé"), DemandesPieces: ({ demandes }: { demandes: unknown[] }) => (demandes.length ? createElement("div", null, "Dépôt demandé conservé") : null) }));
vi.mock("@/lib/quittance-conforme", () => ({ disponibilitesQuittances: async () => ({}) }));
vi.mock("@/components/reprise-locale", async (original) => ({
  ...await original<typeof import("@/components/reprise-locale")>(),
  RepriseLocale: ({ children }: { children: (copie: null) => ReactNode }) => children(null),
}));
vi.mock("@/lib/espace", () => ({ verifierAccesEspaceLocataire: async () => ({
  personne: { id: "loc", prenom: "Sam" }, user: { id: "compte" }, adhesionActive: banc.actif,
  supabase: {
    from: () => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null, error: null }) }; return q; },
    rpc: (nom: string) => { const resultat = { data: banc.donnees[nom] ?? [], error: banc.erreurs[nom] ?? null };
      const q = { order: () => q, range: () => Promise.resolve(resultat), then: (resolve: (r: typeof resultat) => unknown) => Promise.resolve(resultat).then(resolve) }; return q; },
  },
}) }));

import Accueil from "@/app/locataire/[orgId]/page";
import Documents from "@/app/locataire/[orgId]/documents/page";
import Contact from "@/app/locataire/[orgId]/contact/page";
import Incident from "@/app/locataire/[orgId]/incident/page";
import Logement from "@/app/locataire/[orgId]/logement/page";
const params = { params: Promise.resolve({ orgId: "org" }) } as never;
const bail = { bail_id: "bail", etat: "actif", type: "nu", date_debut: "2026-01-01", loyer_hc: 650, charges: 50, document_signe: null };
beforeEach(() => { banc.actif = true; banc.donnees = {}; banc.erreurs = {}; });

describe("identité : jamais le nom interne du patrimoine", () => {
  it("utilise les noms des bailleurs particuliers autorisés", () => {
    expect(identiteContactLocataire({ type: "proprietaire_direct", nom: "Parc privé", bailleurs: [{ prenom: "Élise", nom: "Morel" }] })).toEqual({ nom: "Élise Morel", titre: "Mon bailleur", agence: false });
  });
  it("conserve la dénomination SCI et les éventuels cobailleurs", () => {
    expect(identiteContactLocataire({ type: "proprietaire_direct", nom: "Parc privé", bailleurs: [{ nom: "SCI des Amandiers", prenom: null }, { nom: "Martin", prenom: "Alix" }] }).nom).toBe("SCI des Amandiers, Alix Martin");
  });
  it("n’invente aucun bailleur à partir du nom du parc si la preuve manque", () => {
    for (const donnees of [null, [], { type: "proprietaire_direct", nom: "Parc privé", bailleurs: [] }, { type: "inconnu", nom: "Parc privé" }]) expect(identiteContactLocataire(donnees).nom).toBeNull();
  });
  it("réserve gestionnaire à l’agence identifiée", () => {
    expect(identiteContactLocataire({ type: "agence", nom: "Agence des Lilas" })).toEqual({ nom: "Agence des Lilas", titre: "Mon gestionnaire", agence: true });
  });
});

describe("prochaine étape du locataire", () => {
  it("sans bail : dit qui doit rattacher le dossier, sans Tout est en ordre", async () => {
    const html = renderToStaticMarkup(await Accueil(params));
    expect(html).toContain("Votre bail n’est pas encore actif");
    expect(html).toContain("Aucun bail actif n’est encore visible");
    expect(html).toContain("Responsable de la prochaine étape : votre bailleur");
    expect(html).not.toContain("Tout est en ordre");
  });
  it("avant activation, le locataire comprend que le bailleur doit vérifier puis activer le dossier", async () => {
    banc.donnees.mon_bail_locataire = [{ ...bail, etat: "brouillon" }];
    const html = renderToStaticMarkup(await Accueil(params));
    expect(html).toContain("Aucun bail actif n’est encore visible");
    expect(html).toContain("Votre bailleur doit vérifier votre dossier et activer le bail");
  });
  it("avant activation, le message ne présume pas qu’un contrat signé est consultable", async () => {
    banc.donnees.mon_bail_locataire = [{ ...bail, etat: "brouillon", document_signe: "document" }];
    const html = renderToStaticMarkup(await Accueil(params));
    expect(html).toContain("Votre bailleur doit vérifier votre dossier et activer le bail");
    expect(html).not.toContain("Un contrat signé est enregistré");
  });
  it("place une seule priorité datée avant le logement", async () => {
    banc.donnees.mon_bail_locataire = [{ ...bail, adresse: "12 rue fictive" }];
    banc.donnees.mon_echeancier_locataire = [{ periode: "2026-11-01", montant_du: 700, montant_couvert: 0, statut: "attendu", quittance_id: null }];
    const html = renderToStaticMarkup(await Accueil(params));
    expect(html).toContain("À faire en priorité");
    expect(html.indexOf("À faire en priorité")).toBeLessThan(html.indexOf("12 rue fictive"));
  });
  it("après le départ, ouvre les documents et retire les rappels d’occupant", async () => {
    banc.actif = false;
    banc.donnees.mon_bail_locataire = [{ ...bail, etat: "termine" }];
    banc.donnees.mes_pieces_demandees = [{ id: "demande" }];
    const html = renderToStaticMarkup(await Accueil(params));
    expect(html).toContain("Votre bail est terminé");
    expect(html).toContain("Mes documents");
    expect(html).not.toContain("Une pièce vous est demandée");
    expect(html).not.toContain("Écrire à mon bailleur");
  });
  it("le départ individuel affiche l’historique même si l’adhésion de colocation est encore active", async () => {
    banc.donnees.mon_depart_individuel_locataire = true;
    banc.donnees.mon_echeancier_locataire = [{ periode: "2026-10-01", montant_du: 900, montant_couvert: 60, statut: "partiel", quittance_id: null }];
    banc.donnees.mon_reste_du_historique_locataire = 640;
    banc.donnees.mes_edl_locataire = [{ id: "sortie", type: "sortie", etat: "signe", signe_le: null }];
    banc.donnees.mes_pdf_edl_locataire = [{ edl_id: "sortie", document_id: "pdf-signe" }];
    const accueil = renderToStaticMarkup(await Accueil(params));
    expect(accueil).toContain("Vous avez quitté ce logement");
    expect(accueil).not.toContain("Votre bail n’est pas encore actif");
    expect(accueil).toContain("Loyers et charges restant dus (montant indicatif)");
    expect(accueil).toMatch(/640,00\s*€/);
    expect(accueil).not.toMatch(/840,00\s*€/);
    expect(accueil).toContain('href="/locataire/org/loyers"');

    const logement = renderToStaticMarkup(await Logement(params));
    expect(logement).toContain("Vous avez quitté ce logement");
    expect(logement).not.toContain("Aucun bail actif");
    expect(logement).toContain("PDF signé");
  });
  it("un bail actif ne reçoit pas l’avertissement de préparation", async () => {
    banc.donnees.mon_bail_locataire = [bail];
    expect(renderToStaticMarkup(await Accueil(params))).not.toContain("Votre bail n’est pas encore actif");
  });
  it("ne transforme ni une erreur de lecture ni une sortie en préparation", async () => {
    banc.erreurs.mon_bail_locataire = { message: "indisponible" };
    expect(renderToStaticMarkup(await Accueil(params))).not.toContain("Aucun bail actif n’est encore visible");
    banc.erreurs = {}; banc.donnees.mon_bail_locataire = [{ ...bail, etat: "termine" }];
    expect(renderToStaticMarkup(await Accueil(params))).not.toContain("Votre bail n’est pas encore actif");
    banc.actif = false;
    expect(renderToStaticMarkup(await Accueil(params))).not.toContain("Votre bail n’est pas encore actif");
  });
});

describe("documents et contact prioritaires", () => {
  it("ouvre les fichiers même si l’assurance et une pièce restent attendues", async () => {
    banc.donnees.mes_pieces_demandees = [{ id: "demande" }];
    banc.donnees.mes_pieces_locataire = [{ document_id: "bail", type: "bail", titre: "Bail signé", mime_type: "application/pdf", depose_le: "2026-11-01" }];
    const html = renderToStaticMarkup(await Documents(params));
    expect(html).toMatch(/role="tab"[^>]*aria-controls="documents-disponibles"[^>]*aria-selected="true"/);
    expect(html).toMatch(/role="tab"[^>]*aria-controls="documents-a-transmettre"[^>]*aria-selected="false"/);
    expect(html).toContain('href="#documents-a-transmettre"');
    expect(html).toContain("Bail signé");
    expect(html).toContain(CONSERVATION_DOCUMENTS_LOCATAIRE);
    expect(html).toContain("Dépôt demandé conservé");
    expect(html).toContain("Formulaire assurance conservé");
  });
  it("laisse les fichiers accessibles sans proposer de dépôt après le départ", async () => {
    banc.actif = false;
    banc.donnees.mes_pieces_demandees = [{ id: "demande" }];
    banc.donnees.mes_pieces_locataire = [{ document_id: "bail", type: "bail", titre: "Bail signé", mime_type: "application/pdf", depose_le: "2026-11-01" }];
    const html = renderToStaticMarkup(await Documents(params));
    expect(html).toContain("Bail signé");
    expect(html).toContain(CONSERVATION_DOCUMENTS_LOCATAIRE);
    expect(html).not.toContain("À transmettre");
    expect(html).not.toContain("Dépôt demandé conservé");
  });
  it("le contact humain est avant l’assistant et ne nomme jamais le parc", async () => {
    banc.donnees.attestation_emetteur_locataire = { type: "proprietaire_direct", nom: "Parc privé", bailleurs: [{ nom: "SCI des Amandiers" }] };
    banc.donnees.mon_gestionnaire_locataire = [{ agence: "Parc privé", telephone: null, email_contact: null, agent_email: null }];
    const html = renderToStaticMarkup(await Contact(params));
    expect(html).toContain("Écrire à votre bailleur (SCI des Amandiers)");
    expect(html).not.toContain("Parc privé");
    expect(html.indexOf("Votre bailleur")).toBeLessThan(html.indexOf("Votre message"));
    expect(html.indexOf("Envoyer le message")).toBeLessThan(html.indexOf("Idées de message"));
    expect(html.indexOf("Votre message")).toBeLessThan(html.indexOf("Assistant facultatif"));
  });
  it("explique quand utiliser le signalement et où suivre une demande", async () => {
    banc.donnees.attestation_emetteur_locataire = { type: "proprietaire_direct", bailleurs: [{ nom: "Morel" }] };
    const html = renderToStaticMarkup(await Contact(params));
    expect(html).toMatch(/Pour un problème dans le logement, utilisez <a [^>]*href="\/locataire\/org\/incident"[^>]*>Signaler un problème<\/a>/);
    expect(html).toContain("si votre bail est actif ou en préavis");
    expect(html).toContain("Vous pourrez suivre votre demande dans « Mes demandes ».");
    banc.donnees.mon_depart_individuel_locataire = true;
    expect(renderToStaticMarkup(await Contact(params))).not.toContain('href="/locataire/org/incident"');
  });
  it("place l’aide à la prise en charge à côté de la catégorie du signalement", async () => {
    banc.donnees.mon_bail_locataire = [bail];
    const html = renderToStaticMarkup(await Incident(params));
    expect(html).toMatch(/href="\/locataire\/org\/demandes"[^>]*>Suivre mes demandes/);
    expect(html).toMatch(/<form\b[\s\S]*?<select\b[^>]*id="categorie"[^>]*>[\s\S]*?<\/select><button [^>]*aria-label="Qui prend la réparation en charge \?"/);
    banc.donnees.mon_bail_locataire = [{ ...bail, etat: "brouillon" }];
    expect(renderToStaticMarkup(await Incident(params))).not.toContain('aria-label="Qui prend la réparation en charge ?"');
  });
});
