/**
 * « Mes demandes » d'un ANCIEN locataire — audit « concurrent hostile » du 01/12/2026, constat 3.
 *
 * Constat : une personne qui a quitté le logement (bail terminé, ou départ d'une colocation qui continue) lisait sur
 * « Mes demandes » : « Rien en cours. Un problème dans le logement ? Signalez-le… » puis « Le signalement s'ouvrira dès
 * que votre bail sera actif, c'est-à-dire une fois le contrat signé déposé par votre gestionnaire » — le texte d'un bail
 * en préparation. Rien ne s'ouvrira : elle n'habite plus là.
 *
 * Attendu : une branche propre au logement quitté, lue comme l'accueil (`departIndividuel`, `historique`, `enAttente`) :
 * l'historique des demandes reste consultable, on ne peut plus en ouvrir pour ce logement, et le contact approprié
 * (l'agence de gestion ou le bailleur) est donné. Témoin : le bail en préparation garde son texte.
 * Sans base : la session et les lectures sont des doublures.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ORG = "11111111-1111-4111-8111-111111111111";
const banc = vi.hoisted(() => ({
  donnees: {} as Record<string, unknown>,
  erreurs: {} as Record<string, string>,
  adhesionActive: true,
  agence: true,
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw Object.assign(new Error("NEXT_REDIRECT"), { url }); },
  notFound: () => { throw new Error("NEXT_NOT_FOUND"); },
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/components/echanges-intervention", () => ({ EchangesIntervention: () => createElement("section", null, "Discussion") }));
vi.mock("@/app/locataire/[orgId]/identite-contact", () => ({
  lireIdentiteContact: async () => banc.agence
    ? { nom: "Agence des Lilas", titre: "Mon gestionnaire", agence: true }
    : { nom: "Claire Moreau", titre: "Mon bailleur", agence: false },
}));

function client() {
  const table = () => {
    const resultat = { data: [], error: null, count: 0 };
    const q: Record<string, unknown> = {};
    for (const op of ["select", "eq", "is", "like", "in", "order", "limit", "range", "contains"]) q[op] = () => q;
    q.maybeSingle = async () => ({ data: null, error: null });
    q.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(resultat).then(ok, ko);
    return q;
  };
  return {
    auth: { getUser: async () => ({ data: { user: { id: "compte-1" } } }) },
    from: table,
    rpc: (nom: string) => {
      const resultat = banc.erreurs[nom]
        ? { data: null, error: { message: banc.erreurs[nom] }, count: 0 }
        : { data: banc.donnees[nom] ?? (nom === "mon_depart_individuel_locataire" ? false : []), error: null, count: 0 };
      const q = { order: () => q, range: () => Promise.resolve(resultat), then: (ok: (r: typeof resultat) => unknown) => Promise.resolve(resultat).then(ok) };
      return q;
    },
  };
}
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => client() }));
vi.mock("@/lib/espace", () => ({
  verifierAccesEspaceLocataire: async (orgId: string) => ({
    supabase: client(), user: { id: "compte-1" }, organisation: { id: orgId, name: "ESSAI espace" },
    personne: { id: "personne-1", nom: "Martin", prenom: "Zoé" }, adhesionActive: banc.adhesionActive,
  }),
}));

import PageDemandes from "@/app/locataire/[orgId]/demandes/page";
import PageSignaler from "@/app/locataire/[orgId]/incident/page";
import { situationLocataire } from "@/app/locataire/[orgId]/types";

const texteDe = (html: string) =>
  html.replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&nbsp;| /g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const props = { params: Promise.resolve({ orgId: ORG }), searchParams: Promise.resolve({}) } as never;
const rendre = async (page: (p: never) => Promise<unknown>) => renderToStaticMarkup((await page(props)) as never);
const ACTIVATION = /activ|contrat signé|s'ouvrira|s’ouvrira/;
const incidentClos = {
  id: "a", numero: "INC-a", categorie: "plomberie_fuite", piece: "Cuisine", description: "Fuite sous l’évier", urgence: "normale", etat: "clos",
  imputation: "proprietaire", imputation_justification: null, imputation_contestee_le: null, clos_le: "2026-10-02T10:00:00Z",
  declare_le: "2026-09-20T10:00:00Z", nb_photos: 0, est_declarant: true,
};

beforeEach(() => {
  banc.donnees = {};
  banc.erreurs = {};
  banc.adhesionActive = true;
  banc.agence = true;
});

describe("La lecture partagée avec l'accueil", () => {
  it("situationLocataire : départ individuel, bail terminé (adhésion désactivée), bail en préparation, bail actif", () => {
    expect(situationLocataire({ adhesionActive: true, baux: [], depart: true })).toMatchObject({ peutSignaler: false, departIndividuel: true, historique: true });
    expect(situationLocataire({ adhesionActive: false, baux: [], depart: false })).toMatchObject({ peutSignaler: false, departIndividuel: false, historique: true, enAttente: false });
    expect(situationLocataire({ adhesionActive: true, baux: [], depart: false })).toMatchObject({ peutSignaler: false, historique: false, enAttente: true });
    expect(situationLocataire({ adhesionActive: true, baux: [{ etat: "actif" }], depart: false })).toMatchObject({ peutSignaler: true, historique: false, enAttente: false });
    // Lecture du départ en échec : ni historique ni attente affirmés.
    expect(situationLocataire({ adhesionActive: true, baux: [], depart: null, erreurDepart: { message: "x" } })).toMatchObject({ historique: false, enAttente: false });
  });
});

describe("Mes demandes, logement quitté", () => {
  it("affiche l’horaire partagé dans la page du logement actuel et le retire après le départ", async () => {
    banc.donnees = { mon_bail_locataire: [{ etat: "actif" }], mes_dates_intervention: [{
      intervention: "abcd1234-5678", etat: "reporte", debut: "2027-01-08T09:00:00Z", fin: "2027-01-08T10:00:00Z",
    }] };
    const html = await rendre(PageDemandes);
    expect(html).toContain("Intervention ABCD1234");
    expect(html).toContain("Reporté au nouvel horaire");
    // Le bail de la colocation continue, mais cette personne ne le voit plus parmi ses baux actifs.
    banc.donnees.mon_bail_locataire = [];
    banc.donnees.mon_depart_individuel_locataire = true;
    const apres = await rendre(PageDemandes);
    expect(apres).toContain("Vous avez quitté ce logement");
    expect(apres).not.toContain("Intervention ABCD1234");
  });

  it("bail terminé (agence), aucune demande : l'historique reste, plus de nouvelle demande, l'agence de gestion à contacter", async () => {
    banc.adhesionActive = false;
    const html = await rendre(PageDemandes);
    const texte = texteDe(html);
    expect(texte).not.toMatch(ACTIVATION);
    expect(texte).not.toContain("Signaler un problème");
    expect(texte).not.toContain("Signalez-le");
    expect(texte).toContain("Votre bail est terminé");
    expect(texte).toContain("L’historique de vos demandes reste consultable ici. Vous ne pouvez plus ouvrir de nouvelle demande pour ce logement.");
    expect(texte).toContain("Pour toute question sur ce logement, contactez votre agence de gestion (Agence des Lilas) : ses coordonnées sont sur la page « Mon gestionnaire ».");
    expect(html).toContain(`href="/locataire/${ORG}/contact"`);
    expect(texte).toContain("Aucune demande dans votre historique.");
  });

  it("départ d'une colocation qui continue, une demande close : elle reste listée, sans geste", async () => {
    banc.donnees = { mon_depart_individuel_locataire: true, mes_incidents_locataire: [incidentClos] };
    const html = await rendre(PageDemandes);
    const texte = texteDe(html);
    expect(texte).toContain("Vous avez quitté ce logement");
    expect(texte).toContain("L’historique de vos demandes reste consultable ici.");
    expect(html).toContain('id="demande-a"');
    expect(texte).not.toMatch(ACTIVATION);
    expect(texte).not.toContain("Signaler un problème");
    // Rouvrir une demande close vaudrait en ouvrir une : la base le refuse à qui n'occupe plus le logement.
    expect(texte).not.toContain("Le problème persiste");
    // La carte du départ vient avant la liste.
    expect(html.indexOf("data-logement-quitte")).toBeLessThan(html.indexOf('id="demande-a"'));
  });

  it("chez un propriétaire qui gère lui-même : le bailleur à contacter, page « Mon bailleur »", async () => {
    banc.adhesionActive = false;
    banc.agence = false;
    const texte = texteDe(await rendre(PageDemandes));
    expect(texte).toContain("Pour toute question sur ce logement, contactez votre bailleur (Claire Moreau) : ses coordonnées sont sur la page « Mon bailleur ».");
    expect(texte).not.toContain("gestionnaire");
  });

  it("témoin : bail en préparation, le texte d'attente reste (le signalement s'ouvrira à l'activation)", async () => {
    const texte = texteDe(await rendre(PageDemandes));
    expect(texte).toContain("Le signalement s’ouvrira dès que votre bail sera actif");
    expect(texte).not.toContain("Vous avez quitté ce logement");
    expect(texte).not.toContain("Votre bail est terminé");
  });

  it("départ illisible : ni promesse d'ouverture, ni logement quitté affirmé", async () => {
    banc.erreurs = { mon_depart_individuel_locataire: "lecture en échec" };
    const texte = texteDe(await rendre(PageDemandes));
    expect(texte).not.toMatch(ACTIVATION);
    expect(texte).not.toContain("Vous avez quitté ce logement");
    expect(texte).toContain("Votre bail n’a pas pu être vérifié pour le moment : le signalement n’est pas proposé. Réessayez dans un instant, ou contactez votre gestionnaire.");
  });

  it("témoin : bail actif, le bouton « Signaler un problème » et la réouverture d'une demande close restent", async () => {
    banc.donnees = { mon_bail_locataire: [{ etat: "actif" }], mes_incidents_locataire: [incidentClos] };
    const texte = texteDe(await rendre(PageDemandes));
    expect(texte).toContain("Signaler un problème");
    expect(texte).toContain("Le problème persiste");
    expect(texte).not.toContain("Vous avez quitté ce logement");
  });
});

describe("« Signaler un problème » après un départ : même lecture", () => {
  it("départ individuel : le formulaire n'est pas proposé, le départ est dit et le contact donné", async () => {
    banc.donnees = { mon_depart_individuel_locataire: true };
    const texte = texteDe(await rendre(PageSignaler));
    expect(texte).toContain("Vous avez quitté ce logement : vous ne pouvez plus y signaler de problème. Pour toute question sur ce logement, contactez votre gestionnaire.");
    expect(texte).not.toContain("vérifier votre dossier");
    expect(texte).not.toMatch(ACTIVATION);
  });
});
