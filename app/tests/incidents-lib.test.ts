/**
 * Tests unitaires du référentiel incidents (lib/incidents.ts) — machine à
 * états A5 (module 7), catégories et libellés locataire.
 */
import { describe, expect, it } from "vitest";
import {
  CATEGORIES_INCIDENT,
  COULEURS_ETAT_INCIDENT,
  ETAPES_INCIDENT,
  ETATS_A_QUALIFIER,
  ETATS_A_TRAITER,
  ETATS_INCIDENT,
  IMPUTATIONS_INCIDENT,
  MOTIFS_CLOTURE,
  MOTIFS_CLOTURE_PAR_ETAT,
  PIECES_INCIDENT,
  TRANSITIONS_INCIDENT,
  type EtatIncident,
  categorieIncident,
  intituleIncident,
  libelleEtatLocataire,
  libelleEvenementIncident,
  piecesIncidentDuLot,
  titreIncident,
  transitionIncidentPossible,
} from "../src/lib/incidents";

describe("machine à états A5 (module 7)", () => {
  it("suit le cycle nominal : déclaré → qualifié → affecté → en cours → terminé → clos → rouvert → qualifié", () => {
    expect(transitionIncidentPossible("declare", "qualifie")).toBe(true);
    expect(transitionIncidentPossible("qualifie", "affecte")).toBe(true);
    expect(transitionIncidentPossible("affecte", "en_cours")).toBe(true);
    expect(transitionIncidentPossible("en_cours", "termine")).toBe(true);
    expect(transitionIncidentPossible("termine", "clos")).toBe(true);
    expect(transitionIncidentPossible("clos", "rouvert")).toBe(true);
    expect(transitionIncidentPossible("rouvert", "qualifie")).toBe(true);
  });

  it("permet les raccourcis licites : classement (déclaré → clos) et résolution directe (qualifié → clos, RM-7.6.1)", () => {
    expect(transitionIncidentPossible("declare", "clos")).toBe(true);
    expect(transitionIncidentPossible("qualifie", "clos")).toBe(true);
  });

  it("interdit les transitions emblématiques du registre A5", () => {
    // Imputation obligatoire avant affectation (RM-7.2.7)
    expect(transitionIncidentPossible("declare", "affecte")).toBe(false);
    // Compte rendu obligatoire (RM-7.5.1)
    expect(transitionIncidentPossible("en_cours", "clos")).toBe(false);
    // La réouverture repasse par la qualification
    expect(transitionIncidentPossible("clos", "declare")).toBe(false);
    expect(transitionIncidentPossible("rouvert", "clos")).toBe(false);
    // Un refus d'artisan revient à « qualifié », jamais en arrière complet
    expect(transitionIncidentPossible("affecte", "declare")).toBe(false);
  });

  it("les motifs de clôture par état restent cohérents avec la machine", () => {
    for (const [etat, motifs] of Object.entries(MOTIFS_CLOTURE_PAR_ETAT)) {
      // Un état qui propose des motifs doit pouvoir transiter vers « clos »
      expect(transitionIncidentPossible(etat, "clos")).toBe(true);
      for (const motif of motifs) expect(Object.keys(MOTIFS_CLOTURE)).toContain(motif);
    }
    // Et réciproquement : tout état clôturable a ses motifs définis
    for (const etat of Object.keys(TRANSITIONS_INCIDENT) as EtatIncident[]) {
      if (transitionIncidentPossible(etat, "clos")) {
        expect(MOTIFS_CLOTURE_PAR_ETAT[etat]?.length).toBeGreaterThan(0);
      }
    }
    // Règles métier : jamais « résolu » sans qualification, jamais
    // « sans suite » une fois qualifié ou terminé
    expect(MOTIFS_CLOTURE_PAR_ETAT.declare).not.toContain("resolu");
    expect(MOTIFS_CLOTURE_PAR_ETAT.qualifie).not.toContain("sans_suite");
    expect(MOTIFS_CLOTURE_PAR_ETAT.termine).not.toContain("sans_suite");
  });

  it("chaque état a un libellé et une puce de couleur", () => {
    const etats = Object.keys(TRANSITIONS_INCIDENT);
    expect(Object.keys(ETATS_INCIDENT).sort()).toEqual(etats.sort());
    for (const etat of etats) {
      expect(COULEURS_ETAT_INCIDENT[etat]).toMatch(/^puce puce-/);
    }
  });
});

describe("catégories d'incident", () => {
  it("a des slugs uniques et des libellés remplis", () => {
    const slugs = CATEGORIES_INCIDENT.map((c) => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const c of CATEGORIES_INCIDENT) {
      expect(c.libelle.length).toBeGreaterThan(0);
      expect(c.court.length).toBeGreaterThan(0);
    }
  });

  it("le repère juridique pointe une imputation connue, avec son fondement", () => {
    for (const c of CATEGORIES_INCIDENT) {
      if (!c.repere) continue;
      expect(Object.keys(IMPUTATIONS_INCIDENT)).toContain(c.repere.charge);
      expect(c.repere.fondement.length).toBeGreaterThan(0);
    }
  });

  it("titreIncident retombe sur la valeur brute pour une catégorie inconnue", () => {
    expect(titreIncident("plomberie_joint")).toBe("Fuite / robinetterie");
    expect(titreIncident("categorie_disparue")).toBe("categorie_disparue");
    expect(categorieIncident("inexistante")).toBeUndefined();
  });
});

