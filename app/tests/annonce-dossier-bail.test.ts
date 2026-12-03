// Audit « concurrent hostile » du 01/12/2026 : la première étape du bail annonce ce que le PDF et l'activation
// demanderont, en reprenant les contrôles existants (complétude du contrat, pièces, mise en location) sans les réécrire.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { annoncerDossierBail, logementPretPourBail, rubriquesDeMention, type ActivationAnnonceBail } from "@/lib/annonce-dossier-bail";
import { MANQUE_ADRESSE_PROFIL, MANQUE_EMAIL_PROFIL } from "@/lib/documents/completude-brouillon-bail";
import type { RecapitulatifPiecesBail } from "@/lib/recapitulatif-pieces-bail";
import { CompletudeBail } from "@/lib/suivi-enregistrement";
import { AnnonceDossierBail } from "@/app/agence/[orgId]/baux/[bailId]/annonce-dossier-bail";

const activationVide: ActivationAnnonceBail = { mentions: [], logement: { pret: true, dejaEnCours: false, blocages: [] }, logementHref: "/agence/org/parc/b/lots/l#statut-lot" };
const ligne = (groupes: ReturnType<typeof annoncerDossierBail>, id: string) => groupes.flatMap(g => g.lignes).find(l => l.id === id);
const annoncer = (manquants: string[], options: Partial<Parameters<typeof annoncerDossierBail>[0]> = {}) =>
  annoncerDossierBail({ controle: { manquants }, activation: activationVide, locataireDesigne: true, meuble: false, profilHref: "/espace/org/profil", ...options });

describe("les mentions manquantes, rangées comme l'assistant", () => {
  it.each([
    ["nom et prénom(s), ou dénomination", ["proprietaires"]],
    ["domicile ou siège social", ["proprietaires"]],
    ["commune de naissance", ["locataire"]],
    ["jj/mm/aaaa", ["locataire"]],
    ["Date d’entrée du bail", ["contrat"]],
    ["montant convenu, dans la limite légale applicable", ["loyer"]],
    ["jour du mois", ["loyer"]],
    ["en m²", ["logement"]],
    ["identifiant fiscal du logement", ["logement"]],
    ["classe DPE du logement", ["energie"]],
    ["dépenses annuelles minimales du DPE", ["energie"]],
    ["existence de la servitude de résidence principale à vérifier", ["clauses"]],
    ["inventaire du mobilier — au moins les 11 éléments du décret", ["inventaire"]],
    [MANQUE_ADRESSE_PROFIL, ["profil"]],
    [MANQUE_EMAIL_PROFIL, ["profil"]],
  ])("%s → %j", (mention, attendu) => expect(rubriquesDeMention(mention, true)).toEqual(attendu));

  it("« adresse électronique » sans locataire désigné ne vise que le propriétaire, seul bloc imprimé", () => {
    expect(rubriquesDeMention("adresse électronique", false)).toEqual(["proprietaires"]);
    expect(rubriquesDeMention("adresse électronique", true).sort()).toEqual(["locataire", "proprietaires"]);
  });
});

describe("l'annonce du PDF du bail", () => {
  it("un premier bail : propriétaire et logement déjà connus, locataire à choisir, loyer et date à compléter", () => {
    const groupes = annoncer(["nom et prénom(s)", "Date d’entrée du bail", "montant convenu, dans la limite légale applicable", "jour du mois", "dépenses annuelles minimales du DPE"], { locataireDesigne: false });
    expect(groupes.map(g => g.id)).toEqual(["pdf", "activation"]);
    expect(ligne(groupes, "pdf-proprietaires")).toMatchObject({ statut: "connu", etat: "Déjà renseigné" });
    expect(ligne(groupes, "pdf-logement")).toMatchObject({ statut: "connu" });
    expect(ligne(groupes, "pdf-profil")).toMatchObject({ statut: "connu" });
    expect(ligne(groupes, "pdf-locataire")).toMatchObject({ statut: "a_fournir", etat: "À choisir ou à créer · étape Personnes", href: "#titre-locataires-bail" });
    expect(ligne(groupes, "pdf-contrat")).toMatchObject({ statut: "a_fournir", etat: "1 information à compléter", href: "#etape-bail-1" });
    expect(ligne(groupes, "pdf-loyer")).toMatchObject({ statut: "a_fournir", etat: "2 informations à compléter", href: "#etape-bail-4" });
    expect(ligne(groupes, "pdf-energie")).toMatchObject({ statut: "a_fournir", href: "#etape-bail-5" });
    // Un élément connu ne renvoie nulle part : rien à y refaire.
    expect(ligne(groupes, "pdf-proprietaires")?.href).toBeUndefined();
  });

  it("le profil incomplet renvoie au profil de l'espace", () => {
    expect(ligne(annoncer([MANQUE_ADRESSE_PROFIL]), "pdf-profil")).toMatchObject({ statut: "a_fournir", href: "/espace/org/profil" });
  });

  it("l'inventaire n'est annoncé que pour un logement meublé", () => {
    expect(ligne(annoncer([]), "pdf-inventaire")).toBeUndefined();
    expect(ligne(annoncer([], { meuble: true }), "pdf-inventaire")).toMatchObject({ statut: "connu" });
    expect(ligne(annoncer(["inventaire du mobilier — au moins les 11 éléments du décret"], { meuble: true }), "pdf-inventaire")).toMatchObject({ statut: "a_fournir" });
  });

  it("un contrôle indisponible ne marque rien comme connu", () => {
    const groupes = annoncerDossierBail({ controle: { manquants: [], erreur: "La vérification est indisponible. Réessayez." }, activation: activationVide, locataireDesigne: true, meuble: false, profilHref: "/p" });
    expect(groupes[0].lignes.every(l => l.statut === "a_verifier")).toBe(true);
    expect(annoncerDossierBail({ controle: null, activation: activationVide, locataireDesigne: true, meuble: false, profilHref: "/p" })[0].lignes.every(l => l.statut === "a_verifier")).toBe(true);
  });
});

