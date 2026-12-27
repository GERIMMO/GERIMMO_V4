import { describe, expect, it } from "vitest";
import { resultatTexte, rapportTexte } from "../e2e/local/rapport-texte";
import { releverTexteBrut } from "../e2e/local/texte-brut";
import { libelleCategorieEcriture, LIBELLES_CATEGORIE_ECRITURE } from "../src/lib/categories-ecriture";
import { dossierLisible, factureLisible, titreAlerteLisible } from "../src/lib/reperes-intervention";

describe("Texte brut réellement présenté à l'écran", () => {
  it.each([
    ["depot_garantie", "mot avec soulignement"], ["TTC_CENTS", "mot avec soulignement"],
    ["2500 cents", "unité en centimes"], ["35 CENTIMES", "unité en centimes"],
    ["Prix unitaire HT : 250", "montant sans €"], ["Total\n1 040,55", "montant sans €"],
    ["Montant reçu : 150", "montant sans €"], ["Montant : 1900.", "montant sans €"], ["Solde\n−90", "montant sans €"],
    ["450 TTC", "montant sans €"], ["Facturé 13,50 EUR", "montant sans €"],
    ["0a0c43e0-49f4-4a2d-b092-d867e2ce34cd", "identifiant"], ["FA-2026-b1c2a678", "identifiant"],
    ["13b6d078", "identifiant"], ["ID-240", "identifiant"], ["INC-2026-1234", "identifiant"], ["Dossier · 7deedb61", "identifiant"],
    ["2026-12-27T09:30:45.000Z", "date technique"],
    ["null", "valeur technique"], ["undefined", "valeur technique"], ["NaN", "valeur technique"],
    ["[object Object]", "valeur technique"], ["Bail · échéance", "minuscule après ·"],
    ["Dossier ·\n  à revoir", "minuscule après ·"],
  ])("%s est signalé", (texte, motif) => {
    expect(releverTexteBrut(texte).map(d => d.motif)).toContain(motif);
  });

  it("liste chaque occurrence, y compris les doublons à la même ligne", () => {
    expect(releverTexteBrut("NaN · NaN\nFrais · payés\n3,50").map(x => x.ligne)).toEqual([1, 1, 2, 3]);
  });

  it.each(["Montant\n1 234,00 €", "Prix unitaire HT (€)\n65,00", "12,50 %", "40,00 m²", "Loyer du 01/12/2026",
    "Récents · Échéance", "3 documents", "Total : 12 mois", "Frais : 250 €", "Lundi 10:30", "Taux : 2,50 %"])(
    "%s ne contient pas de texte technique", texte => expect(releverTexteBrut(texte)).toEqual([]),
  );

  it("traduit les catégories du livre et garde la saisie libre lisible", () => {
    expect(libelleCategorieEcriture("solde_ouverture")).toBe("Solde d’ouverture");
    expect(libelleCategorieEcriture("restitution_depot")).toBe("Restitution du dépôt de garantie");
    expect(libelleCategorieEcriture("teom")).toBe("Taxe d’enlèvement des ordures ménagères");
    expect(libelleCategorieEcriture(" entretien__courant ")).toBe("Entretien courant");
    expect(libelleCategorieEcriture("constructor")).toBe("Constructor");
    expect(libelleCategorieEcriture("")).toBe("Sans catégorie");
    for (const code of Object.keys(LIBELLES_CATEGORIE_ECRITURE)) {
      expect(releverTexteBrut("Écriture · " + libelleCategorieEcriture(code))).toEqual([]);
    }
  });

  it("conserve un repère commun à l'alerte, au dossier et à l'agenda", () => {
    expect(dossierLisible("INC-2026-0042")).toBe("Dossier n° 0042 de 2026");
    expect(titreAlerteLisible("Incident à qualifier — INC-2026-0042")).toBe("Incident à qualifier — Dossier n° 0042 de 2026");
    expect(titreAlerteLisible("Réponse attendue")).toBe("Réponse attendue");
    expect(dossierLisible("INC-0042")).toBe("Dossier n° 0042");
    expect(dossierLisible("L60-df783daa")).toBe("Dossier d’intervention (fin …3daa)");
    expect(dossierLisible("L60-df783daa")).not.toBe(dossierLisible("L60-606e1234"));
  });

  it("distingue la facture enregistrée d'une référence d'essai", () => {
    const titre = factureLisible("FA-2026-abcd1234", "2026-12-27T00:30:00Z");
    expect(titre).toContain("27/12/2026");
    expect(titre).toContain("01:30");
    expect(releverTexteBrut(titre)).toEqual([]);
    expect(factureLisible("FA-2026-001")).toBe("Facture n° 001 de 2026 (série FA)");
    expect(factureLisible("FAC-2026-001")).toBe("Facture n° 001 de 2026 (série FAC)");
    expect(factureLisible("FA-2026-001A")).toBe("Facture n° 001A de 2026 (série FA)");
    expect(factureLisible("FA-2026-abcd9999", "2026-12-27T00:30:00Z")).not.toBe(titre);
    expect(factureLisible("FA-cdef1234-A")).not.toBe(factureLisible("FA-cdef1234-B"));
    expect(factureLisible("0a0c43e0-49f4-4a2d-b092-d867e2ce34cd")).toBe("Facture (fin …34cd)");
    expect(factureLisible("2026/47")).toBe("Facture n° 2026/47");
  });
});

describe("Le report V09 concerne la supervision seule", () => {
  const vues = [{ ecran: "Agenda", capture: "agenda.png", defauts: releverTexteBrut("FA-123 <script>") }];
  it.each(["proprietaire", "locataire", "artisan"])("bloque aussi le même défaut dans l’espace %s", persona => {
    expect(resultatTexte(persona, vues).bloquants).toMatchObject([{ ecran: "Agenda", capture: "agenda.png" }]);
  });
  it("répertorie le défaut de supervision avec sa preuve sans exécuter son texte", () => {
    const resultat = resultatTexte("superadmin", vues);
    expect(resultat.bloquants).toHaveLength(0);
    expect(resultat.cas).toHaveLength(1);
    expect(resultatTexte("superadmin", vues, true).bloquants).toEqual(resultat.cas);
    const rapport = rapportTexte("superadmin", 390, vues);
    expect(rapport).toContain("V09 · Après publication");
    expect(rapport).toContain('href="./agenda.png"');
    expect(rapport).toContain("FA-123 &lt;script&gt;");
    expect(rapport).not.toContain("<script>");
  });
});
