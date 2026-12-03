/**
 * Audit Codex du 02/12/2026 — lot « affichage, téléphone, accessibilité » : ce que ces constats ont de vérifiable sans
 * navigateur. Les mesures d'affichage à 390 et 1 440 px (désignation LMNP, nom du détenteur, suivi de bail, sélecteurs de
 * l'état des lieux après enregistrement) sont faites sur le banc local, dans Chromium.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    const requete = { select: () => requete, eq: () => requete, order: () => requete, limit: async () => ({ data: [], error: null }) };
    return { from: () => requete };
  },
}));
vi.mock("next/navigation", () => ({ usePathname: () => "/journal", useRouter: () => ({ push() {}, refresh() {} }) }));

import PageJournal from "@/app/journal/page";
import { estChampDeDonnees } from "@/lib/champ-de-donnees";
import { mentionsRelues } from "@/lib/edl-mentions";

const source = (chemin: string) => readFileSync(join(__dirname, "..", chemin), "utf8");

describe("SP-08 — le journal n'a qu'un repère « bannière »", () => {
  it("l'introduction du journal est rangée dans le contenu principal", async () => {
    const html = renderToStaticMarkup(await PageJournal());
    const principal = html.slice(html.indexOf("<main"), html.indexOf("</main>"));
    const avantPrincipal = html.slice(0, html.indexOf("<main"));
    // Hors du <main>, un seul <header> : l'en-tête du site.
    expect(avantPrincipal.match(/<header\b/g)).toHaveLength(1);
    expect(avantPrincipal).toContain("bandeau-public");
    expect(principal).toContain('class="public-page-intro"');
    expect(principal).toContain("<h1>Ce qu&#x27;il faut savoir, au moment où ça compte</h1>");
  });
});

describe("PA-PROFIL-10 — changer d'étape ne marque pas le profil modifié", () => {
  it("seul un champ nommé (envoyé avec le formulaire) compte comme une saisie", () => {
    expect(estChampDeDonnees({ name: "address_line1" } as unknown as EventTarget)).toBe(true);
    // Le sélecteur « Aller à une étape » (components/navigation-parcours.tsx) n'a pas de nom.
    expect(estChampDeDonnees({ name: "" } as unknown as EventTarget)).toBe(false);
    expect(estChampDeDonnees({} as EventTarget)).toBe(false);
    expect(estChampDeDonnees(null)).toBe(false);
  });

  it("le formulaire du profil filtre ses saisies, et le sélecteur d'étape reste sans nom", () => {
    expect(source("src/app/agence/[orgId]/profil/formulaire-profil.tsx")).toContain("onInput={(e) => { if (estChampDeDonnees(e.target)) setModifie(true); }}");
    const navigation = source("src/components/navigation-parcours.tsx");
    expect(navigation.match(/<select[^>]*>/)?.[0]).not.toMatch(/\sname=/);
  });
});

describe("PA-EDL-11 — les sélecteurs des mentions suivent la base après l'enregistrement", () => {
  it("la ligne relue se lit comme le formulaire l'affiche", () => {
    const ligne = {
      date_edl: "2026-03-02", personnes_presentes: "Léa Martin", observations: "Néant", detecteur_fumee_present: true,
      detecteur_fumee_etat: "Testé", attestation_assurance_fournie: false, adresse_restitution_depot: null,
    };
    expect(mentionsRelues(ligne, "entree")).toEqual({
      date_edl: "2026-03-02", personnes_presentes: "Léa Martin", observations: "Néant",
      detecteur_fumee_present: "oui", detecteur_fumee_etat: "Testé", attestation_assurance_fournie: "non",
    });
    expect(mentionsRelues({ ...ligne, detecteur_fumee_present: false, attestation_assurance_fournie: true }, "entree")).toMatchObject({ detecteur_fumee_present: "non", attestation_assurance_fournie: "oui" });
    expect(mentionsRelues({ detecteur_fumee_present: null, attestation_assurance_fournie: null }, "entree")).toMatchObject({ detecteur_fumee_present: "", attestation_assurance_fournie: "" });
    expect(mentionsRelues({ ...ligne, adresse_restitution_depot: "3 rue des Fictifs" }, "sortie")).toEqual({
      date_edl: "2026-03-02", personnes_presentes: "Léa Martin", observations: "Néant", adresse_restitution_depot: "3 rue des Fictifs",
    });
  });

  it("chaque sélecteur est reconstruit sur la valeur affichée (un <select> ne relit pas sa valeur par défaut)", () => {
    const composant = source("src/app/agence/[orgId]/baux/[bailId]/edl/[edlId]/edl-mentions.tsx");
    for (const nom of ["detecteur_fumee_present", "attestation_assurance_fournie"]) {
      const select = composant.match(new RegExp(`<select[^>]*name="${nom}"[^>]*>`))?.[0] ?? "";
      expect(select).toContain(`defaultValue={choix("${nom}")}`);
      expect(select).toMatch(new RegExp(`key=\\{\`[a-z]+-\\$\\{choix\\("${nom}"\\)\\}\`\\}`));
    }
  });
});

describe("PA-SUIVI-12 — la liste « Versé par » n'élargit plus le suivi du bail", () => {
  it("la liste des fiches de l'espace est bornée en largeur absolue", () => {
    const depot = source("src/app/agence/[orgId]/baux/[bailId]/formulaire-depot.tsx");
    const select = depot.match(/<select[^>]*name="versant_person"[^>]*>/)?.[0] ?? "";
    // Une borne en pourcentage ne suffit pas (mesuré à 390 px : 525 px de page) ; 18 rem tient dans l'écran le plus étroit.
    expect(select).toMatch(/className="[^"]*\bmax-w-72\b/);
  });
});

describe("PA-LMNP-01 et PA-DETENTION-09 — un champ ou un nom ne cède plus toute sa ligne", () => {
  it("la désignation du frais LMNP garde une largeur de base", () => {
    const formulaire = source("src/components/lmnp/formulaires-registre.tsx");
    expect(formulaire).toMatch(/<label className="min-w-\[min\(100%,16rem\)\] flex-1 text-sm">Désignation/);
  });

  it("le nom du détenteur garde une largeur de base et revient à la ligne au lieu d'être coupé", () => {
    const fiche = source("src/app/agence/[orgId]/parc/[bienId]/lots/[lotId]/page.tsx");
    expect(fiche).toContain("min-w-[min(100%,12rem)] flex-1 break-words");
    expect(fiche).not.toMatch(/min-w-0 flex-1 truncate \$\{situerDetention/);
  });
});
