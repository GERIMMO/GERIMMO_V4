/**
 * PA-PROFIL-03 (audit Codex du 02/12/2026) — LES AVANTAGES DE PARRAINAGE AFFICHÉS DANS UN ESPACE SONT LES SIENS.
 *
 * Constat (code) : le profil lisait `avantages_parrainage` sans filtre d'organisation. La RLS rend les lignes de TOUTES
 * les organisations où le compte est gérant (`org_ids_avec_roles`), et toutes les lignes à la supervision
 * (`is_super_admin()`). Un même compte peut être membre de plusieurs espaces (seuls deux espaces « propriétaire direct »
 * actifs sont exclus) : propriétaire de son espace ET agent d'une agence, par exemple.
 *
 * Établi ici sur la base locale, par la vraie politique : le propriétaire de B, aussi agent de l'agence A, voyait dans
 * SON profil l'avoir de parrainage de l'agence A et le comptait dans ses récompenses ; la supervision, consultant le
 * profil de B, y voyait les avantages de tous les espaces. Attendu : seuls ceux de B, et un échec de lecture qui se
 * distingue de « aucun avantage ».
 *
 * La page est rendue avec un client hybride : `avantages_parrainage` est lu sur la base locale sous l'identité du compte
 * (banc `audit-gestes-parc-banc.test.ts`, RLS réelle) ; le reste est simulé. Nécessite SUPABASE_DB_URL pour la première
 * partie ; la seconde (échec de lecture) tourne sans base.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { annuler, clientDeSession, creer, creerCompte, creerEspace, debuter, fermerBanc, lire, ouvrirBanc, seConnecter, urlBase } from "./audit-gestes-parc-banc.test";

const etat = vi.hoisted(() => ({
  role: "proprietaire_direct",
  estProprietaire: true,
  traversee: false,
  parrainages: [] as Record<string, unknown>[],
  /** null : lecture sur la base locale ; sinon, réponse simulée de `avantages_parrainage`. */
  avantages: null as null | { data: unknown; error: unknown },
}));
vi.mock("@/lib/documents/modeles/communs", () => ({ signatureOrganisation: async () => null }));
vi.mock("@/app/agence/[orgId]/profil/formulaire-profil", () => ({ FormulaireProfilOrganisation: () => null }));
vi.mock("@/app/agence/[orgId]/profil/formulaire-signature", () => ({ FormulaireSignature: () => null }));
vi.mock("@/app/agence/[orgId]/profil/bouton-copier-lien", () => ({ BoutonsLienParrainage: () => null }));
vi.mock("@/lib/espace", () => ({
  verifierAccesEspace: async () => {
    const stub = (reponse: { data: unknown; error: unknown }) => {
      const q: Record<string, unknown> = {};
      for (const m of ["select", "eq", "in", "or", "order", "limit"]) q[m] = () => q;
      q.maybeSingle = async () => reponse;
      q.then = (suite: (r: unknown) => unknown) => Promise.resolve(reponse).then(suite);
      return q;
    };
    const supabase = {
      from: (table: string) => {
        if (table === "avantages_parrainage") return etat.avantages ? stub(etat.avantages) : clientDeSession().from(table);
        if (table === "organizations") return stub({ data: { name: "Espace fictif B", address_line1: "1 rue", city: "Lyon", email_contact: "b@exemple.invalid", code_parrainage: "CODEB" }, error: null });
        if (table === "parrainages") return stub({ data: etat.parrainages, error: null });
        throw new Error(`table inattendue : ${table}`);
      },
      rpc: async () => ({ data: null, error: null }),
    };
    return { supabase, role: etat.role, estProprietaire: etat.estProprietaire, traverseeLectureSeule: etat.traversee };
  },
}));

import PageProfil from "@/app/agence/[orgId]/profil/page";

const texte = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/\s+/g, " ");
const rendre = async (orgId: string) =>
  texte(renderToStaticMarkup(await PageProfil({ params: Promise.resolve({ orgId }), searchParams: Promise.resolve({}) } as never) ?? createElement("div")));

