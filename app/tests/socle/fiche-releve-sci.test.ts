import { randomUUID } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { ControleSci } from "@/socle/controle-loyers";
import { lireControlesSci } from "@/socle/controle-sci";
import { verifierAccesEspace } from "@/lib/espace";
import { lireSociete2072C } from "@/lib/fiscal-2072/lecture-complete";
import { rendrePdf } from "@/lib/documents/rendu";
import { ANNEE_2072_C } from "@/lib/fiscal-2072/complete";
import Page from "@/app/agence/[orgId]/comptabilite/fiscal/fiche-sci-complete/page";
import { POST } from "@/app/agence/[orgId]/comptabilite/fiscal/fiche-sci-complete/pdf/route";

vi.mock("@/socle/controle-sci", () => ({ lireControlesSci: vi.fn() }));
vi.mock("@/lib/espace", () => ({ verifierAccesEspace: vi.fn() }));
vi.mock("@/lib/fiscal-2072/lecture-complete", () => ({
  lireSociete2072C: vi.fn(), proposerFoncier2072C: vi.fn(async () => []),
}));
vi.mock("@/lib/documents/rendu", () => ({ rendrePdf: vi.fn(async () => Buffer.from("fictif")) }));

const orgId = randomUUID(), entite = randomUUID(), registre = randomUUID();
const exercice = { sciId:entite, nom:"SCI des Lilas", debut:"2024-07-01", fin:"2025-06-30", exerciceId:randomUUID(),
  recettesCentimes:105070, annulationsCentimes:9070, soldeCentimes:96000 };
const params = Promise.resolve({orgId});
const ligne = { id:registre, organization_id:orgId, person_id:entite, annee:ANNEE_2072_C, version:2, total_parts:100,
  associes:[{ nom:"Jo Exemple",parts:60 },{ nom:"Kim Exemple",parts:40 }] };

test("les loyers séparent les SCI, annoncent les totaux incomplets et ne révèlent aucune clé", async () => {
  const lire = vi.mocked(lireControlesSci);
  lire.mockResolvedValueOnce({ totaux:[exercice, { ...exercice, sciId:randomUUID(), nom:"SCI des Pins",
    debut:"2025-01-01", fin:"2025-12-31", exerciceId:null }],
    aVerifier: [{ ecritureId:"prive",motif:"détention" },{ ecritureId:"prive",motif:"exercice" }] });
  const afficher = async () => renderToStaticMarkup(await ControleSci({orgId, base:"/espace"})).replace(/\s/g," ");
  const html = await afficher();
  for (const texte of ["SCI des Lilas","SCI des Pins","Exercice du 01/07/2024 au 30/06/2025","Année civile 2025",
    "1 050,70 €","90,70 €","960,00 €","totaux sont incomplets","détenait","dates des exercices"]) {
    expect(html).toContain(texte);
  }
  expect(html).not.toContain(entite);
  expect(html).not.toMatch(/prive|null|undefined|NaN|centimes/);
  lire.mockResolvedValueOnce({ totaux:[],aVerifier:[] });
  expect(await afficher()).toContain("Aucun loyer rattaché");
  lire.mockRejectedValueOnce(new Error("prive"));
  lire.mockResolvedValueOnce({ totaux:[{...exercice,nom:""}],aVerifier:[] });
  for (const sortie of [await afficher(),await afficher()]) {
    expect(sortie).toContain("Réessayer");
    expect(sortie).not.toMatch(/prive|Aucun loyer|960,00/);
  }
});

function espace(simple: object | null, detail: object | null = null, panne = "", traverser = false) {
  function from(table: string) {
    const filtres: Record<string, unknown> = {};
    return {
      select() { return this; },
      eq(k: string, v: unknown) { filtres[k] = v; return this; },
      order(k: string, options: object) {
        expect([k,options]).toEqual(["version",{ascending:false}]);
        return this;
      },
      limit(n: number) { expect(n).toBe(1); return this; },
      async maybeSingle() {
        expect(filtres).toEqual({ organization_id:orgId, person_id:entite, annee:ANNEE_2072_C });
        return { data:table === "sci_droits_exercices" ? detail : simple, error:table === panne ? {} : null };
      },
    };
  }
  vi.mocked(verifierAccesEspace).mockResolvedValue({
    role:"proprietaire_direct", estProprietaire:true, traverseeLectureSeule:traverser, supabase:{from},
  } as unknown as Awaited<ReturnType<typeof verifierAccesEspace>>);
  vi.mocked(lireSociete2072C).mockResolvedValue({ nom:"SCI des Lilas", lots:new Set() });
}

