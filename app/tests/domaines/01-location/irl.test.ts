import { expect, test } from "vitest";
import { proposerRevision, type DossierIrl, type Indice } from "@/domaines/01-location/irl";
import { acces, cible } from "./dossier-modele";

function indice(annee: number, centiemes: number, serie = "001515333"): Indice {
  return { annee, trimestre: 2, serie, centiemes, publieLe: annee + "-07-15" };
}

function dossier(): DossierIrl {
  return {
    ...cible, etat:"actif", regime:"nu", loyerHcCentimes:80000,
    signeLe:"2025-07-20", debut:"2025-08-01", territoire:"continent", dpe:"C", dernierContrat:"2025-07-20",
    clause:{ premiereRevision:null, reference:{ trimestre:2,annee:2025 } },
    echeance:"2026-08-01", derniereEcheanceAppliquee:null, aujourdhui:"2026-08-05",
    indices:[indice(2025,10000), indice(2026,10300)],
  };
}

function refuser(d: DossierIrl, motif?: RegExp) {
  const reponse = proposerRevision(acces,d);
  expect(reponse.etat).toBe("sans_proposition");
  expect(reponse.loyerHcCentimes).toBe(d.loyerHcCentimes);
  expect(reponse).not.toHaveProperty("propositionCentimes");
  if (motif && reponse.etat === "sans_proposition") expect(reponse.motif).toMatch(motif);
}

test.each(["nu","meuble"] as const)("R7, %s, 800 € × 103 / 100, sans écriture ni effet rétroactif", regime => {
  const d = { ...dossier(),regime };
  const initial = structuredClone(d);
  const resultat = proposerRevision(acces,d);
  expect(resultat).toEqual({
    etat:"proposition",loyerHcCentimes:80000,propositionCentimes:82400,
    echeance:"2026-08-01",dateLimite:"2027-07-31",source:"https://www.insee.fr/fr/statistiques/serie/001515333",
    initial:indice(2025,10000),precedent:indice(2025,10000),nouveau:indice(2026,10300),
  });
  expect(proposerRevision(acces,d)).toEqual(resultat);
  expect(d).toEqual(initial);
});

test("R7 bis, sans clause le bail subsiste et aucun calcul n'est proposé", () => {
  const d = { ...dossier(),clause:null };
  const avant = structuredClone(d);
  refuser(d,/sans clause/);
  expect(d).toEqual(avant);
  refuser({ ...d,indices:[],territoire:null },/sans clause/);
});

test("dernier indice publié à la signature et arrondi final, exemple officiel de Service Public", () => {
  // https://www.service-public.gouv.fr/particuliers/vosdroits/F13723
  const d = dossier();
  d.clause = { premiereRevision:null,reference:null };
  d.debut = "2025-07-20";
  d.echeance = d.aujourdhui = "2026-07-20";
  d.loyerHcCentimes = 60000;
  d.indices = [
    { ...indice(2025,14577),trimestre:3,publieLe:"2025-10-15" },
    { ...indice(2026,14837),publieLe:"2026-07-10" },
    { ...indice(2025,14668),publieLe:"2025-07-11" },
    { ...indice(2025,10000),trimestre:1,publieLe:"2025-04-15" },
  ];
  expect(proposerRevision(acces,d)).toMatchObject({ propositionCentimes:60691, initial:d.indices[2] });
});

test("date prévue différente de l'anniversaire, une année sautée sans rattrapage", () => {
  const d = dossier();
  d.clause = { premiereRevision:"2026-09-10",reference:{ trimestre:2,annee:2025 } };
  d.echeance = d.aujourdhui = "2027-09-10";
  d.indices = [...d.indices,indice(2027,10400)];
  expect(proposerRevision(acces,d)).toMatchObject({
    propositionCentimes:80777, dateLimite:"2028-09-09", precedent:indice(2026,10300), nouveau:indice(2027,10400),
  });
  refuser({ ...d,echeance:"2027-08-01" });
});

