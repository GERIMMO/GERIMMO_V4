import { beforeEach, describe, expect, it, vi } from "vitest";

type PersonneEnregistree = { id: string; nom: string; prenom: string | null; email: string };
const banc = vi.hoisted(() => ({
  personnes: [] as PersonneEnregistree[],
  totalDetenu: 80,
  erreurCreation: null as { message: string } | null,
  creerPersonne: vi.fn(),
  creerDetention: vi.fn(),
  revalider: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: banc.revalider }));
vi.mock("@/lib/ged-depot", () => ({ deposerFichierGed: vi.fn() }));
vi.mock("@/lib/ged-acces", () => ({
  verifierGerant: async () => ({
    user: { id: "gerant-test" },
    supabase: {
      from: (table: string) => {
        let emailRecherche = "";
        const requete = {
          select: () => requete,
          eq: () => requete,
          ilike: (_colonne: string, email: string) => {
            emailRecherche = email;
            return requete;
          },
          is: async () => ({ data: banc.personnes.filter((p) => p.email === emailRecherche), error: null }),
          insert: (valeurs: Record<string, unknown>) => {
            if (table === "persons") {
              return {
                select: () => ({
                  single: async () => {
                    banc.creerPersonne(valeurs);
                    if (banc.erreurCreation) return { data: null, error: banc.erreurCreation };
                    const personne: PersonneEnregistree = {
                      id: `personne-creee-${banc.personnes.length + 1}`,
                      nom: String(valeurs.nom),
                      prenom: valeurs.prenom === null ? null : String(valeurs.prenom),
                      email: String(valeurs.email),
                    };
                    banc.personnes.push(personne);
                    return { data: { id: personne.id, nom: personne.nom, prenom: personne.prenom }, error: null };
                  },
                }),
              };
            }
            banc.creerDetention(valeurs);
            if (banc.totalDetenu + Number(valeurs.quote_part) > 100) {
              return Promise.resolve({ error: { message: "La somme des quote-parts actives dépasserait 100 %" } });
            }
            banc.totalDetenu += Number(valeurs.quote_part);
            return Promise.resolve({ error: null });
          },
        };
        return requete;
      },
    },
  }),
}));

import { ajouterDetention } from "@/app/actions/parc";

beforeEach(() => {
  vi.clearAllMocks();
  banc.personnes = [];
  banc.totalDetenu = 80;
  banc.erreurCreation = null;
});

function nouvellePersonne() {
  const saisie = new FormData();
  saisie.set("person_id", "nouvelle");
  saisie.set("nouveau_nom", "Martin");
  saisie.set("nouveau_prenom", "Camille");
  saisie.set("nouveau_email", "camille@recette.test");
  saisie.set("nouveau_date_naissance", "1988-03-12");
  saisie.set("nouveau_commune_naissance", "Lyon");
  saisie.set("nouveau_adresse", "12 rue des Tests");
  saisie.set("nouveau_code_postal", "69003");
  saisie.set("nouveau_ville", "Lyon");
  saisie.set("quote_part", "50");
  saisie.set("date_debut", "2026-07-01");
  return saisie;
}

const enregistrer = (saisie: FormData) => ajouterDetention("org-test", "bien-test", "lot-test", {}, saisie);

