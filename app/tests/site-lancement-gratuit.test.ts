/**
 * Thira, phase 5 bis (07/12/2026) — le site public suit l'interrupteur du lancement gratuit (lib/lancement.ts).
 *
 * Décision du dirigeant, mot pour mot : « Oui, aligne le site ». Ce qu'elle recouvre (son message du même jour) :
 *  1. l'accueil et /tarifs sans prix ni essai, les prix gardés dans le code derrière `LANCEMENT_GRATUIT` ;
 *  2. les questions fréquentes, et ce que Google en lit, sans prix ni essai ;
 *  3. le « 1 mois offert » du parrainage masqué ;
 *  4. les textes proposés pour Facebook à jour (tests/phases-marketing.test.ts).
 * Rappel de la phase 5 : « N'affiche aucun prix et aucune date de fin. »
 *
 * Rendu serveur, sans navigateur : la page telle qu'elle arrive au visiteur. Le navigateur, le téléphone (390 px) et le
 * débordement : e2e/vitrine.spec.ts, e2e/inscription-tarifs-mobile.spec.ts, e2e/lisibilite-ecrans-prioritaires.spec.ts.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: "www.thira.test" }), cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn(), notFound: vi.fn(), usePathname: () => "/", useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// L'accueil lit les trois derniers articles du journal : une liste vide suffit ici.
vi.mock("@/lib/supabase/server", () => {
  const requete = { select: () => requete, eq: () => requete, order: () => requete, limit: async () => ({ data: [] }) };
  return { createClient: async () => ({ from: () => requete }) };
});

import { LANCEMENT_GRATUIT, MENTION_LANCEMENT, TEXTE_LANCEMENT, appelInscription } from "@/lib/lancement";
import PageVitrine, { generateMetadata as metadonneesAccueil } from "@/app/page";
import PageTarifs, { generateMetadata as metadonneesTarifs } from "@/app/tarifs/page";
import { AppelEssai } from "@/components/outils/coquille-outil";
import { QUESTIONS } from "@/app/agence/[orgId]/faq/questions";
import { euros, montantAbonnementUnique } from "@/lib/tarifs";

/** Le texte visible : sans balises, apostrophes et espaces remis à plat. */
const texte = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/\s+/g, " ");
/** Ce que la phase 5 interdit pendant le lancement : un prix, l'essai et sa durée, une date de fin, un mois offert. */
const INTERDIT = /€|\bessai\b|mois d'essai|mois offert|par mois|par an\b|premier prélèvement|jusqu'au \d/i;
/**
 * L'accueil montre des exemples d'écran aux montants fictifs (« Encaissé 4 180 € », une quittance de 780 €), signalés
 * « données fictives » : ce ne sont pas des prix. On y cherche donc les prix de l'abonnement eux-mêmes, et tout le reste.
 */
const INTERDIT_SANS_EURO = new RegExp(INTERDIT.source.replace("€|", ""), "i");
const PRIX_ABONNEMENT = [1, 2, 8, 21].flatMap((biens) => (["mensuel", "annuel"] as const).map((p) => euros(montantAbonnementUnique(biens, p)).replace(/\s+/g, " ")));

describe.runIf(LANCEMENT_GRATUIT)("le site public pendant le lancement gratuit", () => {
  it("/tarifs : le texte du dirigeant, aucun prix, aucun essai, aucune date de fin", () => {
    const html = renderToStaticMarkup(createElement(PageTarifs));
    const visible = texte(html);
    expect(visible).toContain(TEXTE_LANCEMENT);
    expect(visible).toContain(`${MENTION_LANCEMENT}.`);
    expect(visible).not.toMatch(INTERDIT);
    expect(html).not.toContain("Simuler mon abonnement");
    expect(html).toContain('href="/inscription"');
    const meta = metadonneesTarifs();
    expect(`${meta.title} ${meta.description}`).not.toMatch(INTERDIT);
  });

  it("l'accueil : le texte du dirigeant à la place de la grille, et les questions lues par Google sans prix ni essai", async () => {
    const html = renderToStaticMarkup(await PageVitrine());
    const visible = texte(html.replace(/<script[\s\S]*?<\/script>/g, ""));
    expect(visible).toContain(TEXTE_LANCEMENT);
    expect(visible).toContain(MENTION_LANCEMENT);
    expect(visible).not.toMatch(INTERDIT_SANS_EURO);
    for (const prix of PRIX_ABONNEMENT) expect(visible).not.toContain(prix);
    expect(html).not.toContain("Simuler mon abonnement");
    const donneesGoogle = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join(" ");
    expect(donneesGoogle).toContain("FAQPage");
    expect(donneesGoogle).not.toMatch(INTERDIT);
    expect(String(metadonneesAccueil().description)).not.toMatch(INTERDIT);
  });

  it("l'appel des outils (et du journal) : « gratuit pendant le lancement », sans durée d'essai", () => {
    const visible = texte(renderToStaticMarkup(createElement(AppelEssai, { chemin: "/outils/calcul-irl" })));
    expect(visible).toContain(appelInscription());
    expect(visible).toContain(MENTION_LANCEMENT);
    expect(visible).not.toMatch(INTERDIT);
  });

  it("la question « Combien ça coûte ? » de l'espace répond par le texte du dirigeant", () => {
    expect(QUESTIONS.find((q) => q.question === "Combien ça coûte ?")?.reponse).toBe(TEXTE_LANCEMENT);
  });
});
