import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/actions/agenda-gestion", () => ({ chargerAgendaGestion: vi.fn() }));
import type { RendezVousGestion } from "@/app/actions/agenda-gestion";
import { listerAVenir } from "@/lib/agenda-a-venir";
import { lireLogementsLocataires, situerLocataires } from "@/lib/contexte-messages";
import type { EcheanceAgenda } from "@/lib/echeances-agenda";

const JOUR = "2026-12-31";
const lots = [{ id: "l1", nom: "Appartement 6", bien_id: "b1" }, { id: "l2", nom: "Lot unique", bien_id: "b2" }];
const biens = [{ id: "b1", nom: "Les Tilleuls" }, { id: "b2", nom: "Maison des Pins" }];
const bail = (id: string, lot_id: string, etat: string, locataire_principal: string) => ({ id, lot_id, etat, locataire_principal });

describe("le logement affiché à côté d'une conversation", () => {
  it("nomme le lot et le bien, ou le bien seul pour une maison", () => {
    const lu = situerLocataires({ baux: [bail("x", "l1", "actif", "p1"), bail("y", "l2", "preavis", "p2")], liens: [], lots, biens }, JOUR);
    expect(lu.get("p1")?.texte).toBe("Appartement 6, Les Tilleuls");
    expect(lu.get("p2")?.texte).toBe("Maison des Pins");
  });
  it("ignore un bail terminé et un colocataire déjà parti", () => {
    const lien = (person_id: string, date_depart: string | null) => ({ id: person_id, bail_id: "x", person_id, date_depart });
    const lu = situerLocataires({ baux: [bail("x", "l1", "actif", "p1"), bail("z", "l2", "termine", "p9")], liens: [lien("reste", null), lien("parti", "2026-12-30")], lots, biens }, JOUR);
    expect([...lu.keys()].sort()).toEqual(["p1", "reste"]);
  });
  it("se tait quand la lecture échoue, sans faire tomber la conversation", async () => {
    const db = { from: () => { throw new Error("indisponible"); } };
    expect((await lireLogementsLocataires(db as never, "org", JOUR)).size).toBe(0);
  });
});

describe("« À venir » dans l'agenda", () => {
  const echeance = (jour: string, nature: EcheanceAgenda["nature"], detail: string, etat: string | null = null) => ({ cle: jour + detail, jour, nature, titre: `Titre ${detail}`, detail, etat, aFaire: false, href: "/" }) as EcheanceAgenda;
  const rendezVous = (statut: string) => ({ id: statut, statut, debut_prevu: "2027-01-04T13:00:00Z", fin_prevue: null, artisan: { raison_sociale: "Plomberie Test" }, incident: { lot: { nom: "Appartement 6" } } }) as unknown as RendezVousGestion;
  it("range par date, regroupe par jour et laisse de côté le passé et les loyers reçus", () => {
    const lignes = listerAVenir([echeance("2027-01-05", "loyer", "A", "À recevoir"), echeance("2027-01-05", "loyer", "B", "À recevoir"), echeance("2027-01-05", "loyer", "C", "Reçu"),
      echeance(JOUR, "edl", "aujourd'hui"), echeance("2027-01-02", "rappel", "R")], [], JOUR);
    expect(lignes.map(l => [l.jour, l.nature, l.nombre, l.detail])).toEqual([["2027-01-02", "rappel", 1, "Titre R"], ["2027-01-05", "loyer", 2, null]]);
  });
  it("donne l'heure de Paris, l'artisan et le logement d'un rendez-vous, sauf s'il est terminé", () => {
    expect(listerAVenir([], [rendezVous("planifiee"), rendezVous("terminee")], JOUR)).toMatchObject([{ jour: "2027-01-04", nombre: 1, detail: "14:00, Plomberie Test, Appartement 6" }]);
  });
  it("s'arrête à six lignes", () => {
    expect(listerAVenir(Array.from({ length: 9 }, (_, i) => echeance(`2027-01-1${i}`, "edl", String(i))), [], JOUR)).toHaveLength(6);
  });
});