describe("l'annonce des pièces à joindre", () => {
  const pieces: RecapitulatifPiecesBail = { pieces: [
    { id: "notice", titre: "Résumé de la notice d’information", detail: "", statut: "a_completer", moment: "signature", href: "/b#annexes-attendues" },
    { id: "notice-deposee", titre: "Notice d’information officielle", detail: "", statut: "a_completer", moment: "signature", href: "/b#notice-deposee" },
    { id: "reglement", titre: "Règlement de copropriété", detail: "", statut: "non_concerne", moment: "signature", href: "/b#reglement-copro" },
    { id: "diagnostic-dpe", titre: "Diagnostic de performance énergétique", detail: "", statut: "pret", moment: "signature", href: "/b#completer-dpe" },
    { id: "diagnostic-erp", titre: "État des risques", detail: "", statut: "a_completer", moment: "signature", href: "/b#completer-dpe" },
    { id: "inventaire", titre: "Inventaire du mobilier", detail: "", statut: "a_completer", moment: "signature", href: "/b#inventaire" },
    { id: "assurance_locataire", titre: "Assurance du locataire", detail: "", statut: "a_completer", moment: "entree", href: "/b#assurances-bail" },
    { id: "edl-entree", titre: "État des lieux d’entrée", detail: "", statut: "a_completer", moment: "entree", href: "/b" },
  ] };

  it("regroupe les diagnostics et la notice, écarte ce qui n'est pas concerné ou vient à l'entrée", () => {
    const groupe = annoncer([], { pieces }).find(g => g.id === "pieces")!;
    expect(groupe.lignes.map(l => l.id)).toEqual(["piece-diagnostics", "piece-notice"]);
    expect(groupe.lignes[0]).toMatchObject({ statut: "a_fournir", etat: "À ajouter : État des risques", href: "/b#completer-dpe" });
    expect(groupe.lignes[1]).toMatchObject({ statut: "a_fournir", href: "/b#annexes-attendues" });
  });

  it("des pièces toutes disponibles sont marquées connues", () => {
    const pretes: RecapitulatifPiecesBail = { pieces: pieces.pieces.map(p => ({ ...p, statut: p.statut === "non_concerne" ? p.statut : "pret" })) };
    const groupe = annoncer([], { pieces: pretes }).find(g => g.id === "pieces")!;
    expect(groupe.lignes.every(l => l.statut === "connu")).toBe(true);
    expect(groupe.lignes[0].etat).toBe("Disponibles");
  });

  it("une lecture des pièces impossible reste « à vérifier »", () => {
    const groupe = annoncer([], { pieces: { pieces: [], erreur: "Les pièces de ce bail ne peuvent pas être vérifiées pour le moment." } }).find(g => g.id === "pieces")!;
    expect(groupe.lignes).toEqual([expect.objectContaining({ statut: "a_verifier", etat: "À vérifier" })]);
  });
});

