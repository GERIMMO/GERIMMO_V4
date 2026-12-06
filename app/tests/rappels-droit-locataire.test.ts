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
import { QUESTIONS } from "@/app/agence/[orgId]/faq/questions";
import {
  CONDITION_PREAVIS_REDUIT,
  DELAI_RESTITUTION_DEPOT,
  MODES_CONGE_EN_BREF,
  MODES_NOTIFICATION_CONGE,
  MOTIFS_PREAVIS_REDUIT,
  motifsPreavisReduit,
} from "@/lib/rappels-droit-locataire";

const params = { params: Promise.resolve({ orgId: "org" }) } as never;
const texteDe = (html: string) =>
  html.replace(/<!-- -->/g, "").replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/[  ]/g, " ").replace(/\s+/g, " ").replace(/ ([.,)])/g, "$1");
const bail = (plus: Record<string, unknown> = {}) => ({ bail_id: "bail", etat: "actif", type: "nu", meuble: false, zone_tendue: false, date_debut: "2026-01-01", loyer_hc: 650, charges: 50, charges_mode: "provision", document_signe: null, lot_nom: "T2", ...plus });
const logement = async (plus: Record<string, unknown> = {}, encaisse = 650) => {
  banc.donnees = { mon_bail_locataire: [bail(plus)], mon_depot_locataire: [{ depot_du: 650, encaisse }] };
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

  it("Mon logement : sans historique du dépôt, montre le montant au bail sans conclure sur le versement", async () => {
    const t = await logement({}, 0);
    expect(t).toContain("Dépôt de garantie 650,00 € Montant prévu au bail");
    expect(t).toContain(`Le dépôt de garantie est restitué ${DELAI_RESTITUTION_DEPOT}`);
    expect(t).not.toMatch(/aucun versement enregistré|une fois versé/i);
  });

  it("Mon logement : conserve le montant d’un versement partiel connu", async () => {
    const t = await logement({}, 250);
    expect(t).toContain("Dépôt de garantie 250,00 € reçus sur 650,00 €");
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

/**
 * AUDIT CODEX DU 02/12/2026, LA-01 — « Préavis : la recommandation de LRAR devient trop exclusive ».
 *
 * La FAQ (« c'est elle qui fait courir le préavis »), la carte « Vous quittez le logement ? », la carte « Votre départ
 * est annoncé » et le message de l'annonce présentaient la lettre recommandée comme le seul moyen de donner congé. Or
 * l'article 15 I de la loi du 6 juillet 1989 (version en vigueur depuis le 29/07/2023, lue sur Légifrance le 03/12/2026 ;
 * même texte au recueil v6, réf. 02, et à l'art. 25-8 pour le meublé) : « Le congé doit être notifié par lettre
 * recommandée avec demande d'avis de réception, signifié par acte d'un commissaire de justice ou remis en main propre
 * contre récépissé ou émargement. Ce délai court à compter du jour de la réception de la lettre recommandée, de la
 * signification de l'acte du commissaire de justice ou de la remise en main propre. » Service-public.gouv.fr (F1168,
 * « Vérifié le 16 avril 2026 », lu le 03/12/2026) : une lettre non retirée ne fait pas courir le préavis.
 *
 * L'annonce faite dans Gerimmo reste une information du gestionnaire ou du bailleur, jamais le congé. Côté gestion, la
 * case du préavis réduit finissait sa liste par « … » : elle affiche les six cas, à la troisième personne.
 */
describe("LA-01 — le congé : trois modes de notification, l'annonce dans Gerimmo n'en est pas un", () => {
  const sansCommentaires = (code: string) => code.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/^\s*\/\/.*$/gm, "").replace(/\s+/g, " ");

  it("une seule formulation des trois modes, chacun avec le point de départ du préavis", () => {
    expect(MODES_NOTIFICATION_CONGE).toEqual([
      "par lettre recommandée avec avis de réception : le préavis court à compter du jour de sa réception (une lettre non retirée ne le fait pas courir) ;",
      "par acte de commissaire de justice : à compter du jour de la signification ;",
      "remis en main propre contre récépissé ou émargement : à compter du jour de la remise.",
    ]);
  });

  it("FAQ : les trois modes, la mise en garde sur la lettre non retirée, et l'annonce distinguée du congé", async () => {
    const t = texteDe(renderToStaticMarkup(await PageFaq(params)));
    const reponse = t.slice(t.indexOf("Comment donner mon congé ?"), t.indexOf("Mon assurance habitation"));
    expect(reponse).toContain("Votre congé se donne à votre bailleur de l'une de ces trois façons :");
    for (const mode of MODES_NOTIFICATION_CONGE) expect(reponse).toContain(texteDe(mode));
    expect(reponse).toContain("L'annonce de votre départ depuis Mon logement prévient votre bailleur, mais elle ne remplace pas le congé");
    expect(reponse).not.toContain("c'est elle qui fait courir le préavis");
    expect(reponse).not.toMatch(/^Comment donner mon congé \? Par lettre recommandée/);
  });

  it("carte fermée « Vous quittez le logement ? » : prévenir ici, puis donner congé par l'un des trois modes", () => {
    const t = texteDe(renderToStaticMarkup(createElement(CarteConge, { orgId: "org", enPreavis: false, dateFin: null, preavisMois: 3, intentionDu: null, interlocuteur: "bailleur" })));
    expect(t).toContain("Prévenez votre bailleur ici, puis donnez-lui votre congé : lettre recommandée avec avis de réception, acte de commissaire de justice ou remise en main propre contre récépissé ou émargement.");
    expect(t).not.toContain("envoyez votre congé par lettre recommandée");
  });

  it("carte « Votre départ est annoncé » : l'annonce n'est pas le congé ; les trois modes et leurs points de départ", () => {
    const t = texteDe(renderToStaticMarkup(createElement(CarteConge, { orgId: "org", enPreavis: false, dateFin: null, preavisMois: 3, intentionDu: "2026-12-01", interlocuteur: "gestionnaire" })));
    expect(t).toContain("Gestionnaire prévenu le 01/12/2026");
    expect(t).toContain("Donnez maintenant votre congé à votre gestionnaire : cette annonce ne le remplace pas.");
    for (const mode of MODES_NOTIFICATION_CONGE) expect(t).toContain(texteDe(mode));
    expect(t).toContain("À réception de votre congé, votre gestionnaire confirme la date de fin de bail");
    expect(t).not.toContain("Envoyez votre congé par lettre recommandée");
    expect(t).not.toContain("c'est elle qui fait courir");
  });

  it("formulaire « Annoncer votre départ » (ouvert au clic, lu dans le code) et message de l'annonce : plus de lettre recommandée exclusive", () => {
    const carte = sansCommentaires(readFileSync("src/app/locataire/[orgId]/logement/carte-conge.tsx", "utf8"));
    expect(carte).toContain("<ModesNotificationConge");
    expect(carte).not.toContain("elle ne remplace pas le courrier");
    expect(carte).toContain("L&apos;annonce faite ici prévient votre {interlocuteur}, elle ne remplace pas le congé");
    const action = sansCommentaires(readFileSync("src/app/actions/conge-locataire.ts", "utf8"));
    expect(action).not.toContain("envoyez maintenant votre lettre recommandée");
    expect(action).toMatch(/succes: `[^`]*Donnez-lui maintenant votre congé \(\$\{MODES_CONGE_EN_BREF\}\) : c'est lui qui fait courir le préavis\.`/);
    expect(MODES_CONGE_EN_BREF).toBe("lettre recommandée avec avis de réception, acte de commissaire de justice ou remise en main propre contre récépissé ou émargement");
  });

  it("gestion : le bandeau d'une annonce de départ dit que ce n'est pas le congé et cite les trois modes", () => {
    const page = sansCommentaires(readFileSync("src/app/agence/[orgId]/baux/[bailId]/page.tsx", "utf8")).replace(/&apos;/g, "'");
    expect(page).not.toContain("À réception de sa lettre recommandée");
    expect(page).toContain("Cette annonce n'est pas le congé. À réception du congé (lettre recommandée avec avis de réception, acte de commissaire de justice ou remise en main propre contre récépissé ou émargement), enregistrez-le ci-dessous avec sa date de réception, de signification ou de remise");
  });

  it("gestion : la liste des six cas existe à la troisième personne, mêmes cas que pour le locataire", () => {
    const gestion = motifsPreavisReduit("gestion");
    expect(motifsPreavisReduit("locataire")).toEqual(MOTIFS_PREAVIS_REDUIT);
    expect(gestion).toHaveLength(6);
    expect(gestion.join(" | ")).not.toMatch(/\bvotre\b|\bvous\b/);
    expect(gestion[3]).toBe(
      "ordonnance de protection au bénéfice du locataire, ou poursuites, procédure alternative aux poursuites ou condamnation (même non définitive) de son conjoint, partenaire de PACS ou concubin pour des violences au sein du couple ou sur un enfant qui vit habituellement avec lui",
    );
    for (const i of [0, 1, 2, 4, 5]) expect(gestion[i]).toBe(MOTIFS_PREAVIS_REDUIT[i]);
  });

  // Le refus d'une seconde annonce était reformulé ici ; depuis la migration 20261203110000, la base porte le bon texte
  // (tests/textes-conge-modes-motifs-base.test.ts) : plus aucune reformulation à l'écran.
  it("refus d'une seconde annonce : l'action passe le texte de la base tel quel, sans reformulation", () => {
    const action = sansCommentaires(readFileSync("src/app/actions/conge-locataire.ts", "utf8"));
    expect(action).not.toContain("reformulerRefusAnnonceDepart");
    expect(action).toContain("{ erreur: messageDeLaBasePourLocataire(sansJargon(error.message), await lireInterlocuteurLocataire(supabase, orgId)), valeurs }");
    const migration = readFileSync("supabase/migrations/20261203110000_textes_conge_modes_et_motifs.sql", "utf8");
    expect(migration).toContain("'Votre départ est déjà annoncé — votre gestionnaire confirmera la date de fin de bail à réception de votre congé'");
  });

  it("LA-02 — FAQ : le forfait n'est pas régularisé sur les dépenses réelles, mais son montant peut être révisé chaque année", async () => {
    // Audit Codex du 02/12/2026 (LA-02) : « Au forfait (meublé), rien ne bouge : le forfait est définitif. » effaçait la
    // révision annuelle. Loi du 6 juillet 1989, art. 25-10 (meublé) et 8-1 V (colocation), lus sur Légifrance le
    // 03/12/2026 : le forfait « ne peut donner lieu à complément ou à régularisation ultérieure » et « peut être révisé
    // chaque année aux mêmes conditions que le loyer principal » ; contrat type (recueil v6, note 10) : s'il est convenu.
    const t = texteDe(renderToStaticMarkup(await PageFaq(params)));
    const reponse = t.slice(t.indexOf("Ma provision de charges, ça couvre quoi ?"));
    expect(reponse).toContain(
      "Au forfait (possible en meublé ou en colocation), il n'y a pas de régularisation sur les dépenses réelles : ni remboursement, ni complément. Son montant peut toutefois être révisé chaque année, aux mêmes conditions que le loyer, si votre bail le prévoit.",
    );
    expect(reponse).not.toContain("rien ne bouge");
    expect(reponse).not.toContain("définitif");
  });

  it("aide du propriétaire : le locataire annonce son départ en ligne, il ne donne pas son congé en ligne", () => {
    const reponse = QUESTIONS.find((q) => q.question === "Comment mes locataires me joignent-ils ?")?.reponse ?? "";
    expect(reponse).not.toContain("donner son congé en ligne");
    expect(reponse).toContain("vous annoncer son départ (cette annonce ne remplace pas son congé)");
  });
});