describe("Détention refusée : reprendre la fiche effectivement créée", () => {
  it("après 80 % + 50 % refusés, reprend à 20 % avec la même fiche et la même date", async () => {
    const premier = await enregistrer(nouvellePersonne());
    expect(premier.erreur).toContain("La fiche propriétaire a été créée");
    expect(premier.succes).toBeUndefined();
    expect(premier.personneCreee).toEqual({ id: "personne-creee-1", nom: "Martin", prenom: "Camille" });
    expect(premier.valeurs).toMatchObject({
      person_id: "personne-creee-1", quote_part: "50", date_debut: "2026-07-01",
    });
    expect(banc.totalDetenu).toBe(80);

    const reprise = new FormData();
    Object.entries(premier.valeurs!).forEach(([cle, valeur]) => reprise.set(cle, valeur));
    reprise.set("quote_part", "20");
    const second = await enregistrer(reprise);

    expect(second.succes).toBe("Détention enregistrée.");
    expect(banc.creerPersonne).toHaveBeenCalledOnce();
    expect(banc.personnes).toHaveLength(1);
    expect(banc.creerDetention).toHaveBeenLastCalledWith({
      lot_id: "lot-test", organization_id: "org-test", person_id: "personne-creee-1",
      quote_part: 20, date_debut: "2026-07-01",
    });
    expect(banc.totalDetenu).toBe(100);
  });

  it("rafraîchit les fiches et la liste même si la détention est refusée", async () => {
    await enregistrer(nouvellePersonne());
    expect(banc.revalider).toHaveBeenCalledWith("/agence/org-test/personnes");
    expect(banc.revalider).toHaveBeenCalledWith("/agence/org-test/personnes/personne-creee-1");
    expect(banc.revalider).toHaveBeenCalledWith("/agence/org-test/parc/bien-test/lots/lot-test");
  });

  it("ne prétend pas avoir créé une fiche quand sa création échoue", async () => {
    banc.erreurCreation = { message: "Création refusée" };
    const resultat = await enregistrer(nouvellePersonne());
    expect(resultat.erreur).toBeTruthy();
    expect(resultat.personneCreee).toBeUndefined();
    expect(resultat.valeurs?.person_id).toBe("nouvelle");
    expect(banc.personnes).toHaveLength(0);
    expect(banc.creerDetention).not.toHaveBeenCalled();
  });

  it("ne choisit jamais une autre fiche uniquement parce que son email correspond", async () => {
    banc.personnes = [{ id: "autre-fiche", nom: "Autre", prenom: "Identité", email: "camille@recette.test" }];
    const resultat = await enregistrer(nouvellePersonne());
    expect(resultat.erreur).toContain("choisissez la personne existante");
    expect(resultat.personneCreee).toBeUndefined();
    expect(resultat.valeurs?.person_id).toBe("nouvelle");
    expect(banc.creerPersonne).not.toHaveBeenCalled();
    expect(banc.creerDetention).not.toHaveBeenCalled();
  });

  it("FL-04 : une SCI familiale sans prénom garde la qualité choisie, jamais « Personne morale » par défaut", async () => {
    banc.totalDetenu = 0;
    const saisie = nouvellePersonne();
    saisie.set("nouveau_nom", "SCI familiale Roux");
    saisie.set("nouveau_prenom", "");
    saisie.set("nouveau_date_naissance", "");
    saisie.set("nouveau_commune_naissance", "");
    saisie.set("nouveau_qualite", "SCI familiale");
    saisie.set("nouveau_siren", "012 345 674");
    expect((await enregistrer(saisie)).succes).toBe("Détention enregistrée.");
    expect(banc.creerPersonne).toHaveBeenCalledWith(expect.objectContaining({
      nom: "SCI familiale Roux", prenom: null, qualite: "SCI familiale", siren: "012345674",
    }));
  });

  it("refuse une clé SIREN incorrecte avant de créer la SCI ou sa détention", async () => {
    const saisie = nouvellePersonne();
    saisie.set("nouveau_prenom", "");
    saisie.set("nouveau_qualite", "SCI");
    saisie.set("nouveau_siren", "012 345 678");
    expect((await enregistrer(saisie)).erreur).toBe("La clé de contrôle de ce SIREN est incorrecte.");
    expect(banc.creerPersonne).not.toHaveBeenCalled();
    expect(banc.creerDetention).not.toHaveBeenCalled();
  });

  it("FL-04 : sans prénom ni qualité choisie, la fiche n'est pas créée", async () => {
    const saisie = nouvellePersonne();
    saisie.set("nouveau_prenom", "");
    const resultat = await enregistrer(saisie);
    expect(resultat.erreur).toContain("qualité");
    expect(resultat.valeurs?.nouveau_nom).toBe("Martin");
    expect(banc.creerPersonne).not.toHaveBeenCalled();
    expect(banc.creerDetention).not.toHaveBeenCalled();
  });

  it("FL-04 : une personne physique exige son prénom ; une qualité inconnue est refusée", async () => {
    const sansPrenom = nouvellePersonne();
    sansPrenom.set("nouveau_prenom", "");
    sansPrenom.set("nouveau_qualite", "Personne physique");
    expect((await enregistrer(sansPrenom)).erreur).toContain("prénom");
    const inconnue = nouvellePersonne();
    inconnue.set("nouveau_qualite", "Association de fait");
    expect((await enregistrer(inconnue)).erreur).toContain("Qualité inconnue");
    expect(banc.creerPersonne).not.toHaveBeenCalled();
  });

  it("FL-04 : une fiche avec prénom reste une personne physique quand la qualité n'est pas transmise", async () => {
    banc.totalDetenu = 0;
    expect((await enregistrer(nouvellePersonne())).succes).toBe("Détention enregistrée.");
    expect(banc.creerPersonne).toHaveBeenCalledWith(expect.objectContaining({ prenom: "Camille", qualite: "Personne physique" }));
  });

  it("une détention refusée pour une fiche existante n'annonce aucune création", async () => {
    const saisie = nouvellePersonne();
    saisie.set("person_id", "personne-existante");
    const resultat = await enregistrer(saisie);
    expect(resultat.erreur).toContain("quote-parts");
    expect(resultat.personneCreee).toBeUndefined();
    expect(resultat.valeurs?.person_id).toBe("personne-existante");
    expect(banc.creerPersonne).not.toHaveBeenCalled();
  });
});
