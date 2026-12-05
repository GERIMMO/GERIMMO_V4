import { Children, createElement, Fragment, isValidElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { VoletArtisan } from "@/app/agence/[orgId]/incidents/volet-artisan";
import { CadreIncident, NavigationIncident, PrioriteIncident, RubriqueIncident, type ActionIncident } from "@/components/navigation-incident";
import { createClient } from "@/lib/supabase/server";
import { fauxClient, type Ligne } from "./faux-postgrest";

vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const suivi = {
  titre: "Suivre les demandes de devis",
  cible: "devis-incident",
  responsable: "Artisan sollicité",
  priorite: 20,
  etat: "Devis attendu",
};

function rendre(action: ActionIncident) {
  const rubrique = { rubrique: "devis", children: createElement("div", { id: "devis-incident" }) } as const;
  const children = createElement(Fragment, null, createElement(NavigationIncident), createElement(RubriqueIncident, rubrique));
  const cadre = { actif: true, action, etat: "qualifie", children };
  return renderToStaticMarkup(createElement(CadreIncident, cadre));
}

function repereDans(noeud: ReactNode, id: string): ActionIncident | undefined {
  for (const element of Children.toArray(noeud)) {
    if (!isValidElement<{ id?: string; action?: ActionIncident; children?: ReactNode }>(element)) continue;
    if (element.type === PrioriteIncident && element.props.id === id) return element.props.action;
    const enfant = repereDans(element.props.children, id);
    if (enfant) return enfant;
  }
}

const devisFictif = (id: string, montant: number, validite: string) => ({
  id, organization_id: "org", incident_id: "incident",
  sollicitation_id: `sollicitation-${id}`, artisan_id: `artisan-${id}`,
  montant_ttc_cents: montant, statut: "depose", valide_jusqu_au: validite,
  description: "Réparation fictive", lignes: [], document_id: null, depose_le: "2098-12-01",
  decision: null, decision_motif: null, decide_le: null, version: 1, devis_precedent_id: null,
  note_revision: null, garantie_annoncee: null,
});

async function lireVolet(devis: ReturnType<typeof devisFictif>[]) {
  function donnees(colonnes: string, lignes: Ligne[] = []) {
    return { colonnes: colonnes.split(" "), lignes };
  }
  const consultation = {
    id: "consultation", organization_id: "org", incident_id: "incident",
    metier: "plomberie", nature_travaux: "entretien_courant", decennale_requise: false,
    devis_unique_assume: false, validite_jours: 30, statut: "ouverte", created_at: "2098-12-01",
  };
  const client = fauxClient({
    incident_consultations: donnees(Object.keys(consultation).join(" "), [consultation]),
    incident_sollicitations: donnees("id organization_id incident_id consultation_id artisan_id statut envoyee_le repondue_le refus_motif revision_avant",
      devis.map(d => ({
        id: d.sollicitation_id, organization_id: "org", incident_id: "incident", consultation_id: consultation.id,
        artisan_id: d.artisan_id, statut: "devis_depose", envoyee_le: "2098-12-01", repondue_le: null, refus_motif: null, revision_avant: null,
      }))),
    incident_devis: donnees(Object.keys(devisFictif("exemple", 100, "2099-01-01")).join(" "), devis),
    incident_interventions: donnees("id organization_id incident_id artisan_id devis_id nature_travaux statut confiee_le acceptee_le refusee_le refus_motif debut_prevu fin_prevue demarree_le terminee_le annulation_motif"),
    artisans: donnees("id raison_sociale telephone"),
    lots: donnees("id bien_id", [{ id: "lot", bien_id: "bien" }]),
    alerts: donnees("id organization_id type statut details->>incident_id"),
  }, {
    reseau_etats_bien: () => ({ data: [] }),
    artisans_disponibles_bien: () => ({ data: [] }),
    carnet_artisans_bien: () => ({ data: [] }),
  });
  vi.mocked(createClient).mockResolvedValue(client as unknown as Awaited<ReturnType<typeof createClient>>);
  return VoletArtisan({
    orgId: "org", incidentId: "incident", etat: "qualifie", categorie: "plomberie_canalisation",
    imputation: "proprietaire", lotId: "lot", estProprietaire: true,
  });
}

describe("repère de suivi du propriétaire", () => {
  it("annonce l’attente dans un texte et garde l’accès au dossier", () => {
    const action = { ...suivi, attenteReponseArtisan: true, echeance: "Réponse attendue avant le 12/12/2026" };
    const html = rendre(action);

    expect(html).toMatch(/<p\b[^>]*>En attente de la réponse de l’artisan<\/p>/);
    expect(html).toMatch(/<a href="#devis-incident"[^>]*>Suivre les demandes de devis/);
    expect(html).not.toMatch(/<a href="#devis-incident"[^>]*\bbg-primary\b/);
    expect(html).toContain("Responsable : Artisan sollicité");
    expect(html).toContain("Réponse attendue avant le 12/12/2026");
    expect(html).toMatch(/href="#incident-suivi"[^>]*>Suivi<\/a>/);
  });

  it("conserve un lien principal lorsque le propriétaire doit examiner un devis", () => {
    const action = {
      ...suivi, responsable: "Vous", priorite: 85, titre: "Examiner le devis", etat: "Devis reçu · 100,00 € TTC",
      echeance: "Valable jusqu’au 12/12/2026",
    };
    const html = rendre(action);

    expect(html).not.toContain("En attente de la réponse de l’artisan");
    expect(html).toMatch(/<a href="#devis-incident"[^>]*\bbg-primary\b[^>]*>Examiner le devis/);
    expect(html).toContain("Devis reçu · 100,00 € TTC");
    expect(html).toContain("Responsable : Vous");
    expect(html).toContain("Valable jusqu’au 12/12/2026");
  });

  it("affiche le montant du seul devis recevable", async () => {
    const volet = await lireVolet([
      devisFictif("actuel", 14500, "2099-12-17"),
      devisFictif("expiré", 6700, "2000-09-10"),
    ]);

    expect(repereDans(volet, "devis")).toMatchObject({
      titre: "Examiner le devis", cible: "devis-recus",
      etat: expect.stringMatching(/^Devis reçu · 145,00\s€ TTC$/),
      echeance: "Valable jusqu’au 17/12/2099",
    });
  });

  it("montre le nombre de devis et l’échéance la plus proche quand deux devis sont valables", async () => {
    const volet = await lireVolet([
      devisFictif("moins-cher", 14500, "2099-12-17"),
      devisFictif("plus-proche", 17800, "2099-12-12"),
    ]);

    expect(repereDans(volet, "devis")).toMatchObject({
      titre: "Examiner les devis", cible: "devis-recus",
      etat: "2 devis reçus", echeance: "Première échéance : 12/12/2099",
    });
  });
});
