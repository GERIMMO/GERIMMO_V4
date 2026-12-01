import { expect, test } from "@playwright/test";
import { buttonVariants } from "../src/components/ui/button";

for (const largeur of [390, 768, 1440]) {
  test(`les actions et alertes Maison partagent leur apparence à ${largeur} px`, async ({ page }, info) => {
    await page.setViewportSize({ width: largeur, height: 844 });
    await page.goto("/connexion");
    await page.evaluate(({ principal, secondaire, danger }) => {
      // Les variantes sont utilisées comme boutons et comme liens dans l'application.
      const planche = document.createElement("section");
      planche.className = "mx-auto my-8 grid max-w-lg gap-4 px-4";
      planche.innerHTML = `
        <div class="flex flex-wrap gap-3" style="--bouton-principal: #275071">
          <button class="${principal}">Enregistrer</button><a class="btn-or" href="#suite">Continuer</a>
          <button class="${secondaire}">Annuler</button><a class="btn-secondaire" href="#suite">Revenir</a>
          <button class="${danger}">Supprimer</button>
        </div>
        <div class="outil-alerte outil-alerte-info">Information sur le dossier</div>
        <div class="outil-alerte outil-alerte-attention">Attention, il manque une pièce.</div>
        <div class="outil-alerte outil-alerte-erreur">Le dossier est introuvable.</div>
        <p role="alert" data-alerte="erreur">L’enregistrement a échoué.</p>
      `;
      document.body.prepend(planche);
    }, {
      principal: buttonVariants(),
      secondaire: buttonVariants({ variant: "secondary" }),
      danger: buttonVariants({ variant: "destructive" }),
    });
    const style = (nom: string) => page.getByText(nom, { exact: true }).evaluate(element => {
      const css = getComputedStyle(element);
      return [css.backgroundColor, css.color, css.borderTopColor, css.borderRadius];
    });
    expect(await style("Enregistrer")).toEqual(await style("Continuer"));
    expect(await style("Annuler")).toEqual(await style("Revenir"));
    expect(await style("L’enregistrement a échoué.")).toEqual(await style("Le dossier est introuvable."));
    await page.screenshot({ animations: "disabled", scale: "css", style: "nextjs-portal { display: none; }", path: info.outputPath(`maison-${largeur}.png`) });
  });
}