describe.skipIf(!urlBase)("PA-PROFIL-03 : un compte membre de deux espaces, la RLS réelle", () => {
  let agenceA: string, espaceB: string, compte: string, filleulDeB: string;

  beforeAll(ouvrirBanc);
  afterAll(fermerBanc);
  beforeEach(async () => {
    await debuter();
    // B : l'espace du propriétaire direct. Le même compte est aussi agent de l'agence A (adhésions ordinaires).
    ({ org: espaceB, gerant: compte } = await creerEspace("proprietaire_direct", "Espace fictif B"));
    ({ org: agenceA } = await creerEspace("admin_agence", "Agence fictive A"));
    await lire("insert into public.memberships(account_id,organization_id,role) values($1,$2,'agent') returning id", [compte, agenceA]);
    // A a converti un filleul : un avoir de 49,00 € l'attend. B a un filleul, pas encore converti.
    const filleulDeA = await creer("insert into public.organizations(name,type,status) values('Filleul fictif de A','agence','active') returning id");
    filleulDeB = await creer("insert into public.organizations(name,type,status) values('Filleul fictif de B','agence','essai') returning id");
    const parrainageA = await creer("insert into public.parrainages(parrain_organization_id,filleul_organization_id,code) values($1,$2,'CODEA') returning id", [agenceA, filleulDeA]);
    await lire("insert into public.avantages_parrainage(parrainage_id,beneficiaire_organization_id,nature,montant_cents,etat) values($1,$2,'avoir_parrain',4900,'a_appliquer') returning id", [parrainageA, agenceA]);
    etat.parrainages = [{ parrain_organization_id: espaceB, filleul_organization_id: filleulDeB, parrain: null }];
    etat.avantages = null;
    Object.assign(etat, { role: "proprietaire_direct", estProprietaire: true, traversee: false });
  });
  afterEach(annuler);

  it("la politique rend bien au compte l'avantage de l'agence A (le risque est réel, sans filtre)", async () => {
    seConnecter(compte);
    const { data } = await clientDeSession().from("avantages_parrainage").select("beneficiaire_organization_id, montant_cents");
    expect(data).toEqual([{ beneficiaire_organization_id: agenceA, montant_cents: 4900 }]);
  });

  it("le profil de B n'affiche ni ne compte l'avoir de l'agence A", async () => {
    seConnecter(compte);
    const page = await rendre(espaceB);
    expect(page).not.toContain("49,00");
    expect(page).not.toContain("Un mois offert");
    expect(page).toContain("Récompenses : 0 obtenue · 0 en cours · 1 filleul pas encore converti");
  });

  it("le profil de A montre bien son avoir (lu sous la RLS réelle du compte, affiché à l'administrateur)", async () => {
    // Décision du dirigeant (10/12) : le volet Parrainage est caché à l'agent. La lecture reste celle du compte (agent
    // de A, RLS réelle) ; c'est l'affichage qui est rendu comme chez l'administrateur de l'agence.
    seConnecter(compte);
    Object.assign(etat, { role: "admin_agence", estProprietaire: false });
    etat.parrainages = [];
    expect(await rendre(agenceA)).toContain("Un mois offert — 49,00 € déduits de votre prochaine facture");
  });

  it("la supervision qui consulte le profil de B n'y voit pas les avantages des autres espaces", async () => {
    const superviseur = await creerCompte("superviseur");
    await lire("insert into public.memberships(account_id, organization_id, role) values ($1, null, 'super_admin') returning id", [superviseur]);
    seConnecter(superviseur);
    expect((await clientDeSession().rpc("is_super_admin")).data).toBe(true);
    Object.assign(etat, { traversee: true });
    const page = await rendre(espaceB);
    expect(page).not.toContain("49,00");
    expect(page).toContain("0 en cours");
  });
});

describe("PA-PROFIL-03 : une lecture des avantages en échec n'est pas « aucun avantage »", () => {
  beforeEach(() => {
    Object.assign(etat, { role: "proprietaire_direct", estProprietaire: true, traversee: false });
    etat.parrainages = [{ parrain_organization_id: "espace-b", filleul_organization_id: "filleul-b", parrain: null }];
  });

  it("le profil dit que le suivi est illisible, sans afficher de compteurs à zéro", async () => {
    etat.avantages = { data: null, error: { message: "lecture indisponible" } };
    const page = await rendre("espace-b");
    expect(page).toContain("Le suivi des récompenses n’a pas pu être lu");
    expect(page).not.toContain("Récompenses : 0 obtenue");
  });

  it("témoin : lecture réussie et vide, les compteurs s'affichent", async () => {
    etat.avantages = { data: [], error: null };
    expect(await rendre("espace-b")).toContain("Récompenses : 0 obtenue · 0 en cours · 1 filleul pas encore converti");
  });
});

describe("Décision du dirigeant (10/12) : « cache le \"parrainage\" » à l'agent", () => {
  beforeEach(() => {
    etat.avantages = { data: [], error: null };
    etat.parrainages = [{ parrain_organization_id: "agence-a", filleul_organization_id: "filleul-a", parrain: null }];
  });

  it("l'agent ne voit plus le volet Parrainage du profil de l'agence", async () => {
    Object.assign(etat, { role: "agent", estProprietaire: false, traversee: false });
    const page = await rendre("agence-a");
    expect(page).not.toContain("Parrainage");
    expect(page).not.toContain("Récompenses");
    expect(page).not.toContain("CODEB");
  });

  it("témoin : l'administrateur de l'agence le garde", async () => {
    Object.assign(etat, { role: "admin_agence", estProprietaire: false, traversee: false });
    const page = await rendre("agence-a");
    expect(page).toContain("Parrainage — 1 filleul");
    expect(page).toContain("CODEB");
  });
});
