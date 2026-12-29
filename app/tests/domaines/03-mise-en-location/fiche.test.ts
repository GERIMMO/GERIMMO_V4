import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { appliquerFait } from "@/domaines/03-mise-en-location/vacance";
import { actualiserFiche, type SourceFiche } from "@/domaines/03-mise-en-location/fiche";

const lot = { organisationId:randomUUID(), lotId:randomUUID() };
const fait = { id:randomUUID(), organization_id:lot.organisationId, type:"lot.vacant",
  version:1, donnees:{ lot_id:lot.lotId } } as const;
const [offre] = appliquerFait(lot, [], fait);
const source: SourceFiche = { ...lot, evenementVacanceId:fait.id, revision:1, dateSource:"2026-12-01",
  commune:"Paris", arrondissement:15, meuble:false, pieces:2, surfaceHabitableM2:"40.01" };

test("une vacance rejouée, une seule fiche à jour, sans ressaisie des champs inchangés", () => {
  const initiale = actualiserFiche(offre, null, source);
  const corrigee = { ...source, revision:3, dateSource:"2026-12-20", surfaceHabitableM2:"42,5", meuble:true };
  const suivante = actualiserFiche(offre, initiale, corrigee);
  expect(suivante).toEqual({ ...lot, evenementVacanceId:fait.id, revision:3, dateSource:"2026-12-20",
    commune:"Paris", arrondissement:15, meuble:true, pieces:2, surfaceCentiemesM2:4250, blocages:[] });
  expect(initiale.surfaceCentiemesM2).toBe(4001);
  const doublon = appliquerFait(lot,[offre],fait);
  expect(doublon).toHaveLength(1);
  expect(actualiserFiche(doublon[0], suivante, { ...corrigee, surfaceHabitableM2:"42.50" })).toBe(suivante);
  expect(actualiserFiche(offre, suivante, { ...source, revision:2, dateSource:"2026-12-22" })).toBe(suivante);
});

test("une correction qui retire la surface bloque la fiche jusqu'à sa correction à la source", () => {
  const initiale = actualiserFiche(offre, null, source);
  for (const valeur of [null,"","  ","0","-1","1.999","1e2","100000","NaN","40 m²"]) {
    const incomplete = actualiserFiche(offre, initiale, { ...source, revision:2, surfaceHabitableM2:valeur });
    expect(incomplete.surfaceCentiemesM2).toBeNull();
    expect(incomplete.blocages).toEqual(["Vérifiez la surface habitable du logement."]);
    expect(actualiserFiche(offre, incomplete, source)).toBe(incomplete);
    expect(actualiserFiche(offre, incomplete, { ...source, revision:3 }).blocages).toEqual([]);
  }
});

test("une panne avant enregistrement laisse la reprise possible et refuse la même version contradictoire", () => {
  const initiale = actualiserFiche(offre, null, source);
  const correction = { ...source, revision:2, pieces:3 };
  expect(() => actualiserFiche(offre, initiale, { ...correction, dateSource:"2026-02-29" })).toThrow("Date");
  const reprise = actualiserFiche(offre, initiale, correction);
  expect(reprise.pieces).toBe(3);
  expect(() => actualiserFiche(offre, reprise, { ...correction, pieces:4 })).toThrow("même version");
  expect(actualiserFiche(offre, reprise, correction)).toBe(reprise);
  for (const revision of [0,-1,1.3,NaN,Number.MAX_SAFE_INTEGER+1]) {
    expect(() => actualiserFiche(offre, reprise, { ...source, revision })).toThrow("Version");
  }
});

test("vérifie l'organisation, le logement et la vacance avant même d'écarter une ancienne version", () => {
  const actuelle = actualiserFiche(offre, null, { ...source, revision:2 });
  for (const cle of ["organisationId","lotId","evenementVacanceId"] as const) {
    const autre = { [cle]:randomUUID() };
    expect(() => actualiserFiche(offre, actuelle, { ...source, ...autre })).toThrow("correspond");
    expect(() => actualiserFiche(offre, { ...actuelle, ...autre }, source)).toThrow("correspond");
    expect(() => actualiserFiche({ ...offre, [cle]:"" }, null, { ...source, [cle]:"" })).toThrow("correspond");
  }
  for (const etat of ["retenue","cloturee"] as const) {
    expect(() => actualiserFiche({ ...offre, etat }, actuelle, source)).toThrow("terminée");
  }
});

test("les champs privés ne sont pas repris et chaque information invalide est signalée", () => {
  const projection = { ...source, commune:"  ", arrondissement:-1, pieces:0, meuble:null,
    adresse:"12 rue Confidentielle", nom:"Propriétaire fictif", note:"Clé privée" };
  const fiche = actualiserFiche(offre, null, projection);
  expect(fiche.blocages).toEqual(["Complétez la commune du bien.","Vérifiez l’arrondissement du bien.",
    "Précisez si le logement est meublé.","Vérifiez le nombre de pièces."]);
  expect(JSON.stringify(fiche)).not.toMatch(/adresse|Confidentielle|Propriétaire|privée/);
});
