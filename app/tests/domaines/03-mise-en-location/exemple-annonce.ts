import { randomUUID } from "node:crypto";
import type { SourceAnnonce } from "@/domaines/03-mise-en-location/annonce";

const jour = "2026-12-01", dateBail = "2026-12-15";
const cycle = { organisationId:randomUUID(), lotId:randomUUID(), evenementVacanceId:randomUUID(), revision:3 };
const fiche = { ...cycle, surfaceCentiemesM2:4000, dateSource:"2026-11-12", commune:"Paris", arrondissement:15,
  meuble:false, pieces:2, blocages:[], adresse:"12 rue Confidentielle", proprietaire:"Personne privée" };
const diagnostic = { ...cycle, territoire:"metropole", rapport:"verifie", classe:"D", climat:"B",
  realiseLe:"2026-06-01", valableJusquAu:"2036-05-31" } as const;
const reference = { majoreCentimesM2:2000, debut:"2026-07-01", fin:"2027-06-30",
  verifiee:true, sourceOfficielle:"Arrêté fictif pour les essais" };
const conditions = { ...cycle, dateBail, classe:"D", baseCentimes:76000, complementCentimes:0, complementQualifie:null,
  reference, relocation:"sans_plafond", gel:"non_applicable" } as const;
const mentions = { ...cycle, chargesCentimes:6000, reglement:"provisions", depotCentimes:76000, etatDesLieuxCentimesTTC:8500,
  depensesMinCentimes:91000, depensesMaxCentimes:123000, anneesPrix:[2021,2022,2023], risques:true,
  contact:"secret@example.invalid" } as const;
const offre: SourceAnnonce = { fiche, dateBail, diagnostic, conditions, mentions };

export { cycle, jour, fiche, diagnostic, conditions, mentions, offre };
