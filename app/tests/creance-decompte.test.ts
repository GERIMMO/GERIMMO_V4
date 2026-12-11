/**
 * Audit du 10/12 (FIN-03) : après un décompte de sortie NÉGATIF, le règlement du locataire parti ne pouvait plus être
 * enregistré (la saisie disparaissait dès le décompte finalisé), et la créance restait affichée à son montant figé.
 *
 * Règle corrigée (src/lib/creance-decompte.ts) :
 *  · ce qui reste dû = créance du décompte − encaissements ENREGISTRÉS après l'arrêté des montants ; jamais négatif ;
 *  · la saisie reste ouverte tant qu'il en reste ; l'action refuse un montant au-delà, en le disant ;
 *  · un décompte qui ne laisse rien à régler (solde ≥ 0, ou créance soldée) n'accepte plus d'encaissement ;
 *  · le rejeu d'un envoi déjà reçu dit toujours « déjà enregistré » (la clé d'envoi est lue AVANT la créance).
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  creanceDecompte,
  ERREUR_LECTURE_DECOMPTE,
  lireCreanceDecompte,
  refusApresDecompte,
  type CreanceDecompte,
} from "@/lib/creance-decompte";
import { eur } from "@/lib/ged";

const banc = vi.hoisted(() => ({ supabase: null as unknown }));
vi.mock("react", async (importOriginal) => {
  const react = await importOriginal<typeof import("react")>();
  return { ...react, useActionState: () => [{}, () => {}, false] };
});
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/ged-acces", () => ({
  verifierGerant: async () => ({ supabase: banc.supabase, user: { id: "gerant-test" }, role: "admin_agence" }),
}));
vi.mock("@/components/bouton-generer-document", () => ({ BoutonGenererDocument: () => null }));
vi.mock("@/components/input-date-jour", async () => {
  const { createElement } = await import("react");
  return {
    InputDateJour: ({ valeurSoumise, ...props }: { valeurSoumise?: string; name: string }) =>
      createElement("input", { ...props, type: "date", defaultValue: valeurSoumise ?? "2026-12-10" }),
  };
});

import { ajouterEncaissement } from "@/app/actions/loyers";
import { FormulaireLoyers } from "@/app/agence/[orgId]/baux/[bailId]/formulaire-loyers";

const ORG = "org-test";
const BAIL = "bail-test";
const ARRETE = "2026-12-01T09:00:00+00:00";
const AVANT = "2026-11-30T16:00:00+00:00";
const APRES = "2026-12-03T10:00:00+00:00";
const RACINE = resolve(__dirname, "..");
const lire = (chemin: string) => readFileSync(resolve(RACINE, chemin), "utf8");

type Ligne = Record<string, unknown>;
/** Un client minimal : chaque lecture rend les lignes que ses filtres retiennent ; le journal dit ce qui a été fait. */
function fauxClient(tables: { restitutions?: Ligne[]; encaissements?: Ligne[] }, pannes: string[] = []) {
  const journal: string[] = [];
  const client = {
    from(table: "restitutions" | "encaissements") {
      const filtres: ((l: Ligne) => boolean)[] = [];
      const resultat = () => pannes.includes(table)
        ? { data: null, error: { message: "panne" } }
        : { data: (tables[table] ?? []).filter((l) => filtres.every((f) => f(l))), error: null };
      const q = {
        select(colonnes: string) { journal.push(`lit ${table} (${colonnes})`); return q; },
        eq(col: string, val: unknown) { filtres.push((l) => l[col] === val); return q; },
        gte(col: string, val: unknown) { filtres.push((l) => Date.parse(String(l[col])) >= Date.parse(String(val))); return q; },
        maybeSingle: async () => { const r = resultat(); return { data: r.data?.[0] ?? null, error: r.error }; },
        then: (ok: (r: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(resultat()).then(ok, ko),
        insert: async () => { journal.push(`écrit ${table}`); return { error: null }; },
      };
      return q;
    },
    // L'encaissement qui passe la garde va jusqu'à l'état des loyers : le banc s'arrête là, rien n'est écrit.
    rpc: async (nom: string) => { journal.push(`rpc ${nom}`); return { data: null, error: { message: "arrêt du banc" } }; },
  };
  return { client: client as unknown as SupabaseClient, journal };
}

const decompte = (solde: number, patch: Ligne = {}): Ligne =>
  ({ organization_id: ORG, bail_id: BAIL, statut: "finalise", solde, montants_arretes_le: ARRETE, ...patch });
const encaissement = (montant: number, created_at: string, patch: Ligne = {}): Ligne & { montant: number; created_at: string } =>
  ({ organization_id: ORG, bail_id: BAIL, montant, created_at, ...patch });

describe("ce qui reste dû après un décompte de sortie", () => {
  it("n'existe pas tant que le décompte n'est pas finalisé", () => {
    expect(creanceDecompte(null, [])).toBeNull();
    expect(creanceDecompte({ statut: "en_cours", solde: -560, montants_arretes_le: ARRETE }, [])).toBeNull();
  });

  it("vaut la créance moins les encaissements enregistrés APRÈS l'arrêté, au centime", () => {
    const r = creanceDecompte(decompte(-560.1), [encaissement(840, AVANT), encaissement(200.05, APRES), encaissement(0.05, APRES)]);
    expect(r).toEqual({ creance: 560.1, recuDepuis: 200.1, reste: 360 });
  });

  it("n'est jamais négatif, et vaut 0 quand le décompte ne laisse rien dû par le locataire", () => {
    expect(creanceDecompte(decompte(-300), [encaissement(350, APRES)])).toEqual({ creance: 300, recuDepuis: 350, reste: 0 });
    expect(creanceDecompte(decompte(120), [encaissement(50, APRES)])).toMatchObject({ creance: 0, reste: 0 });
  });

  it("sans date d'arrêté lisible, ne retranche rien (la créance reste entière plutôt que d'être réduite à tort)", () => {
    expect(creanceDecompte(decompte(-560, { montants_arretes_le: null }), [encaissement(200, APRES)])).toEqual({ creance: 560, recuDepuis: 0, reste: 560 });
  });
});

describe("le refus d'un encaissement après le décompte", () => {
  const creance: CreanceDecompte = { creance: 560, recuDepuis: 200, reste: 360 };
  it("accepte jusqu'au reste, au centime près ; refuse au-delà en disant le maximum", () => {
    expect(refusApresDecompte(360, creance, eur)).toBeNull();
    expect(refusApresDecompte(0.01, creance, eur)).toBeNull();
    expect(refusApresDecompte(360.01, creance, eur)).toBe(
      `Ce montant dépasse ce que le locataire doit encore après le décompte de sortie : ${eur(360)} au plus.`
    );
  });

  it("refuse tout encaissement une fois la créance réglée, ou quand le décompte ne laissait rien dû", () => {
    expect(refusApresDecompte(10, { creance: 560, recuDepuis: 560, reste: 0 }, eur)).toMatch(/créance de 560,00 € est déjà réglée/);
    expect(refusApresDecompte(10, { creance: 0, recuDepuis: 0, reste: 0 }, eur)).toMatch(/ne laisse rien à régler par le locataire/);
  });
});

describe("la lecture de la créance", () => {
  it("lit le décompte du bail, puis les seuls encaissements enregistrés depuis l'arrêté", async () => {
    const { client, journal } = fauxClient({ restitutions: [decompte(-560)], encaissements: [encaissement(840, AVANT), encaissement(200, APRES)] });
    expect(await lireCreanceDecompte(client, ORG, BAIL)).toEqual({ creance: { creance: 560, recuDepuis: 200, reste: 360 } });
    expect(journal).toEqual(["lit restitutions (statut, solde, montants_arretes_le)", "lit encaissements (montant, created_at)"]);
  });

  it("sans décompte finalisé : aucune créance, rien de plus n'est lu", async () => {
    const { client, journal } = fauxClient({ restitutions: [decompte(-560, { statut: "en_cours" })] });
    expect(await lireCreanceDecompte(client, ORG, BAIL)).toEqual({ creance: null });
    expect(journal).toHaveLength(1);
  });

  it.each(["restitutions", "encaissements"])("une lecture en échec (%s) se dit : rien n'est enregistré", async (panne) => {
    const { client } = fauxClient({ restitutions: [decompte(-560)] }, [panne]);
    expect(await lireCreanceDecompte(client, ORG, BAIL)).toEqual({ erreur: ERREUR_LECTURE_DECOMPTE });
  });
});

describe("l'action « Saisir un encaissement » après le décompte", () => {
  const saisie = (montant: string, cle: string = randomUUID()) => {
    const f = new FormData();
    f.set("montant", montant);
    f.set("mode", "virement");
    f.set("cle_envoi", cle);
    return f;
  };
  const jouer = async (tables: Parameters<typeof fauxClient>[0], montant: string, pannes: string[] = [], cle?: string) => {
    const { client, journal } = fauxClient(tables, pannes);
    banc.supabase = client;
    return { resultat: await ajouterEncaissement(ORG, BAIL, {}, saisie(montant, cle)), journal };
  };
  const tables = () => ({ restitutions: [decompte(-560)], encaissements: [encaissement(840, AVANT), encaissement(200, APRES)] });

  beforeEach(() => {
    banc.supabase = null;
  });

  it("refuse un montant au-delà du reste, rend la saisie, et n'écrit rien", async () => {
    const { resultat, journal } = await jouer(tables(), "360,01");
    expect(resultat.erreur).toBe(`Ce montant dépasse ce que le locataire doit encore après le décompte de sortie : ${eur(360)} au plus.`);
    expect(resultat.valeurs?.montant).toBe("360,01");
    expect(journal.some((j) => j.startsWith("rpc") || j.startsWith("écrit"))).toBe(false);
  });

  it("laisse passer le règlement du reste jusqu'à l'enregistrement habituel", async () => {
    const { journal } = await jouer(tables(), "360");
    expect(journal).toContain("rpc etat_loyers_bail");
  });

  it("refuse tout encaissement quand la créance est soldée, ou quand le décompte ne laissait rien dû", async () => {
    const solde = await jouer({ restitutions: [decompte(-560)], encaissements: [encaissement(560, APRES)] }, "10");
    expect(solde.resultat.erreur).toMatch(/est déjà réglée/);
    const rendu = await jouer({ restitutions: [decompte(120)] }, "10");
    expect(rendu.resultat.erreur).toMatch(/ne laisse rien à régler par le locataire/);
    expect([...solde.journal, ...rendu.journal].some((j) => j.startsWith("rpc") || j.startsWith("écrit"))).toBe(false);
  });

  it("sans décompte finalisé, l'encaissement suit les règles habituelles", async () => {
    const { journal } = await jouer({ restitutions: [] }, "5000");
    expect(journal).toContain("rpc etat_loyers_bail");
  });

  it("un décompte illisible bloque l'encaissement, sans rien écrire", async () => {
    const { resultat, journal } = await jouer(tables(), "100", ["restitutions"]);
    expect(resultat.erreur).toBe(ERREUR_LECTURE_DECOMPTE);
    expect(journal.some((j) => j.startsWith("rpc") || j.startsWith("écrit"))).toBe(false);
  });

  it("le rejeu du versement qui vient de solder la créance dit « déjà enregistré », pas « plus rien à régler »", async () => {
    const cle = randomUUID();
    const { resultat } = await jouer({
      restitutions: [decompte(-560)],
      encaissements: [encaissement(560, APRES, { cle_envoi: cle, date_paiement: "2026-12-03" })],
    }, "560", [], cle);
    expect(resultat.erreur).toBeUndefined();
    expect(resultat.dejaEnregistre).toBe(true);
  });
});

describe("la fiche du bail après un décompte négatif", () => {
  const rendre = (decompteSortie: "finalise" | "non_finalise", creance: CreanceDecompte | null) =>
    renderToStaticMarkup(
      createElement(FormulaireLoyers, {
        orgId: ORG,
        bailId: BAIL,
        echeancier: [{ appel_id: "appel-test", periode: "2026-11-01", date_echeance: "2026-11-05", montant_du: 840, montant_couvert: 0, statut: "impaye" }],
        encaissements: [],
        quittances: [],
        revisionIrl: false,
        irlReference: null,
        irlTrimestre: null,
        revisions: [],
        relances: [],
        regularisations: [],
        chargesForfait: false,
        decompteSortie,
        creanceDecompte: creance,
      })
    );
  const formulaireEncaissement = (html: string) =>
    html.match(/<form\b[\s\S]*?<\/form>/g)?.find((f) => f.includes('id="enc-montant"')) ?? "";

  it("tant qu'il reste dû, montre ce reste (et non la créance figée) et garde la saisie du règlement", () => {
    const html = rendre("finalise", { creance: 560, recuDepuis: 200, reste: 360 });
    const phrase = html.match(/<p[^>]*data-creance-decompte[^>]*>[\s\S]*?<\/p>/)?.[0] ?? "";
    expect(phrase).toContain("le locataire doit encore");
    expect(phrase).toContain(eur(360));
    expect(phrase).toContain(`de ${eur(560)} au décompte`);
    expect(phrase).toContain(`${eur(200)} reçus depuis`);
    expect(html).toContain("Saisir un règlement de la créance");
    expect(formulaireEncaissement(html)).not.toBe("");
  });

  it("créance réglée : la fiche le dit et ne propose plus de saisie", () => {
    const html = rendre("finalise", { creance: 560, recuDepuis: 560, reste: 0 });
    expect(html).toMatch(/la créance de 560,00 € est réglée/);
    expect(formulaireEncaissement(html)).toBe("");
  });

  it("décompte sans créance lisible ou bail en cours : comportement inchangé", () => {
    expect(formulaireEncaissement(rendre("finalise", null))).toBe("");
    const enCours = rendre("non_finalise", null);
    expect(enCours).toContain("Saisir un encaissement");
    expect(enCours).not.toContain("data-creance-decompte");
    expect(formulaireEncaissement(enCours)).not.toBe("");
  });

  it("la page du bail calcule le reste à partir des encaissements datés de leur enregistrement, et le passe aux deux blocs", () => {
    const page = lire("src/app/agence/[orgId]/baux/[bailId]/page.tsx");
    expect(page).toMatch(/from\("encaissements"\)[^;]{0,200}?\.select\("[^"]*created_at/);
    expect(page.match(/creanceDecompte=\{creanceSortie\}/g)).toHaveLength(2);
  });
});
