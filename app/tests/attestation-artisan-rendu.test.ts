import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/actions/artisan", () => ({ deposerMaPiece: async () => ({}) }));

import { FormulairePiece } from "@/app/artisan/attestations/formulaire-piece";

const AIDE_VALIDITE = "La date « Valable jusqu’au » fait foi quand une personne recherche un artisan.";
const rendre = (typeSuggere: string) => renderToStaticMarkup(createElement(FormulairePiece, { typeSuggere }));

describe("la date de validité sur le dépôt d’une attestation artisan", () => {
  it.each(["decennale", "rc_pro"])("explique la date obligatoire de %s dès l’affichage du formulaire", (type) => {
    const html = rendre(type);
    const champ = html.match(/<input[^>]*name="expire_le"[^>]*>/)?.[0];
    const aide = champ?.match(/aria-describedby="([^"]+)"/)?.[1];
    expect(champ).toContain('required=""');
    expect(aide).toBeTruthy();
    expect(html).toContain(AIDE_VALIDITE);
    expect(html).toMatch(new RegExp(`<p[^>]*id="${aide}"[^>]*>${AIDE_VALIDITE}</p>`));
  });

  it("garde la date facultative pour une certification sans annoncer qu’elle fait foi", () => {
    const html = rendre("certification");
    const champ = html.match(/<input[^>]*name="expire_le"[^>]*>/)?.[0];
    expect(champ).toBeDefined();
    expect(champ).not.toContain('required=""');
    expect(champ).not.toContain("aria-describedby");
    expect(html).not.toContain(AIDE_VALIDITE);
  });
});
