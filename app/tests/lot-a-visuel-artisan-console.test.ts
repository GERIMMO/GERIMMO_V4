/**
 * Lot A du visuel (15/12/2026) — espace artisan et console : une couleur par statut, une ligne lisible par date à garder
 * libre, pas de fin d'essai pendant le lancement gratuit, une mention dans la colonne « Montant et échéance », un seul
 * nom par rubrique de la console. Fonctions pures et rendus statiques, aucun accès réel.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CarteSollicitation } from "@/app/artisan/carte-sollicitation";
import { STATUTS_SOLLICITATION, tonStatutSollicitation } from "@/app/artisan/libelles";
import { ligneDateAGarder } from "@/app/artisan/agenda/dates-a-garder";
import type { CreneauMission, LigneSollicitation } from "@/app/artisan/acces";
import { detailOrganisation } from "@/lib/clients-supervision";
import { presentationAbonnement } from "@/app/admin/presentation-abonnement";
import { FinanceDashboard } from "@/app/admin/finances";
import type { FinancialAccount } from "@/lib/finances-supervision";
import { MENTION_LANCEMENT } from "@/lib/lancement";
import { rubriqueParCle, RUBRIQUES } from "@/lib/rubriques-supervision";

describe("« À chiffrer » : une seule couleur, celle de l'attente", () => {
  it("chaque statut de demande a sa couleur dans une seule table ; le rouge reste à la révision demandée", () => {
    expect(tonStatutSollicitation("envoyee")).toBe("attente");
    expect(tonStatutSollicitation("revision_demandee")).toBe("alerte");
    expect(tonStatutSollicitation("retenue")).toBe("ok");
    expect(tonStatutSollicitation("devis_depose")).toBe("encre");
    expect(tonStatutSollicitation("inconnu")).toBe("neutre");
    expect(tonStatutSollicitation(null)).toBe("neutre");
    for (const statut of Object.keys(STATUTS_SOLLICITATION)) expect(tonStatutSollicitation(statut), statut).toMatch(/^(neutre|encre|attente|alerte|ok)$/);
  });

  it("la carte de la liste est ambre, et « Urgent » garde le rouge", () => {
    const ligne = {
      sollicitation_id: "s1", organization_id: "o1", agence_nom: "Agence FICTIVE", incident_numero: "INC-1", categorie: "plomberie",
      description: "Fuite", urgence: "urgente", metier: "plomberie", nature_travaux: "reparation", decennale_requise: false,
      code_postal: "75012", ville: "Paris", envoyee_le: "2026-12-15T08:00:00.000Z", statut: "envoyee", valide_jusqu_au: null,
      montant_ttc_cents: null, decision_motif: null, version: null, revision_motif: null, revision_avant: null,
    } as LigneSollicitation;
    const html = renderToStaticMarkup(createElement(CarteSollicitation, { ligne }));
    expect(html).toMatch(/bg-\[var\(--warning-soft\)\][^"]*">À chiffrer</);
    expect(html).toMatch(/bg-\[var\(--destructive-soft\)\][^"]*">Urgent</);
  });
});

describe("agenda : une date proposée se lit comme l'une des dates de la mission", () => {
  const creneau = (debut: string, fin: string): CreneauMission => ({ creneau_id: debut, propose_par: "artisan", tour: 1, debut, fin, statut: "propose" });
  it("l'heure (le jour est dans le titre), le dossier et le rang parmi les dates proposées", () => {
    // 08:00Z le 17/12/2026 = 9 h à Paris (heure d'hiver).
    expect(ligneDateAGarder(creneau("2026-12-17T08:00:00Z", "2026-12-17T10:00:00Z"), 0, 3, "INC-2026-0001"))
      .toBe("09:00 – 11:00 · Dossier INC-2026-0001 — date 1 sur 3 proposée au locataire, à garder libre");
    expect(ligneDateAGarder(creneau("2026-12-19T08:00:00Z", "2026-12-19T10:00:00Z"), 2, 3, "INC-2026-0001")).toContain("date 3 sur 3");
    expect(ligneDateAGarder(creneau("2026-12-17T08:00:00Z", "2026-12-17T10:00:00Z"), 0, 1, null))
      .toBe("09:00 – 11:00 — date proposée au locataire, à garder libre");
  });
});

describe("annuaire de la console : pas de fin d'essai pendant le lancement gratuit", () => {
  const parc = { city: null, email_contact: null, status: "essai", essai_fin: "2026-12-29", created_at: "2026-10-29T10:00:00Z" };
  it("pendant le lancement, la ligne ne donne pas de date de fin ; hors lancement, elle la donne", () => {
    expect(detailOrganisation(parc, true)).toBe("Inscrit le 29/10/2026");
    expect(detailOrganisation({ ...parc, city: "Lyon" }, true)).toBe("Lyon");
    expect(detailOrganisation(parc, false)).toBe("Essai jusqu’au 29/12/2026");
  });
});

describe("accueil de la console : la colonne « Montant et échéance » n'est plus vide pendant le lancement", () => {
  const compte: FinancialAccount = { id: "org", name: "Agence FICTIVE", type: "agence", status: "active", essai_fin: null, created_at: "2026-01-01", grille_tarifaire: "2026-09-28", stripe_statut: null, periodicite: null, formule: null, montant_periode_cents: null, periode_fin: null, periodicite_suivante: null, unites_a_couvrir: 1, unites_souscrites: null, annulation_demandee: false, paiement_en_defaut_depuis: null, derniere_synchro: null, a_resynchroniser: false, synchro_en_erreur: false, premiere_facture_payee: false, avantages_en_attente: 0 };
  it("sans souscription : la mention du lancement ; avec une souscription Stripe, ou hors lancement : rien de plus", () => {
    expect(presentationAbonnement(compte, "2026-12-15", true).mentionSansMontant).toBe(MENTION_LANCEMENT);
    expect(presentationAbonnement({ ...compte, status: "essai", essai_fin: "2026-12-29" }, "2026-12-15", true).mentionSansMontant).toBe(MENTION_LANCEMENT);
    expect(presentationAbonnement({ ...compte, stripe_statut: "active", montant_periode_cents: 5990, periodicite: "mensuel" }, "2026-12-15", true).mentionSansMontant).toBeNull();
    expect(presentationAbonnement(compte, "2026-12-15", false).mentionSansMontant).toBeNull();
    const html = renderToStaticMarkup(createElement(FinanceDashboard, { accounts: [compte], today: "2026-12-15", unavailable: false, partial: false, budget: null }));
    expect(html).toContain(`<small>${MENTION_LANCEMENT}</small>`);
  });
});

describe("console : un seul nom par rubrique", () => {
  it("l'onglet de /admin/territoire porte le nom du menu", () => {
    const commercial = rubriqueParCle("commercial");
    expect(commercial.libelle).toBe("Développement commercial");
    expect(commercial.onglets.find((o) => o.href === "/admin/territoire")?.libelle).toBe(commercial.libelle);
    expect(RUBRIQUES.flatMap((r) => r.onglets.map((o) => o.libelle))).not.toContain("Développement territorial");
  });
  it("le retour de la fiche d'un artisan lit le nom et l'adresse de sa rubrique", () => {
    expect(rubriqueParCle("artisans")).toMatchObject({ libelle: "Réseau d’artisans", href: "/admin/artisans" });
    expect(() => rubriqueParCle("inexistante")).toThrow();
  });
});
