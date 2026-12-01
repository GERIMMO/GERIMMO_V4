/**
 * CE QUE L'ESPACE DU LOCATAIRE DIT DU DÉPÔT ET DU PRÉAVIS — audit « droit visible » du 01/12/2026, défauts 3 et 4.
 *
 * Défaut 3 : « Il vous est restitué sous 1 mois après un état des lieux de sortie conforme… (2 mois sinon) » (FAQ, carte
 * « Mon logement », carte du congé en préavis). Le délai court à compter de la REMISE DES CLÉS ; l'état des lieux de
 * sortie n'en fixe que la durée (art. 22 de la loi du 6 juillet 1989, lu sur Légifrance le 01/12/2026 : « un délai
 * maximal de deux mois à compter de la remise […] des clés », « un mois à compter de la remise des clés par le locataire
 * lorsque l'état des lieux de sortie est conforme à l'état des lieux d'entrée »).
 *
 * Défaut 4 : « Préavis si vous partez : 1 mois si le logement est en zone tendue…, 3 mois sinon » et, dans la FAQ,
 * « 1 mois en meublé, 3 mois sinon » suivi d'une liste partielle. En location vide, l'art. 15 I (lu sur Légifrance le
 * 01/12/2026) réduit le préavis à un mois dans six cas (1° à 5°, dont 3° bis), à condition que la lettre de congé précise
 * le motif et le justifie ; à défaut, trois mois. En meublé, un mois (art. 25-8 I).
 *
 * Tient :
 *  1. une seule formulation du délai de restitution (`DELAI_RESTITUTION_DEPOT`), affichée aux trois endroits, et plus
 *     aucune phrase « après un état des lieux de sortie » dans l'espace du locataire ;
 *  2. « Mon logement » : le délai par défaut (3 mois en location vide, 1 mois en meublé) et, en location vide, la liste
 *     complète des motifs de réduction, ouverte d'un geste, avec la condition ; la zone tendue du logement y est dite
 *     (oui, ou en cours de vérification) sans jamais promettre un mois d'office ;
 *  3. la FAQ : les mêmes motifs, la même condition ;
 *  4. la carte « Annoncer votre départ » : la même liste (plus de liste partielle).
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const banc = vi.hoisted(() => ({ donnees: {} as Record<string, unknown> }));
vi.mock("next/navigation", () => ({ usePathname: () => "/locataire/org/logement", useSearchParams: () => new URLSearchParams(), useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/components/fenetre-lot", () => ({ FenetreLotProvider: ({ children }: { children: unknown }) => children, BoutonLot: () => null }));
vi.mock("@/app/locataire/[orgId]/identite-contact", () => ({
  lireIdentiteContact: async () => ({ nom: "Camille Bailleur", titre: "Mon bailleur", agence: false }),
}));
vi.mock("@/lib/espace", () => ({
  verifierAccesEspaceLocataire: async () => ({
    personne: { id: "loc", prenom: "Sam" }, user: { id: "compte" }, adhesionActive: true,
    supabase: {
      from: () => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null, error: null }) }; return q; },
      rpc: (nom: string) => {
        const resultat = { data: banc.donnees[nom] ?? (nom === "mon_lot_locataire" ? "lot" : []), error: null };
        const q = { order: () => q, range: () => Promise.resolve(resultat), then: (ok: (r: typeof resultat) => unknown) => Promise.resolve(resultat).then(ok) };
        return q;
      },
    },
  }),
}));

import Logement from "@/app/locataire/[orgId]/logement/page";
import PageFaq from "@/app/locataire/[orgId]/faq/page";
import { CarteConge } from "@/app/locataire/[orgId]/logement/carte-conge";
import { CONDITION_PREAVIS_REDUIT, DELAI_RESTITUTION_DEPOT, MOTIFS_PREAVIS_REDUIT } from "@/lib/rappels-droit-locataire";

const params = { params: Promise.resolve({ orgId: "org" }) } as never;
const texteDe = (html: string) =>
  html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/[  ]/g, " ").replace(/\s+/g, " ").replace(/ ([.,)])/g, "$1");
const bail = (plus: Record<string, unknown> = {}) => ({ bail_id: "bail", etat: "actif", type: "nu", meuble: false, zone_tendue: false, date_debut: "2026-01-01", loyer_hc: 650, charges: 50, charges_mode: "provision", document_signe: null, lot_nom: "T2", ...plus });
const logement = async (plus: Record<string, unknown> = {}) => {
  banc.donnees = { mon_bail_locataire: [bail(plus)], mon_depot_locataire: [{ depot_du: 650, encaisse: 650 }] };
  return texteDe(renderToStaticMarkup(await Logement(params)));
};
/** Le texte de la ligne « Préavis si vous partez » (jusqu'à la liste des motifs, ou à la ligne suivante, « Loyer »). */
const lignePreavis = (t: string) => {
  const debut = t.indexOf("Préavis si vous partez");
  const fins = [" Quels motifs", " Loyer "].map((m) => t.indexOf(m, debut)).filter((i) => i > debut);
  return t.slice(debut, Math.min(...fins));
};
const motifsEnTexte = MOTIFS_PREAVIS_REDUIT.map((m) => texteDe(m));

