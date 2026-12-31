import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import type { Fiche } from "@/domaines/03-mise-en-location/fiche";
import { controlerEnergie, type Diagnostic } from "@/domaines/03-mise-en-location/energie";

const cycle = { organisationId:randomUUID(), lotId:randomUUID(), evenementVacanceId:randomUUID(), revision:2 };
const fiche: Fiche = { ...cycle, surfaceCentiemesM2:4000, dateSource:"2026-10-12",
  commune:"Paris", arrondissement:15, meuble:true, pieces:2, blocages:[] };
const dpe: Diagnostic = { ...cycle, territoire:"metropole", rapport:"verifie", classe:"D", climat:"C",
  realiseLe:"2026-10-01", valableJusquAu:"2036-09-30" };
const jour = "2026-12-01", bail = "2026-12-15";

function verifier(changements: Partial<Diagnostic>, date = bail) {
  const communes = { guadeloupe:"Basse-Terre", martinique:"Fort-de-France", guyane:"Cayenne",
    reunion:"Saint-Denis", mayotte:"Mamoudzou", metropole:"Paris" };
  const commune = changements.territoire ? communes[changements.territoire] : fiche.commune;
  return controlerEnergie({ ...fiche, commune }, { ...dpe, ...changements }, jour, date);
}

test("un diagnostic doit encore être valable à la signature, y compris si l'annonce est déjà prête", () => {
  const court = { valableJusquAu:"2026-12-14" };
  expect(verifier(court, "2026-12-14")).toEqual([]);
  expect(verifier(court).join()).toContain("expiré");
  expect(verifier({ realiseLe:"2021-06-30" }).join()).toContain("expiré");
  expect(verifier({ realiseLe:"2021-07-01" })).toEqual([]);
  expect(verifier({ valableJusquAu:"2040-01-01" }, "2036-10-01").join()).toContain("expiré");
  expect(verifier({}, "2036-09-30")).toEqual([]);
  for (const date of [null,"2026-02-29"," ","2026-22-12"]) {
    expect(verifier({ realiseLe:date }).join()).toContain("dates");
    expect(verifier({ valableJusquAu:date }).join()).toContain("dates");
  }
  expect(verifier({ realiseLe:"2026-12-02" }).join()).toContain("dates");
  expect(verifier({ valableJusquAu:"2026-09-30" }).join()).toContain("dates");
  expect(verifier({}, "2026-11-30").join()).toContain("nouveau bail");
  expect(verifier({}, "2026-11-31").join()).toContain("nouveau bail");
  expect(controlerEnergie(fiche, dpe, "2026-00-01", bail).join()).toContain("nouveau bail");
});

test("en métropole, les classes G, F et E cessent d'être admises aux dates du calendrier", () => {
  expect(verifier({ classe:"G" }).join()).toContain("classe G");
  expect(verifier({ classe:"F" }, "2027-12-31")).toEqual([]);
  expect(verifier({ classe:"F" }, "2028-01-01").join()).toContain("classe F");
  expect(verifier({ classe:"E" }, "2033-12-31")).toEqual([]);
  expect(verifier({ classe:"E" }, "2034-01-01").join()).toContain("classe E");
  expect(verifier({ classe:"D", climat:"D" }, "2034-01-01")).toEqual([]);
  expect(verifier({ classe:"D", climat:"G" }).join()).toContain("incohérentes");
});

test("un territoire non qualifié bloque, seuls les cinq territoires nommés suivent le second calendrier", () => {
  for (const territoire of [null, "autre" as Diagnostic["territoire"]]) {
    expect(verifier({ territoire }).join()).toContain("territoire");
  }
  for (const territoire of ["guadeloupe","martinique","guyane","reunion","mayotte"] as const) {
    expect(verifier({ territoire, classe:"G" }, "2027-12-31")).toEqual([]);
    expect(verifier({ territoire, classe:"G" }, "2028-01-01").join()).toContain("classe G");
    expect(verifier({ territoire, classe:"F" }, "2030-12-31")).toEqual([]);
    expect(verifier({ territoire, classe:"F" }, "2031-01-01").join()).toContain("classe F");
    expect(verifier({ territoire, classe:"E" }, "2034-01-01")).toEqual([]);
    expect(verifier({ territoire, valableJusquAu:jour }).join()).toContain("expiré");
  }
});

test("aucun arbitrage de rapports, reprise possible après indisponibilité, chaque motif se lève à la correction", () => {
  expect(controlerEnergie(fiche, null, jour, bail).join()).toContain("Ajoutez");
  expect(verifier({ rapport:"contradictoire" }).join()).toContain("diagnostic à retenir");
  expect(verifier({ rapport:null }).join()).toContain("diagnostic à retenir");
  expect(verifier({ classe:"G", climat:null, valableJusquAu:jour })).toEqual([
    "Le diagnostic est expiré à la date prévue du bail. Faites-le renouveler.",
    "La classe G ne permet pas de louer ce logement à la date prévue du bail.",
    "Complétez la classe climat du logement.",
  ]);
  expect(verifier({ classe:null }).join()).toContain("classe énergétique");
  expect(verifier({})).toEqual([]);
  expect(verifier({})).toEqual([]);
});

test("le diagnostic d'une autre organisation, d'un autre logement ou cycle ne passe pas, même périmé", () => {
  for (const cle of ["organisationId","lotId","evenementVacanceId"] as const) {
    expect(() => verifier({ [cle]:randomUUID(), revision:1 })).toThrow("correspond");
  }
  expect(verifier({ revision:1 }).join()).toContain("Actualisez");
});
