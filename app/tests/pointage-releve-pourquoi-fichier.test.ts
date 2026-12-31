/**
 * Pointage des loyers (propriétaire, Finances → Pointer mes loyers) — audit « concurrent hostile » du 01/12/2026,
 * constat 4.
 *
 * Constat : l'écran demandait un relevé CSV/OFX sans dire pourquoi un fichier plutôt qu'une connexion à la banque, que
 * des concurrents proposent. Un propriétaire pouvait croire à un écran inachevé, ou craindre un accès à son compte.
 *
 * Ce que fait réellement l'import (vérifié dans le code le 01/12/2026) : aucune connexion bancaire n'existe dans
 * l'application ; le fichier choisi est lu dans le navigateur (`fichier.arrayBuffer()`, `lireReleve`, sans appel réseau) ;
 * seules les lignes confirmées partent au serveur, qui en garde la date, le montant et le libellé.
 *
 * Attendu : une courte explication de ce choix, sans jargon, près du bouton d'import. Rendu serveur, sans navigateur.
 */
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/actions/pointage-loyers", () => ({ enregistrerPointage: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }), usePathname: () => "/", useSearchParams: () => new URLSearchParams() }));

import { PointageReleve } from "@/app/agence/[orgId]/loyers/pointage/pointage-releve";

const ORG = "3c1d1e95-3570-400b-8012-44530be145b1";
const texteDe = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/[  ]/g, " ").replace(/\s+/g, " ").trim();
const rendre = () => renderToStaticMarkup(createElement(PointageReleve, {
  orgId: ORG, base: `/espace/${ORG}`, encaissements: [], aujourdHui: "2026-12-01",
  appels: [{ appelId: "00000000-0000-4000-a000-000000000001", bailId: "b", lotNom: "T2", locataire: "Marc Durand", periode: "2026-11-01", echeance: "2026-11-05", resteCentimes: 80000 }],
}));
const EXPLICATION = "Pourquoi un fichier ? Thira ne se connecte pas à votre banque et ne vous demande jamais vos codes d’accès. Vous importez le relevé que vous avez vous-même téléchargé depuis votre banque, et rien n’est lu en dehors de ce fichier.";

describe("L'import du relevé dit pourquoi c'est un fichier", () => {
  it("l’explication reste accessible dans l’aide repliée, sans jargon", () => {
    const html = rendre();
    const aide = [...html.matchAll(/<details\b(?![^>]*\bopen\b)[^>]*>([\s\S]*?)<\/details>/g)]
      .find((bloc) => bloc[1].includes("data-pourquoi-fichier"));
    expect(texteDe(aide?.[1] ?? "")).toContain(`En savoir plus ${EXPLICATION}`);
    const texte = texteDe(html);
    for (const jargon of [/\bAPI\b/, /agrégat/i, /DSP2|PSD2/, /open banking/i, /synchronis/i]) expect(texte).not.toMatch(jargon);
  });

  it("elle est placée près du bouton d'import : juste après le champ de fichier, dans la même carte", () => {
    const html = rendre();
    const carte = html.slice(html.indexOf("1. Votre relevé"), html.indexOf("</section>"));
    const champ = carte.indexOf('id="releve-banque"');
    const explication = carte.indexOf("data-pourquoi-fichier");
    expect(champ).toBeGreaterThan(-1);
    expect(explication).toBeGreaterThan(champ);
    // Le champ est suivi de son indication courte et de la commande de dépliage.
    expect(texteDe(carte.slice(champ, explication).replace(/^[^>]*>/, "").replace(/<p[^>]*$/, ""))
      .replace(/Choisir le relevé|Aucun relevé choisi/g, "").trim())
      .toBe("Le rapprochement se fait à partir du fichier exporté par votre banque. En savoir plus");
  });

  it("le texte dit vrai : aucun appel réseau à la lecture du fichier, et aucune connexion bancaire dans l'application", () => {
    const ecran = readFileSync("src/app/agence/[orgId]/loyers/pointage/pointage-releve.tsx", "utf8");
    const releve = readFileSync("src/lib/releve-bancaire.ts", "utf8");
    expect(ecran).toContain("lireReleve(decoderReleve(await fichier.arrayBuffer()))");
    expect(ecran).not.toMatch(/\bfetch\(|new FormData/);
    expect(releve).not.toMatch(/\bfetch\(|XMLHttpRequest|^import /m);
  });
});