beforeEach(() => { banc.donnees = {}; });

describe("défaut 3 — le délai de restitution court à compter de la remise des clés", () => {
  it("une seule formulation, fidèle à l'article 22 : point de départ, durée selon l'état des lieux", () => {
    expect(DELAI_RESTITUTION_DEPOT).toBe(
      "dans un délai maximal d'un mois à compter de la remise des clés si l'état des lieux de sortie est conforme à celui d'entrée, de deux mois sinon",
    );
  });

  it("FAQ : la réponse sur le dépôt donne le point de départ (remise des clés)", async () => {
    const t = texteDe(renderToStaticMarkup(await PageFaq(params)));
    expect(t).toContain(`Il vous est restitué ${DELAI_RESTITUTION_DEPOT}. Toute retenue doit être justifiée, pièces à l'appui. L'usure normale du logement ne peut pas vous être facturée.`);
    expect(t).not.toContain("après un état des lieux de sortie");
  });

  it("Mon logement : même phrase sous le dépôt de garantie", async () => {
    const t = await logement();
    expect(t).toContain(`Cet argent reste le vôtre : il vous est restitué ${DELAI_RESTITUTION_DEPOT} (toute retenue doit être justifiée, pièces à l'appui). L'usure normale du logement ne peut pas vous être retenue.`);
    expect(t).not.toContain("après un état des lieux de sortie");
  });

  it("carte du congé enregistré : même phrase", () => {
    const t = texteDe(renderToStaticMarkup(createElement(CarteConge, { orgId: "org", enPreavis: true, dateFin: "2027-01-31", preavisMois: 3, intentionDu: null, interlocuteur: "bailleur" })));
    expect(t).toContain(`Dépôt de garantie restitué ${DELAI_RESTITUTION_DEPOT}`);
    expect(t).not.toContain("après un état des lieux de sortie");
  });

  it("garde : plus aucune phrase « après un état des lieux de sortie » dans l'espace du locataire", () => {
    const fichiers: string[] = [];
    const parcourir = (dossier: string) => {
      for (const nom of readdirSync(dossier)) {
        const chemin = join(dossier, nom);
        if (statSync(chemin).isDirectory()) parcourir(chemin);
        else if (/\.tsx?$/.test(nom)) fichiers.push(chemin);
      }
    };
    parcourir("src/app/locataire");
    expect(fichiers.length).toBeGreaterThan(10);
    for (const f of fichiers) {
      const code = readFileSync(f, "utf8").replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\s+/g, " ");
      expect(code, f).not.toMatch(/après un état des lieux de sortie/);
      expect(code, f).not.toMatch(/sous 1 mois après/);
    }
  });
});

