import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import type { Fiche } from "@/domaines/03-mise-en-location/fiche";
import { controlerLoyer, type ConditionsLoyer } from "@/domaines/03-mise-en-location/loyers";

const cycle = { organisationId:randomUUID(), lotId:randomUUID(), evenementVacanceId:randomUUID(), revision:2 };
const fiche: Fiche = { ...cycle, surfaceCentiemesM2:4000, dateSource:"2026-10-12",
  commune:"Paris", arrondissement:15, meuble:true, pieces:2, blocages:[] };
const dateBail = "2026-12-01";
const reference = { majoreCentimesM2:2000, debut:"2026-07-01", fin:"2027-06-30",
  verifiee:true, sourceOfficielle:"Arrêté fictif pour les essais" };
const conditions: ConditionsLoyer = { ...cycle, dateBail, classe:"C", baseCentimes:80000,
  complementCentimes:0, complementQualifie:null, reference, relocation:"sans_plafond", gel:"non_applicable" };

function verifier(modifications: Partial<ConditionsLoyer>, logement = fiche) {
  return controlerLoyer(logement, dateBail, { ...conditions, ...modifications });
}

test("40 m² à 20 €/m², 800 € admis, un centime au-delà bloque sans créer de complément", () => {
  expect(verifier({})).toEqual({ blocages:[], horsChargesCentimes:80000, referenceCentiemesDeCentime:8000000 });
  expect(verifier({ baseCentimes:80001 })).toEqual({ blocages:["La base dépasse le loyer de référence majoré."],
    horsChargesCentimes:null, referenceCentiemesDeCentime:null });
  const fraction = { ...fiche, surfaceCentiemesM2:4051 };
  const tarif = { ...reference, majoreCentimesM2:2001 };
  expect(verifier({ reference:tarif, baseCentimes:81060 }, fraction).blocages).toEqual([]);
  expect(verifier({ reference:tarif, baseCentimes:81061 }, fraction).blocages.join()).toContain("dépasse");
});

test("l'encadrement de la base, la limite de relocation et le gel se cumulent", () => {
  const relocation = { plafondHorsChargesCentimes:79999 };
  expect(verifier({ relocation }).blocages).toEqual(["Le loyer hors charges dépasse le plafond de relocation."]);
  const limites = { relocation, classe:"F", gel:{ dernierHorsChargesCentimes:79998 } } as const;
  expect(verifier({ ...limites, baseCentimes:80001 }).blocages).toEqual([
    "La base dépasse le loyer de référence majoré.",
    "Le loyer hors charges dépasse le plafond de relocation.",
    "Le gel interdit de dépasser le dernier loyer hors charges.",
  ]);
  expect(verifier({ ...limites, reference:"hors_zone", baseCentimes:79999 }).blocages).toEqual([
    "Le gel interdit de dépasser le dernier loyer hors charges.",
  ]);
  expect(verifier({ ...limites, baseCentimes:79998 }).blocages).toEqual([]);
});

test("le complément exige une justification, une base au plafond et une classe admissible", () => {
  const ajout = { complementCentimes:2000, complementQualifie:true };
  expect(verifier(ajout).horsChargesCentimes).toBe(82000);
  for (const complementQualifie of [null,false]) {
    expect(verifier({ ...ajout, complementQualifie }).blocages.join()).toContain("justification");
  }
  for (const classe of ["F","G"] as const) {
    expect(verifier({ ...ajout, classe }).blocages.join()).toContain("interdit le complément");
    expect(verifier({ ...ajout, classe, gel:{ dernierHorsChargesCentimes:80000 } }).blocages.join())
      .toContain("gel interdit");
  }
  expect(verifier({ ...ajout, baseCentimes:79999 }).blocages.join()).toContain("Pour un complément");
  expect(verifier({ ...ajout, reference:"hors_zone" }).blocages.join()).toContain("Pour un complément");
  expect(verifier({ ...ajout, relocation:{ plafondHorsChargesCentimes:81999 } }).blocages.join()).toContain("relocation");
});

test("une règle inconnue, incohérente ou périmée ne vaut pas autorisation", () => {
  const cas: [Partial<ConditionsLoyer>,string][] = [
    [{ reference:null }, "zone"], [{ reference:{ ...reference, sourceOfficielle:" " } }, "source"],
    [{ reference:{ ...reference, verifiee:false } }, "source"],
    [{ reference:{ ...reference, fin:"2026-11-30" } }, "période"],
    [{ reference:{ ...reference, debut:"2026-12-02" } }, "période"],
    [{ reference:{ ...reference, debut:"2026-02-29" } }, "période"],
    [{ reference:{ ...reference, majoreCentimesM2:0 } }, "surface"],
    [{ reference:{ ...reference, majoreCentimesM2:Number.MAX_SAFE_INTEGER } }, "surface"],
    [{ relocation:null }, "relocation"], [{ relocation:{ plafondHorsChargesCentimes:NaN } }, "relocation"],
    [{ classe:null }, "classe"], [{ gel:null }, "gel"], [{ gel:{ dernierHorsChargesCentimes:80000 } }, "gel"],
    [{ classe:"F", gel:{ dernierHorsChargesCentimes:0 } }, "gel"],
    [{ classe:"F", gel:{ dernierHorsChargesCentimes:80000 }, relocation:"premiere_location" }, "gel"],
    [{ revision:1 }, "fiche"], [{ dateBail:"2027-01-03" }, "date"],
  ];
  for (const [entree, motif] of cas) {
    const resultat = verifier(entree);
    expect(resultat.horsChargesCentimes).toBeNull();
    expect(resultat.blocages.join()).toContain(motif);
  }
  expect(verifier({}, { ...fiche, surfaceCentiemesM2:null }).blocages.join()).toContain("surface");
  expect(verifier({ reference:{ ...reference, debut:dateBail, fin:dateBail } }).blocages).toEqual([]);
  expect(verifier({ reference:"hors_zone", relocation:"premiere_location" }).blocages).toEqual([]);
});

test("les montants doivent être entiers, connus et additionnables sans perte", () => {
  for (const montant of [null,NaN,-1,0.5,Infinity,Number.MAX_SAFE_INTEGER+1]) {
    expect(verifier({ baseCentimes:montant }).blocages.join()).toContain("base");
    expect(verifier({ complementCentimes:montant }).blocages.join()).toContain("complément");
  }
  expect(verifier({ baseCentimes:0 }).horsChargesCentimes).toBeNull();
  expect(verifier({ complementCentimes:Number.MAX_SAFE_INTEGER }).blocages.join()).toContain("total");
});

test("une reprise après indisponibilité de la référence recalcule sans effet de bord, pour le même logement", () => {
  expect(verifier({ reference:null }).horsChargesCentimes).toBeNull();
  const reprise = verifier({ reference });
  expect(reprise.horsChargesCentimes).toBe(80000);
  expect(verifier({ reference })).toEqual(reprise);
  for (const cle of ["organisationId","lotId","evenementVacanceId"] as const) {
    expect(() => verifier({ [cle]:randomUUID() })).toThrow("correspond");
    expect(() => verifier({ [cle]:"" }, { ...fiche, [cle]:"" })).toThrow("correspond");
  }
});
