import { randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { assemblerSci, lireControlesSci } from "@/socle/controle-sci";

const { acces } = vi.hoisted(() => ({ acces: vi.fn() }));
vi.mock("@/lib/espace", () => ({ verifierAccesEspace: acces }));

const org = randomUUID(), lot = randomUUID(), sci = randomUUID(), id = randomUUID();
const ref = { organization_id:org, evenement_id:randomUUID(), type:"ecriture.creee", piece_id:id, lot_id:lot };
const loyer = {
  organization_id:org, id, lot_id:lot, bail_id:randomUUID(), encaissement_id:randomUUID(),
  date_imputation:"2024-06-30", categorie:"loyer", sens:"recette" as const, contre_ecriture_de:null, centimes:"57025.00",
};
const inverse = { ...loyer, id:randomUUID(), encaissement_id:null, sens:"depense" as const,
  contre_ecriture_de:id, date_imputation:"2024-07-01" };
const titulaire = { organization_id:org, id:sci, nom:"Les Mouettes", qualite:"sci_familiale" };
const detention = { organization_id:org, id:randomUUID(), person_id:sci, lot_id:lot,
  date_debut:"2023-01-01", date_fin:null, quote_part:"100.00", person:titulaire };
const an = (debut: number) => ({ organisationId:org, sciId:sci, id:randomUUID(),
  debut:debut + "-07-01", fin:(debut+1) + "-06-30" });

test("deux exercices décalés et annulation reçue en premier", () => {
  const { totaux, aVerifier } = assemblerSci(org,[ref],[inverse,loyer],[detention],[an(2023),an(2024)]);
  expect(totaux.map(t => [t.nom,t.debut,t.soldeCentimes])).toEqual([
    ["Les Mouettes","2024-07-01",-57025],["Les Mouettes","2023-07-01",57025],
  ]);
  expect(aVerifier).toEqual([]);
});

test("une moitié hors exercice retire la paire entière, sans inventer de solde", () => {
  for (const [annee, ecritureId] of [[2023,inverse.id],[2024,id]] as const) {
    expect(assemblerSci(org,[ref],[loyer,inverse],[detention],[an(annee)])).toEqual({
      totaux:[], aVerifier:[{ ecritureId, motif:"exercice" }],
    });
  }
  expect(assemblerSci(org,[ref],[loyer],[{...detention,person:{...titulaire,qualite:null}}],[]))
    .toEqual({ totaux:[], aVerifier:[{ ecritureId:id, motif:"détention" }] });
});

test("une référence absente, orpheline, étrangère ou contradictoire empêche un total partiel", () => {
  for (const refs of [[],[ref,ref],[{ ...ref, organization_id:randomUUID() }],[{ ...ref, lot_id:randomUUID() }],
    [{ ...ref, type:"bail.signe" }],[{ ...ref, piece_id:randomUUID() }]]) {
    expect(() => assemblerSci(org,refs,[loyer],[detention],[])).toThrow();
  }
  expect(() => assemblerSci(org,[ref],[],[detention],[])).toThrow("incomplet");
  expect(() => assemblerSci(org,[ref],[{ ...loyer, organization_id:randomUUID() }],[detention],[])).toThrow("Accès");
  expect(() => assemblerSci(org,[ref],[loyer],[{ ...detention, person:{...titulaire,organization_id:randomUUID()} }],[]))
    .toThrow("Détention");
});

test("refus d'un inverse antérieur au loyer ou sans preuve de l'annulation", () => {
  for (const erreur of [{ date_imputation:"2024-06-29" },{ sens:"recette" as const },{ encaissement_id:randomUUID() },
    { bail_id:randomUUID() },{ contre_ecriture_de:randomUUID() },{ centimes:"570.25" },{ categorie:"autre" }]) {
    expect(() => assemblerSci(org,[ref],[loyer,{...inverse,...erreur}],[detention],[])).toThrow();
  }
  expect(() => assemblerSci(org,[ref],[loyer,inverse,inverse],[detention],[])).toThrow("double");
});

const autorise = { role:"proprietaire_direct", estProprietaire:true, traverseeLectureSeule:false };
test("le serveur refuse les autres rôles et la traversée avant la première lecture", async () => {
  const from = vi.fn();
  for (const refus of [{ estProprietaire:false },{ role:"locataire" },{ traverseeLectureSeule:true }]) {
    acces.mockResolvedValueOnce({ ...autorise,...refus,supabase:{from} });
    await expect(lireControlesSci(org)).rejects.toThrow("Accès refusé.");
  }
  expect(from).not.toHaveBeenCalled();
});

test("le serveur filtre l'organisation, lit chaque page et refuse une réponse sans compte", async () => {
  const tables: Record<string, unknown[]> = { sci_references:[ref], fiscal_controles_livre:[loyer,inverse],
    detentions:[detention], compta_exercices:[an(2023),an(2024)] };
  let panne = "";
  function from(table: string) {
    let filtre = false;
    return {
      select(_: string, options: object) { expect(options).toEqual({count:"exact"}); return this; },
      eq(champ: string, valeur: string) {
        if (champ === "organization_id" && valeur === org) filtre = true;
        return this;
      },
      not() { return this; },
      order() { return this; },
      async range(debut: number) {
        expect(filtre).toBe(true);
        const lignes = tables[table];
        return { data:lignes.slice(debut,debut+1), count:panne === table ? null : lignes.length, error:null };
      },
    };
  }
  acces.mockResolvedValue({ ...autorise,supabase:{from} });
  expect((await lireControlesSci(org)).totaux.map(t => t.soldeCentimes)).toEqual([-57025,57025]);
  for (panne of Object.keys(tables)) await expect(lireControlesSci(org)).rejects.toThrow("incomplète");
});