async function afficherFiche() {
  return renderToStaticMarkup(await Page({params,searchParams:Promise.resolve({entite})}));
}

function pdf(reference: string | null, modifications: Record<string,string> = {}) {
  const f = new FormData();
  for (const [k,v] of Object.entries({
    entite, references:"Actes fictifs", confirme:"oui", capital:"100", nombreBiens:"1", nombreAssocies:"2",
    "bien-0":"Logement", "adresse-0":"Rue de la paix", "associe-0":"Jo Exemple", "associe-1":"Kim Exemple",
    "pleine-0":"60", "pleine-1":"40", "regime-0":"foncier","regime-1":"foncier", ...modifications,
  })) f.set(k,v);
  if (reference) f.set("registre",reference);
  return POST(new Request("http://localhost/fiche", {method:"POST",headers:{origin:"http://localhost"},body:f}),{params});
}

test("la dernière répartition est reprise et relue au dépôt, même si les montants se compensent", async () => {
  espace(ligne);
  const html = await afficherFiche();
  expect(html).toContain("Parts reprises");
  expect(html).toContain("Jo Exemple");
  expect(html).not.toContain("Ajouter un associé");
  expect((await pdf(registre)).status).toBe(200);
  vi.mocked(rendrePdf).mockClear();
  expect((await pdf(null)).status).toBe(409);
  expect((await pdf(registre,{ "pleine-0":"50","pleine-1":"50" })).status).toBe(409);
  espace({...ligne,id:randomUUID(),version:3});
  expect((await pdf(registre)).status).toBe(409);
  espace(null);
  expect((await pdf(registre)).status).toBe(409);
  expect(rendrePdf).not.toHaveBeenCalled();
  expect((await pdf(null)).status).toBe(200);
});

test("le capital peut arriver en texte entier, jamais arrondi ni tronqué", async () => {
  espace({ ...ligne, total_parts:"100" });
  expect((await pdf(registre)).status).toBe(200);
  for (const valeur of ["100.5","100.0","1e2","100 ","1000000000",null]) {
    espace({ ...ligne, total_parts:valeur });
    expect((await pdf(registre)).status).toBe(409);
  }
});

test("une lecture en panne ou une incohérence ne rétablit jamais la saisie manuelle", async () => {
  vi.mocked(rendrePdf).mockClear();
  for (const table of ["sci_droits_exercices","sci_associes_exercices"]) {
    espace(ligne,null,table);
    expect(await afficherFiche()).toContain("Réessayer");
    expect((await pdf(registre)).status).toBe(503);
  }
  espace(ligne, { ...ligne, total_parts:101, cessions:[], demembrements:[] });
  const html = await afficherFiche();
  expect(html).toContain("Vérifier les parts des associés");
  expect(html).not.toContain("<form");
  expect((await pdf(registre)).status).toBe(409);
  expect(rendrePdf).not.toHaveBeenCalled();
});

test("un autre exercice, une autre société, un autre espace ou la supervision sont refusés", async () => {
  vi.mocked(rendrePdf).mockClear();
  for (const autre of [{annee:ANNEE_2072_C-1},{person_id:randomUUID()},{organization_id:randomUUID()}]) {
    espace({...ligne,...autre});
    expect((await pdf(null)).status).toBe(503);
  }
  espace(ligne,null,"",true);
  expect((await pdf(registre)).status).toBe(403);
  espace(ligne);
  vi.mocked(lireSociete2072C).mockResolvedValueOnce(null);
  expect((await pdf(registre)).status).toBe(404);
  expect(rendrePdf).not.toHaveBeenCalled();
});