describe("l'annonce de l'activation, selon controler_mise_en_location", () => {
  it("mentions obligatoires manquantes : les libellés de la base, mot pour mot", () => {
    const groupes = annoncer([], { activation: { ...activationVide, mentions: ["Locataire principal non désigné", "Loyer hors charges non fixé"] } });
    expect(ligne(groupes, "activation-mentions")).toMatchObject({ statut: "a_fournir", etat: "Locataire principal non désigné · Loyer hors charges non fixé" });
  });

  it("un logement bloqué dit pourquoi et mène où se corrige le premier blocage", () => {
    const blocages = ["DPE absent ou expiré (obligatoire en habitation)", "ERP absent ou expiré (état des risques, validité 6 mois)"];
    const groupes = annoncer([], { activation: { ...activationVide, logement: { pret: false, dejaEnCours: false, blocages } } });
    expect(ligne(groupes, "activation-logement")).toMatchObject({ statut: "a_fournir", etat: blocages.join(" · "), href: "#completer-dpe" });
    const enPreparation = annoncer([], { activation: { ...activationVide, logement: { pret: false, dejaEnCours: false, blocages: [] } } });
    expect(ligne(enPreparation, "activation-logement")).toMatchObject({ etat: "À mettre en location depuis la fiche du logement", href: activationVide.logementHref });
  });

  it("bail déjà commencé : les diagnostics ne bloquent pas, et c'est annoncé", () => {
    const groupes = annoncer([], { activation: { ...activationVide, logement: { pret: true, dejaEnCours: true, blocages: [] } } });
    expect(ligne(groupes, "activation-logement")).toMatchObject({ statut: "connu", etat: "Rien ne bloque" });
    expect(ligne(groupes, "activation-logement")?.detail).toContain("ne bloquent pas");
  });

  it("le contrat signé reste toujours à déposer en fin de parcours", () => {
    expect(ligne(annoncer([]), "activation-signe")).toMatchObject({ statut: "a_fournir", href: "#etape-bail-7" });
  });

  it("logement illisible : à vérifier, jamais prêt", () => {
    expect(ligne(annoncer([], { activation: { ...activationVide, logement: null } }), "activation-logement")).toMatchObject({ statut: "a_verifier" });
  });
});

describe("le logement peut-il être loué par ce bail ?", () => {
  it.each([
    [{ etatLot: "disponible", chambre: false, dejaEnCours: false, blocages: [] }, true],
    [{ etatLot: "disponible", chambre: false, dejaEnCours: false, blocages: ["Surface manquante"] }, false],
    [{ etatLot: "brouillon", chambre: false, dejaEnCours: false, blocages: [] }, false],
    [{ etatLot: "brouillon", chambre: false, dejaEnCours: true, blocages: [] }, true],
    [{ etatLot: "loue", chambre: true, dejaEnCours: false, blocages: [] }, true],
    [{ etatLot: "loue", chambre: false, dejaEnCours: false, blocages: [] }, false],
    [{ etatLot: "archive", chambre: false, dejaEnCours: true, blocages: [] }, false],
  ])("%j → %s", (cas, attendu) => expect(logementPretPourBail(cas)).toBe(attendu));
});

describe("le rendu de l'annonce", () => {
  it("se met à jour avec le contrôle de l'assistant et dit ce qui est déjà connu", () => {
    const html = renderToStaticMarkup(createElement(CompletudeBail.Provider, { value: { manquants: ["nom et prénom(s)"] } },
      createElement(AnnonceDossierBail, { orgId: "org", bailId: "bail", activation: activationVide, locataireDesigne: false, meuble: false })));
    expect(html).toContain("Ce que ce bail va vous demander");
    expect(html).toContain("Pour produire le PDF du bail");
    expect(html).toContain("Pour activer le bail");
    expect(html).toMatch(/\d+ éléments? déjà connus? sur \d+/);
    expect(html).toContain("À choisir ou à créer · étape Personnes");
    expect(html).toContain('href="#titre-locataires-bail"');
    // L'état se lit aussi sans la couleur ni l'icône.
    expect(html).toContain('<span class="sr-only">Déjà connu : </span>');
  });

  it("ouvre le profil avec le retour vers l’étape de l’annonce", () => {
    const bailId = "6f1c1f3e-2a4b-4c5d-8e9f-0a1b2c3d4e5f";
    const html = renderToStaticMarkup(createElement(CompletudeBail.Provider, { value: { manquants: ["adresse de l’organisation (profil)"] } },
      createElement(AnnonceDossierBail, { orgId: "org", bailId, activation: activationVide, locataireDesigne: false, meuble: false })));
    expect(html).toContain(`href="/agence/org/profil?retourBail=${bailId}&amp;retourEtape=1"`);
  });

  it("n'est montrée qu'à la première étape de l'assistant, et la page la nourrit des contrôles existants", () => {
    const assistant = readFileSync("src/app/agence/[orgId]/baux/[bailId]/assistant-bail.tsx", "utf8");
    expect(assistant).toContain("{etape === 0 && annonce}");
    const page = readFileSync("src/app/agence/[orgId]/baux/[bailId]/page.tsx", "utf8");
    expect(page).toContain('supabase.rpc("bail_blocages_mise_en_location", { p_bail: bailId })');
    expect(page).toContain("piecesLues={annonceBail?.pieces}");
  });
});