test("date exacte, veille de l'échéance suivante, délai dépassé et demande déjà appliquée", () => {
  const d = dossier();
  refuser({ ...d,aujourdhui:"2026-07-31" });
  expect(proposerRevision(acces,{ ...d,aujourdhui:d.echeance }).etat).toBe("proposition");
  expect(proposerRevision(acces,{ ...d,aujourdhui:"2027-07-31" }).etat).toBe("proposition");
  refuser({ ...d,aujourdhui:"2027-08-01" },/dépassé/);
  refuser({ ...d,derniereEcheanceAppliquee:d.echeance },/déjà/);
  refuser({ ...d,derniereEcheanceAppliquee:"2026-07-31" },/Historique/);
  refuser({ ...d,etat:"termine" });
  refuser({ ...d,regime:"hors_perimetre" });
});

test("la décision d'arrondi se fait au centime final", () => {
  const d = { ...dossier(),loyerHcCentimes:80050,indices:[indice(2025,10000),indice(2026,10100)] };
  expect(proposerRevision(acces,d)).toMatchObject({ propositionCentimes:80851 });
});

test.each([
  ["corse","010760507"], ["outreMer73","010760509"],
] as const)("série territoriale de %s, sans repli sur la série nationale", (territoire,serie) => {
  const d = { ...dossier(),territoire };
  refuser(d,/Série/);
  d.indices = [...d.indices,indice(2025,11500,serie),indice(2026,11730,serie)];
  expect(proposerRevision(acces,d)).toMatchObject({
    propositionCentimes:81600, source:"https://www.insee.fr/fr/statistiques/serie/" + serie,
  });
});

test.each(["F","G"] as const)("classe %s, signature ou reconduction sous gel", dpe => {
  const d = dossier();
  refuser({ ...d,dpe },/gelée/);
  refuser({ ...d,dpe,territoire:"outreMer73" },/gelée/);
  const ancien = { ...d,dpe,signeLe:"2021-07-20",debut:"2021-08-01",
    indices:[indice(2021,9800),...d.indices],clause:{ premiereRevision:null,reference:null } };
  refuser({ ...ancien,dernierContrat:"2022-08-24" },/gelée/);
  refuser({ ...ancien,territoire:"outreMer73",dernierContrat:"2024-07-01" },/gelée/);
  refuser({ ...ancien,dernierContrat:null },/reconduction/);
});

test.each([
  [indice(2026,10300)],
  [indice(2025,10000), indice(2026,10300,"010760507")],
  [indice(2025,10000), indice(2026,10300), indice(2026,10301)],
  [indice(2025,10000), { ...indice(2026,10300),trimestre:1 }],
  [indice(2025,10000), indice(2027,10300)],
  [indice(2025,10000), { ...indice(2026,10300),publieLe:"2026-08-06" }],
  [indice(2025,10000), { ...indice(2026,10300),publieLe:"2026-03-01" }],
  [indice(2025,0), indice(2026,10300)],
  [indice(2025,10000), indice(2026,10300.5)],
  [indice(2025,10000), indice(2026,13000)],
].map(indices => ({ indices })))("refus d'un historique incohérent n° %#", ({ indices }) => {
  refuser({ ...dossier(),indices:indices as Indice[] },/Série/);
});

test("informations insuffisantes", () => {
  const d = dossier();
  refuser({ ...d,dpe:null });
  refuser({ ...d,territoire:null });
  refuser({ ...d,clause:{ premiereRevision:null,reference:null },indices:[] },/Série/);
  expect(() => proposerRevision(acces,{ ...d,loyerHcCentimes:0 })).toThrow("Loyer");
  expect(() => proposerRevision(acces,{ ...d,aujourdhui:"2026-02-29" })).toThrow("Date civile");
});

test("R4, ni locataire ni garant ni bailleur d'un autre bail", () => {
  const d = dossier();
  expect(() => proposerRevision(null,d)).toThrow("Accès refusé");
  for (const role of ["locataire","garant"] as const) {
    expect(() => proposerRevision({
      ...acces,lien:{ ...acces.lien,role },adhesion:{ ...acces.adhesion,role },
    },d)).toThrow("Accès refusé");
  }
  expect(() => proposerRevision(acces,{ ...d,bailId:"b2" })).toThrow("Accès refusé");
  expect(() => proposerRevision(acces,{ ...d,organisationId:"autre",clause:null })).toThrow("Accès refusé");
});
