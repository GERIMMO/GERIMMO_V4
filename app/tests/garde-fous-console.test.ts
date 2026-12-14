/**
 * Mission Thira, phase 3 (06/12/2026) : l'alerte du superviseur, son réglage dans la console et la carte « Garde-fous ».
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  db: { rpc: vi.fn() },
  revalider: vi.fn(),
  envoyer: vi.fn(),
  inserer: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => m.db }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalider }));
vi.mock("@/lib/email", () => ({ envoyerEmail: m.envoyer }));
vi.mock("@/lib/use-action-state-protegee", () => ({ useActionStateProtegee: (_action: unknown, initial: unknown) => [initial, () => {}, false] }));

import { alerterPlafondCourriels } from "@/lib/alerte-plafond-courriels";
import { reglerGardeFous } from "@/app/actions/garde-fous-reglage";
import { GardeFous, type EtatGardeFous } from "../src/app/admin/parametres/garde-fous";
import { empreinteCourriel } from "@/lib/courriels-durables";

const ORG = "6b9f4c1e-3d2a-4f5b-8c7d-0e1f2a3b4c5d";
const formulaire = (champs: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(champs)) f.set(k, v); return f; };

beforeEach(() => {
  m.db.rpc.mockReset();
  m.revalider.mockReset();
  m.envoyer.mockReset();
  m.envoyer.mockResolvedValue({ id: "courriel-fictif" });
  m.inserer.mockReset();
  m.inserer.mockResolvedValue({ error: null });
});

describe("l'alerte du superviseur au premier dépassement du jour", () => {
  it("trace l'événement, écrit à chaque adresse du relais, sans coordonnée du client ni contenu d'e-mail, une fois par jour", async () => {
    const service = { from: () => ({ insert: m.inserer }) } as never;
    const maintenant = new Date("2026-12-07T22:30:00Z"); // 23 h 30 à Paris : encore le 7.
    const n = await alerterPlafondCourriels(service, ORG, { adresses: ["veille@example.invalid", "Second@Example.invalid"], maintenant });
    expect(n).toBe(2);
    expect(m.inserer).toHaveBeenCalledWith({ evenement: "plafond_courriels_atteint", details: { organisation: ORG, jour: "2026-12-07" } });
    const [premier, second] = m.envoyer.mock.calls.map(([p]) => p);
    expect(premier).toMatchObject({
      to: "veille@example.invalid",
      contexteMetier: { type: "alerte_direction", categorie: "contrat", id: empreinteCourriel(`plafond-courriels:${ORG}:2026-12-07`) },
      cleIdempotence: `plafond-courriels-${ORG}-2026-12-07-veille@example.invalid`,
    });
    expect(premier.organisation).toBeUndefined();
    expect(premier.subject).toMatch(/plafond d’e-mails atteint par un espace/);
    expect(premier.html).toContain("/admin/parametres#garde-fous");
    expect(premier.html).toContain("Rien n’est perdu");
    expect(second.cleIdempotence).toBe(`plafond-courriels-${ORG}-2026-12-07-second@example.invalid`);
    // Sans adresse de relais : la trace reste, aucun e-mail.
    m.envoyer.mockClear();
    expect(await alerterPlafondCourriels(service, ORG, { adresses: [], maintenant })).toBe(0);
    expect(m.envoyer).not.toHaveBeenCalled();
  });
});

describe("le réglage des garde-fous par le superviseur", () => {
  it("refuse des valeurs hors bornes avant tout appel, puis exige le superviseur permanent", async () => {
    for (const [plafond, taille] of [["0", "10"], ["1001", "10"], ["abc", "10"], ["50", "3"], ["50", "11"], ["50", ""]]) {
      expect((await reglerGardeFous({}, formulaire({ plafond_courriels_jour: plafond, taille_max_fichier_mo: taille }))).erreur, `${plafond}/${taille}`).toBeTruthy();
    }
    expect(m.db.rpc).not.toHaveBeenCalled();
    m.db.rpc.mockResolvedValueOnce({ data: false, error: null });
    expect(await reglerGardeFous({}, formulaire({ plafond_courriels_jour: "80", taille_max_fichier_mo: "8" })))
      .toEqual({ erreur: "Cette action demande un superviseur permanent et la double vérification." });
    expect(m.db.rpc.mock.calls.map(([nom]) => nom)).toEqual(["is_permanent_super_admin"]);
  });

  it("enregistre, recalcule la page et dit ce qui vaut dès maintenant", async () => {
    m.db.rpc.mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data: null, error: null });
    const r = await reglerGardeFous({}, formulaire({ plafond_courriels_jour: "80", taille_max_fichier_mo: "8" }));
    expect(m.db.rpc).toHaveBeenLastCalledWith("regler_garde_fous", { p_plafond_courriels_jour: 80, p_taille_max_fichier_mo: 8 });
    expect(m.revalider).toHaveBeenCalledWith("/admin/parametres");
    expect(r).toEqual({ succes: "Enregistré : 80 e-mails par espace et par jour, 8 Mo par fichier. Valable dès maintenant." });
    m.db.rpc.mockResolvedValueOnce({ data: true, error: null }).mockResolvedValueOnce({ data: null, error: { message: "refus" } });
    expect((await reglerGardeFous({}, formulaire({ plafond_courriels_jour: "80", taille_max_fichier_mo: "8" }))).erreur).toMatch(/n’a pas pu être enregistré/);
  });
});

describe("la carte « Garde-fous » de la console", () => {
  const etat: EtatGardeFous = { plafond: 50, tailleMo: 10, modifieLe: null, envoyesAujourdhui: 12, enAttente: 3, aRenvoyer: 1, expires: 0,
    espaces: [{ id: ORG, nom: "Espace Martin", retenus: 4, envoyesAujourdhui: 50, plusAncien: "07/12/2026 à 09:12" }] };

  it("montre les réglages, les e-mails en attente par espace et le formulaire dans ses bornes", () => {
    const html = renderToStaticMarkup(createElement(GardeFous, { etat }));
    expect(html).toContain("Garde-fous : e-mails et fichiers");
    expect(html).toContain("4 e-mails en attente");
    expect(html).toContain(`href="/admin/organisations/${ORG}"`);
    expect(html).toContain("Espace Martin");
    expect(html).toContain("50 envois aujourd’hui");
    expect(html).toContain("l’e-mail n’est pas perdu : il est gardé et repart seul");
    expect(html).toMatch(/<input id="plafond-courriels-jour"[^>]* min="1" max="1000"[^>]* name="plafond_courriels_jour" value="50"\/>/);
    expect(html).toMatch(/<input id="taille-max-fichier"[^>]* min="4" max="10"[^>]* name="taille_max_fichier_mo" value="10"\/>/);
    expect(html).toContain("Un e-mail ne part qu’à une personne enregistrée dans l’espace");
    expect(html).toContain("1 e-mail n’a pas pu être gardé avec son contenu");
  });

  it("sans rien en attente, le dit ; réglage illisible : aucun formulaire", () => {
    const calme = renderToStaticMarkup(createElement(GardeFous, { etat: { ...etat, enAttente: 0, aRenvoyer: 0, espaces: [] } }));
    expect(calme).toContain("Aucun e-mail en attente");
    expect(calme).not.toContain("Espaces dont des e-mails attendent");
    const illisible = renderToStaticMarkup(createElement(GardeFous, { etat: null }));
    expect(illisible).toContain("État indisponible");
    expect(illisible).not.toContain("<form");
  });
});
