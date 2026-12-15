import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BandeauProchaineAction } from "@/components/prochaine-action-incident";
import { prochaineActionIncident } from "@/lib/prochaine-action-incident";

describe("prochaine action du dossier", () => {
  it.each([
    ["declare", "Examiner le signalement"],
    ["qualifie", "Organiser la résolution"],
    ["affecte", "Organiser le rendez-vous"],
    ["en_cours", "Terminer l’intervention"],
    ["termine", "Vérifier l’intervention et clôturer le dossier"],
    ["clos", "Dossier clos"],
    ["rouvert", "Réexaminer le signalement"],
  ])("indique l’action pour un incident %s", (etat, titre) => {
    expect(prochaineActionIncident(etat).titre).toBe(titre);
  });

  it.each([
    ["proposee", "Artisan"],
    ["acceptee", "Artisan"],
    ["planifiee", "Artisan"],
    ["en_cours", "Artisan"],
    ["terminee", "Propriétaire"],
    ["refusee", "Propriétaire"],
    ["annulee", "Propriétaire"],
  ])("attribue l’action pour une mission %s", (statut, responsable) => {
    expect(prochaineActionIncident("affecte", { statut }).responsable).toBe(responsable);
  });

  it.each(["envoyee", "revision_demandee"])("un devis %s relève de l’artisan", statutSollicitation => {
    expect(prochaineActionIncident("qualifie", undefined, "Propriétaire", [statutSollicitation])).toMatchObject({
      titre: "Remettre un devis", responsable: "Artisan",
    });
  });

  it("conserve l’indication reçue par le portail locataire", () => {
    expect(prochaineActionIncident("qualifie", { devis: "attendu" }, "Gestionnaire")).toMatchObject({
      titre: "Remettre un devis", responsable: "Artisan",
    });
  });

  it("priorise un devis encore recevable, même si une autre demande reste en attente", () => {
    expect(prochaineActionIncident("qualifie", { devis: "recu" }, "Propriétaire", ["envoyee", "devis_depose"])).toMatchObject({
      titre: "Examiner les devis reçus", responsable: "Propriétaire",
    });
  });

  it("n’attend pas un devis expiré, refusé ou simplement déjà déposé", () => {
    expect(prochaineActionIncident("qualifie", undefined, "Propriétaire", ["expiree", "refusee", "devis_depose"]).titre).toBe("Organiser la résolution");
  });

  const etats = ["declare", "rouvert", "clos", "qualifie", "affecte", "en_cours", "termine"];
  const statuts = ["proposee", "acceptee", "planifiee", "en_cours", "terminee", "refusee", "annulee"];
  it.each(etats.flatMap(etat => statuts.map(statut => [etat, statut] as const)))(
    "incident %s et mission %s : une seule action, au bon stade",
    (etat, statut) => {
      const action = prochaineActionIncident(etat, { statut }, "Propriétaire", ["envoyee"]);
      if (["declare", "rouvert", "clos"].includes(etat)) {
        expect(action).toEqual(prochaineActionIncident(etat));
      } else if (["refusee", "annulee"].includes(statut)) {
        expect(action).toMatchObject({ titre: "Remettre un devis", responsable: "Artisan" });
      } else {
        expect(action).toEqual(prochaineActionIncident(etat, { statut }));
      }
    },
  );

  it.each(["depot", "correction"] as const)("une facture à traiter (%s) relève de l’artisan", facture => {
    expect(prochaineActionIncident("termine", { statut: "terminee", facture })).toMatchObject({
      titre: facture === "correction" ? "Déposer une facture corrigée" : "Déposer ma facture",
      responsable: "Artisan",
    });
  });

  it("attribue le choix au locataire et conserve la date du rendez-vous confirmé", () => {
    expect(prochaineActionIncident("affecte", { statut: "acceptee", attendLocataire: true }).responsable).toBe("Locataire");
    const date = "2026-12-01T10:00:00Z";
    expect(prochaineActionIncident("affecte", { statut: "planifiee", date }).date).toBe(date);
  });
});

// Audit visuel du 15/12/2026 (L7) : la personne qui lit n'est plus nommée à la troisième personne.
describe("bandeau de la prochaine action", () => {
  const texte = (action: ReturnType<typeof prochaineActionIncident>, lecteur?: "Locataire" | "Artisan") =>
    renderToStaticMarkup(createElement(BandeauProchaineAction, { action, lecteur })).replace(/<[^>]+>/g, "");
  const choixLocataire = prochaineActionIncident("affecte", { statut: "acceptee", attendLocataire: true }, "Gestionnaire");
  const rendezVousArtisan = prochaineActionIncident("affecte", { statut: "acceptee" }, "Gestionnaire");

  it("dans l'espace du locataire, son action s'écrit « À vous : … » ; celle de l'artisan le nomme", () => {
    expect(texte(choixLocataire, "Locataire")).toBe("À vous : répondre aux propositions de rendez-vous");
    expect(texte(rendezVousArtisan, "Locataire")).toBe("Prochaine action : Organiser le rendez-vous — à faire par : Artisan");
  });

  it("dans l'espace de l'artisan, la sienne s'écrit « À vous », avec la date ; celle du locataire le nomme", () => {
    const date = "2026-12-01T10:00:00Z";
    expect(texte(prochaineActionIncident("affecte", { statut: "planifiee", date }), "Artisan")).toMatch(/^À vous : intervenir au rendez-vous \(/);
    expect(texte(choixLocataire, "Artisan")).toBe("Prochaine action : Répondre aux propositions de rendez-vous — à faire par : Locataire");
  });

  it("sans lecteur, ou sans responsable, le bandeau reste celui d'avant", () => {
    expect(texte(choixLocataire)).toBe("Prochaine action : Répondre aux propositions de rendez-vous — à faire par : Locataire");
    expect(texte(prochaineActionIncident("clos"), "Locataire")).toBe("Prochaine action : Dossier clos");
  });
});