describe("défaut 4 — le préavis du locataire : délai par défaut et motifs de réduction", () => {
  it("les six cas de l'article 15 I (1° à 5°, dont 3° bis), et la condition : préciser et justifier, sinon trois mois", () => {
    expect(MOTIFS_PREAVIS_REDUIT).toHaveLength(6);
    const tout = MOTIFS_PREAVIS_REDUIT.join(" | ");
    for (const mot of ["zone tendue", "premier emploi", "mutation", "perte d'emploi", "nouvel emploi", "certificat médical", "ordonnance de protection",
      "procédure alternative aux poursuites", "sur un enfant", "revenu de solidarité active (RSA)", "allocation aux adultes handicapés (AAH)", "logement social"]) {
      expect(tout).toContain(mot);
    }
    expect(CONDITION_PREAVIS_REDUIT).toBe(
      "Pour en bénéficier, précisez le motif dans votre lettre de congé et justifiez-le au moment de son envoi (joignez le justificatif) ; à défaut, le préavis est de 3 mois.",
    );
  });

  it("Mon logement, location vide hors zone tendue : 3 mois par défaut, la réduction annoncée, la liste des motifs à un geste", async () => {
    const t = await logement();
    expect(lignePreavis(t)).toBe("Préavis si vous partez 3 mois 1 mois si votre lettre de congé précise et justifie un motif prévu par la loi");
    expect(t).toContain("Quels motifs réduisent le préavis à 1 mois ?");
    for (const m of motifsEnTexte) expect(t).toContain(m);
    expect(t).toContain(CONDITION_PREAVIS_REDUIT);
    expect(t).not.toMatch(/3 mois sinon|sinon 3 mois/);
  });

  it("location vide en zone tendue : le défaut reste 3 mois ; la zone tendue est dite comme un motif, pas comme un mois acquis", async () => {
    const t = await logement({ zone_tendue: true });
    expect(lignePreavis(t)).toBe("Préavis si vous partez 3 mois 1 mois si votre lettre de congé précise et justifie un motif prévu par la loi, comme la zone tendue où se trouve votre logement");
    expect(t).toContain(`${motifsEnTexte[0]} (c'est le cas du vôtre)`);
  });

  it("location vide, zone tendue non vérifiée : rien n'est promis, la vérification est dite", async () => {
    const t = await logement({ zone_tendue: null });
    expect(lignePreavis(t)).toBe("Préavis si vous partez 3 mois 1 mois si votre lettre de congé précise et justifie un motif prévu par la loi (la zone tendue en est un : elle est en cours de vérification par votre bailleur)");
    expect(t).toContain(`${motifsEnTexte[0]} (en cours de vérification par votre bailleur)`);
  });

  it("meublé (et colocation meublée) : 1 mois, sans liste de motifs", async () => {
    for (const plus of [{ type: "meuble", meuble: true }, { type: "colocation", meuble: true }]) {
      const t = await logement(plus);
      expect(lignePreavis(t)).toBe("Préavis si vous partez 1 mois (logement meublé)");
      expect(t).not.toContain("Quels motifs réduisent le préavis à 1 mois ?");
    }
  });

  it("FAQ : 1 mois en meublé ; en location vide 3 mois, les six cas et la condition", async () => {
    const t = texteDe(renderToStaticMarkup(await PageFaq(params)));
    expect(t).toContain("Préavis : 1 mois pour un logement meublé. Pour un logement loué vide, 3 mois, ramené à 1 mois dans les cas suivants :");
    for (const m of motifsEnTexte) expect(t).toContain(m);
    expect(t).toContain(CONDITION_PREAVIS_REDUIT);
    expect(t).not.toContain("1 mois en meublé, 3 mois sinon");
  });

  it("la carte « Annoncer votre départ » reprend la même liste (code : le formulaire ne s'ouvre qu'au clic)", () => {
    const carte = readFileSync("src/app/locataire/[orgId]/logement/carte-conge.tsx", "utf8").replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/^\s*\/\/.*$/gm, "");
    expect(carte).toContain("<MotifsPreavisReduit");
    expect(carte).not.toContain("violences conjugales…");
    expect(carte).toContain("sans cela, le préavis reste de 3 mois");
  });
});
