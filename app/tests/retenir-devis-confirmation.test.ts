/**
 * RETENIR UN DEVIS SE CONFIRME — audit des écrans du 05/12/2026, P-42 (point 3 des points à décider ; accord du
 * dirigeant le 05/12 : « Oui, commence pendant que je transmets à Codex »).
 *
 * « Retenir ce devis » engageait 203,50 € en un clic, sans rappeler le montant ni qui paie, et aucun message ne restait
 * à l'écran (la carte du devis disparaît). Refuser, lui, demandait deux temps.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { payeurDuDevis } from "@/app/agence/[orgId]/incidents/formulaires-artisan";

describe("qui paie, dit à celui qui retient le devis", () => {
  it("le propriétaire lit « Vous », l'agence lit « Le propriétaire »", () => {
    expect(payeurDuDevis("proprietaire", true)).toBe("Vous (charge propriétaire)");
    expect(payeurDuDevis("proprietaire", false)).toBe("Le propriétaire (charge propriétaire)");
  });
  it("une charge locataire se dit telle quelle ; sans imputation, rien n'est affirmé", () => {
    expect(payeurDuDevis("locataire", true)).toBe("Charge locataire");
    expect(payeurDuDevis("degradation_fautive", false)).toBe("Dégradation fautive — charge locataire");
    expect(payeurDuDevis(null, true)).toBeNull();
    expect(payeurDuDevis("inconnue", true)).toBeNull();
  });
});

describe("le bouton ouvre une fenêtre, la sélection ne part qu'à « Confirmer »", () => {
  const source = readFileSync("src/app/agence/[orgId]/incidents/formulaires-artisan.tsx", "utf8");
  const bouton = source.slice(source.indexOf("export function BoutonRetenirDevis"), source.indexOf("export function BoutonRefuserDevis"));

  it("« Retenir ce devis » n'envoie rien : il ouvre la fenêtre", () => {
    expect(bouton).toContain('<Button type="button" disabled={enCours} onClick={() => setConfirme(true)}>');
    expect(bouton).not.toContain("<BoutonEnvoi");
  });
  it("la fenêtre redit l'artisan, le montant TTC et qui paie, puis « Annuler » ou « Confirmer »", () => {
    expect(bouton).toContain("titre={`Retenir le devis de ${raisonSociale} ?`}");
    expect(bouton).toContain("{montant} TTC");
    expect(bouton).toContain("<dt>Qui paie</dt>");
    expect(bouton).toContain("Les autres devis de cet incident seront écartés.");
    expect(bouton).toMatch(/onClick=\{\(\) => \{\s*setConfirme\(false\);\s*envoyer\.current\?\.click\(\);/);
  });
  it("le succès s'annonce dans un message qui survit au rafraîchissement", () => {
    expect(bouton).toContain("if (retour.succes) afficherToast(");
  });
  it("le montant et l'imputation arrivent jusqu'au bouton, signature électronique comprise", () => {
    const volet = readFileSync("src/app/agence/[orgId]/incidents/volet-artisan.tsx", "utf8");
    expect(volet).toContain("<BoutonRetenirDevis orgId={orgId} devisId={d.id} raisonSociale={nom(d.artisan_id)} montantTtcCents={d.montant_ttc_cents} imputation={imputation} estProprietaire={estProprietaire}/>");
    expect(volet).toContain("imputation={imputation}\n          signatureOuverte={signatureOuverte}\n        />");
    // Mission Thira, phase 2 : la signature électronique du devis n'est offerte que si le superviseur a ouvert le service.
    expect(volet).toContain('const signatureOuverte = await servicePayantOuvert(supabase, "signature_electronique");');
    expect(volet).toContain('{estProprietaire && signatureOuverte && (process.env.ZOHO_SIGN_DEVIS_ACTIF === "true" || signatureEnEssai(orgId)) ? <SignatureDevisClient');
    const signature = readFileSync("src/components/signature-devis-client.tsx", "utf8");
    expect(signature).toContain("montantTtcCents={montantTtcCents} imputation={imputation} estProprietaire={estProprietaire}");
  });
});