describe("libellés locataire (traduction maquette)", () => {
  it("parle au locataire dans ses mots, jamais en vocabulaire interne", () => {
    expect(libelleEtatLocataire("declare", null, "gestionnaire")).toBe("Reçu — votre gestionnaire l’examine");
    expect(libelleEtatLocataire("rouvert", "locataire", "gestionnaire")).toBe(
      "Rouvert — votre gestionnaire le réexamine"
    );
    expect(libelleEtatLocataire("clos", null, "gestionnaire")).toBe("Clos");
  });

  // Lot 47 : « votre gestionnaire » seulement dans un espace d'agence ; chez un propriétaire, c'est le bailleur qui examine.
  it("chez un propriétaire qui gère lui-même, le bailleur examine", () => {
    expect(libelleEtatLocataire("declare", null, "bailleur")).toBe("Reçu — votre bailleur l’examine");
    expect(libelleEtatLocataire("rouvert", "locataire", "bailleur")).toBe("Rouvert — votre bailleur le réexamine");
  });

  it("distingue l'imputation une fois l'incident qualifié", () => {
    expect(libelleEtatLocataire("qualifie", "proprietaire", "bailleur")).toBe(
      "Pris en charge par le propriétaire"
    );
    expect(libelleEtatLocataire("qualifie", "locataire", "bailleur")).toBe("À votre charge");
    // La dégradation fautive reste à la charge du locataire
    expect(libelleEtatLocataire("qualifie", "degradation_fautive", "bailleur")).toBe("À votre charge");
    // Qualifié sans imputation : jamais « à votre charge » par défaut (audit 06/09)
    expect(libelleEtatLocataire("qualifie", null, "bailleur")).toBe("En cours d’examen");
  });
});

// Audit de la PR #264, FL-01, relecture du 27/10 : une colocation préparée chambre par chambre n'a souvent que ses
// chambres enregistrées ; le formulaire du gérant ne proposait plus alors que ses chambres et « Parties communes ».
describe("pièces proposées pour un incident sur un lot (FL-01)", () => {
  it("colocation sans pièce enregistrée : cuisine, salle d'eau et séjour restent, les chambres nommées remplacent « Chambre »", () => {
    expect(piecesIncidentDuLot(["Chambre A", "Chambre B"], [])).toEqual([
      "Cuisine", "Salle d'eau", "Séjour", "Chambre A", "Chambre B", "Entrée ou couloir", "Parties communes",
    ]);
  });

  it("lot sans chambre ni pièce enregistrée : la liste générique, inchangée", () => {
    expect(piecesIncidentDuLot([], [])).toEqual([...PIECES_INCIDENT]);
  });

  it("pièces enregistrées : celles du lot, avec ses chambres et les parties communes, sans doublon", () => {
    expect(piecesIncidentDuLot(["Chambre 1"], ["Cuisine", "Salle d'eau", "Chambre 1"])).toEqual([
      "Chambre 1", "Cuisine", "Salle d'eau", "Parties communes",
    ]);
  });
});

describe("lot A de l’audit visuel (15/12/2026) : intitulés et statuts d’un même dossier", () => {
  it("l’intitulé d’un rang : le titre saisi, sinon la première ligne de la description, sinon la catégorie", () => {
    expect(intituleIncident({ titre: "  Fuite sous l’évier  ", categorie: "plomberie_canalisation" })).toBe("Fuite sous l’évier");
    expect(intituleIncident({ titre: " ", categorie: "plomberie_canalisation", description: "Le robinet goutte\nDepuis lundi" }))
      .toBe("Le robinet goutte");
    const long = "a".repeat(120);
    expect(intituleIncident({ categorie: "plomberie_canalisation", description: long })).toBe(`${"a".repeat(87)}…`);
    expect(intituleIncident({ categorie: "plomberie_canalisation", description: null })).toBe(titreIncident("plomberie_canalisation"));
  });

  it("l’état « en cours » ne reprend pas le mot du filtre « En cours », qui compte tous les dossiers non clos", () => {
    expect(ETATS_INCIDENT.en_cours).not.toBe("En cours");
    expect(ETAPES_INCIDENT.en_cours).not.toBe("Artisan");
  });

  it("la frise et la puce disent les mêmes mots, la frise sans la consigne de travail", () => {
    for (const e of Object.keys(ETATS_INCIDENT) as EtatIncident[]) {
      expect(ETATS_INCIDENT[e].startsWith(ETAPES_INCIDENT[e])).toBe(true);
    }
  });

  it("« à qualifier » : les dossiers dont la puce demande une qualification, et eux seuls", () => {
    expect([...ETATS_A_QUALIFIER].sort()).toEqual(["declare", "rouvert"]);
    for (const e of ETATS_A_QUALIFIER) expect(ETATS_A_TRAITER).toContain(e);
    expect(ETATS_A_QUALIFIER).not.toContain("qualifie");
  });

  it("une consultation en devis unique se lit « Demande de devis envoyée » ; la mise en concurrence garde son libellé", () => {
    expect(libelleEvenementIncident({ type: "consultation", details: { devis_unique_assume: true } })).toBe("Demande de devis envoyée");
    expect(libelleEvenementIncident({ type: "consultation", details: { devis_unique_assume: false } })).toBe("Mise en concurrence ouverte");
    expect(libelleEvenementIncident({ type: "consultation", details: null })).toBe("Mise en concurrence ouverte");
    expect(libelleEvenementIncident({ type: "type_inconnu" })).toBe("type_inconnu");
  });
});
