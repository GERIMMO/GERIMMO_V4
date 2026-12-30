import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import { baseApiFictive } from "./local/base-api-fictive";
import { debordementHorizontal } from "./aides";

async function etape(page: Page, numero: string) {
  await page.getByRole("button", { name: new RegExp("^Étape " + numero + " ") }).click();
}

test("Résidence des Acacias : de la première inscription à la quittance du même logement", async ({ page, context, baseURL }, info) => {
  test.setTimeout(240_000);
  baseApiFictive(process.env.SUPALOCAL_DB);
  const origine = new URL(baseURL!).origin;
  expect(origine).toMatch(/^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/);
  await context.route("**/*", route => ["localhost","127.0.0.1"].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort());
  const rappel = page.getByRole("dialog").filter({has:page.getByRole("link",{name:/Toutes les (?:alertes|demandes)/})});
  await page.addLocatorHandler(rappel, () => rappel.getByRole("button",{name:"Fermer",exact:true}).first().click());
  const email = "acacias-" + randomUUID() + "@example.invalid";
  const date = new Date().toLocaleDateString("en-CA",{timeZone:"Europe/Paris"});
  const debut = date.slice(0,7) + "-01";
  const suivant = () => page.getByRole("button",{name:"Suivant",exact:true}).click();
  const continuer = () => page.getByRole("button",{name:"Enregistrer et continuer",exact:true}).click();
  await page.goto("/inscription");
  for (const [nom,valeur] of [["Votre nom","Morel"],["Adresse e-mail",email]]) {
    await page.getByLabel(nom,{exact:true}).fill(valeur);
  }
  await page.getByRole("button",{name:"Ouvrir mon espace"}).click();
  await expect(page.getByText(/Vérifiez votre boîte mail/)).toBeVisible();
  const courriers = await (await page.request.get("http://127.0.0.1:25520/messages")).json() as {to:string[];html:string}[];
  const courrier = courriers.findLast(m => m.to.includes(email));
  const confirmation = new URL(courrier!.html.match(/href="([^"]*\/auth\/confirm[^"]*)"/)![1].replaceAll("&amp;","&"));
  expect(confirmation.origin).toBe(origine);
  await page.goto(confirmation.href);
  await page.getByRole("button",{name:/Confirmer mon adresse|Choisir mon mot de passe/}).click();
  // Les coordonnées utiles aux documents se complètent après vérification de l’e-mail.
  await page.locator("summary").filter({hasText:"Coordonnées et parrainage (facultatif)"}).click();
  for (const [nom,valeur] of [["Prénom","Élise"],["Adresse","3 rue des Acacias"],["Code postal","69003"],["Ville","Lyon"]]) {
    await page.getByLabel(nom,{exact:true}).fill(valeur);
  }
  const mot = randomUUID()+"!aA";
  await page.getByLabel("Nouveau mot de passe",{exact:true}).fill(mot);
  await page.getByLabel("Confirmation",{exact:true}).fill(mot);
  const acceptation = page.getByRole("checkbox",{name:/accepte les conditions/});
  if (await acceptation.count()) await acceptation.check();
  await page.getByRole("button",{name:"Créer mon espace",exact:true}).click();
  await page.waitForURL(/\/espace\/[a-f0-9-]{36}/);
  const espace = new URL(page.url()).pathname;
  // L’adresse aléatoire sert à isoler les inscriptions simultanées. Le contact
  // du bailleur imprimé sur les quittances est celui de son profil public.
  await page.goto(espace + "/profil");
  const profil = page.locator("form").filter({ has: page.getByLabel("Nom de votre espace") });
  await profil.getByLabel("Nom de votre espace").fill("Parc d’Élise Morel");
  await profil.getByLabel("E-mail de contact").fill("elise.morel@example.invalid");
  await profil.getByLabel("Téléphone", { exact: true }).fill("04 65 71 02 14");
  await profil.getByRole("button", { name: /^Suivant/ }).click();
  await profil.getByRole("button", { name: /^Suivant/ }).click();
  await profil.getByRole("button", { name: "Enregistrer mon profil" }).click();
  await expect(profil.getByText("Vos modifications ont bien été sauvegardées.")).toBeVisible();
  await page.goto(espace+"/parc/nouveau");
  for (const [nom,valeur] of [["Nom du bien *","Résidence des Acacias"],["Adresse *","9 rue des Acacias"],["Code postal","69003"],["Ville","Lyon"],["Année de construction","1998"],["Parties communes","Hall"],["Accès internet","Fibre"]]) {
    await page.getByLabel(nom,{exact:["Nom du bien *","Adresse *"].includes(nom)}).fill(valeur);
  }
  await suivant();
  await page.getByLabel(/Surface.*m²/).fill("42");
  await page.getByLabel("Nombre de pièces").fill("2");
  await page.getByRole("button",{name:"Créer le lot et continuer"}).click();
  await page.waitForURL(/\/lots\/[a-f0-9-]{36}/);
  const lot = new URL(page.url()).pathname;
  for(const [nom,valeur] of Object.entries({etage:"2",identifiant_fiscal:"123456789012",locaux_privatifs:"Séjour et chambre",description:"Balcon sur cour"})) {
    await page.locator("[name="+nom+"]:visible").fill(valeur);
  }
  await page.locator("select[name=chauffage]:visible").selectOption("Individuel : Électricité");
  await page.locator("select[name=eau_chaude]:visible").selectOption("Individuelle : Ballon électrique");
  await continuer();
  await expect(page.getByText("Étape 3 sur 6",{exact:true})).toBeVisible();
  await page.waitForLoadState("networkidle");
  await page.goto(espace+"/personnes");
  await page.getByRole("link",{name:"Créer une fiche"}).click();
  await page.getByRole("button",{name:/Locataire /}).click();
  for (const [id,v] of Object.entries({nom:"Rivière",prenom:"Sam",date_naissance:"1990-04-02",commune_naissance:"Lyon"})) await page.locator("#p-"+id).fill(v);
  await suivant();
  for (const [id,v] of Object.entries({email:"sam@example.invalid",address_line1:"8 rue des Acacias",postal_code:"69003",city:"Lyon"})) await page.locator("#p-"+id).fill(v);
  await suivant(); await suivant();
  await page.getByRole("button",{name:"Créer la fiche",exact:true}).click();
  await expect(page.getByText("La fiche est créée")).toBeVisible();
  // Audit du 01/12/2026 : le premier bail du logement se prépare depuis la fiche créée, sans repasser par le lot ; la
  // fiche y est proposée à l'étape des personnes, sans ressaisie ni recherche.
  await page.getByRole("button",{name:"Préparer son bail",exact:true}).click();
  await page.waitForURL(/\/baux\/[a-f0-9-]{36}/);
  const bail = new URL(page.url()).pathname;
  // La première étape annonce ce que le PDF et l'activation demanderont, et ce qui est déjà connu.
  const annonce = page.locator("[data-annonce-bail]");
  await expect(annonce).not.toHaveAttribute("open", "");
  await annonce.locator("summary").click();
  await expect(annonce).toContainText("Pour produire le PDF du bail");
  await expect(annonce).toContainText("Pour activer le bail");
  await expect(annonce.locator("summary")).toContainText(/\d+ éléments? déjà connus? sur \d+/);
  await expect(annonce.locator("li").filter({hasText:"Locataire(s)"})).toContainText("À choisir ou à créer");
  await expect(annonce.locator("li").filter({hasText:"Logement prêt à louer"})).toContainText("DPE absent ou expiré");
  await annonce.screenshot({path:info.outputPath("annonce-premier-bail.png")});
  expect(await debordementHorizontal(page)).toBe(0);
  await page.locator("[name=date_debut]:visible").fill(debut);
  await page.locator("[name=date_conclusion_prevue]:visible").fill(debut);
  await continuer(); await etape(page,"02");
  const choix=page.locator("#choix-bail-principal");
  await expect(choix.locator("option:checked")).toContainText("sam@example.invalid");
  await expect(page.getByText("Fiche créée dans « Personnes » : vérifiez-la, puis confirmez.")).toBeVisible();
  await page.getByRole("button",{name:"Utiliser ce locataire",exact:true}).click();
  await expect(choix).toBeHidden();
  // Partir créer la fiche complète d'un garant dans « Personnes » ramène d'office à cette étape, la fiche proposée.
  await page.getByRole("button",{name:"Ajouter un garant",exact:true}).click();
  await page.getByRole("link",{name:"Créer sa fiche complète dans « Personnes »",exact:true}).click();
  await page.waitForURL(/\/personnes\?retourBail=/);
  await expect(page.locator("[data-retour-bail]")).toContainText("une fois créée, vous revenez à l’étape « Personnes » du bail");
  for (const [id,v] of Object.entries({nom:"Rivière",prenom:"Claude",date_naissance:"1962-09-14",commune_naissance:"Lyon"})) await page.locator("#p-"+id).fill(v);
  await suivant();
  for (const [id,v] of Object.entries({email:"claude.riviere@example.invalid",address_line1:"3 rue des Tilleuls",postal_code:"69003",city:"Lyon"})) await page.locator("#p-"+id).fill(v);
  await suivant(); await suivant();
  await page.getByRole("button",{name:"Créer la fiche",exact:true}).click();
  await page.waitForURL(url => url.pathname === bail && url.hash === "#etape-bail-2");
  const garant=page.locator("#choix-bail-garant");
  await expect(garant.locator("option:checked")).toContainText("claude.riviere@example.invalid");
  await expect(page.getByLabel("Ce garant couvre",{exact:true}).locator("option:checked")).toContainText("Rivière");
  await page.getByRole("button",{name:"Ajouter ce garant",exact:true}).click();
  await expect(page.getByText("Garant ajouté au bail.")).toBeVisible();
  await etape(page,"04");
  for(const [nom,v] of Object.entries({loyer_hc:"600",charges:"40",depot_garantie:"2400",jour_echeance:"1"})) await page.locator("[name="+nom+"]:visible").fill(v);
  await page.locator("[name=precedente_location]:visible").selectOption("premiere");
  const fixation=page.locator("[name=fixation_loyer]");
  if (!await fixation.isVisible()) await fixation.locator("xpath=ancestor::details/summary").click();
  await fixation.selectOption("libre");
  await page.locator("[name=revision_irl]:visible").selectOption("false");
  await continuer();
  const champDepot = page.locator("#parcours-depot_garantie");
  const messageDepot = page.locator("#parcours-depot_garantie-erreur");
  await expect(messageDepot).toContainText(/plafond de 600/);
  await page.screenshot({path:info.outputPath("validation-depot.png")});
  await expect(champDepot).toBeFocused();
  await expect(messageDepot).toBeInViewport();
  await champDepot.fill("600");
  await continuer(); await expect(page.getByText("Étape 5 sur 7",{exact:true})).toBeVisible();

  await page.goto(lot+"?parcours=1&etape=diagnostics");
  for (const [nom,type] of [[/performance énergétique|DPE/i,"dpe"],[/état des risques|ERP/i,"erp"]] as const) {
    const ligne=page.locator("li:visible").filter({has:page.getByRole("button",{name:"Ajouter le fichier",exact:true})}).filter({hasText:nom}).last();
    await ligne.getByRole("button",{name:"Ajouter le fichier"}).click();
    const form=page.locator("form:visible").filter({has:page.locator("input[type=file]")});
    const piece=await context.newPage();
    await piece.setContent("<h1>Rapport "+type+"</h1><p>Résidence des Acacias. Spécimen de démonstration sans valeur contractuelle.</p>");
    await form.locator("input[type=file]").setInputFiles({name:type+".pdf",mimeType:"application/pdf",buffer:await piece.pdf()});
    await piece.close();
    await form.locator("[name=date_realisation]").fill(debut);
    if (type==="dpe") await form.locator("[name=classe_dpe]").selectOption("C");
    await form.getByRole("button",{name:"Déposer",exact:true}).click();await expect(form).toBeHidden();
  }
  await page.goto(lot);
  await page.getByRole("tab",{name:"Caractéristiques",exact:true}).click();
  await page.locator("summary").filter({hasText:"Gérer le statut du lot"}).click();
  await page.getByRole("button",{name:"Mettre en location",exact:true}).click();
  await expect(page.getByText(/Lot passé en « Disponible »/)).toBeVisible();
  await page.goto(bail); await etape(page,"07");
  const depot=page.locator("#bail-signe");
  const papier=await context.newPage();
  await papier.setContent("<h1>Contrat de location</h1><p>Élise Morel et Sam Rivière — 9 rue des Acacias. Spécimen sans valeur contractuelle.</p>");
  await depot.locator("#depot-bail-signe").setInputFiles({name:"Contrat-Acacias.pdf",mimeType:"application/pdf",buffer:await papier.pdf()});
  await papier.close();
  await depot.getByRole("button",{name:"Déposer le bail signé"}).click();
  await expect(page.getByText("Actif",{exact:true}).first()).toBeVisible();
  await page.goto(bail+"#loyers");
  await page.getByRole("button",{name:"Générer l’échéancier",exact:true}).click();
  await expect(page.locator("#loyers")).toContainText("1 terme appelé");
  await page.goto(espace+"/loyers");
  await page.locator("summary").filter({hasText:/^Voir le loyer /}).click();
  await page.getByRole("button",{name:/^Encaisser 640/}).click();
  const lien=page.locator('a[href^="/quittance/"]:visible').first();
  const [document]=await Promise.all([context.waitForEvent("page"), lien.click()]);
  const cadre=document.frameLocator("iframe").last().locator("body");
  await expect(cadre).toContainText("640,00");
  await expect(cadre).toContainText("elise.morel@example.invalid");
  await expect(cadre).toContainText("04 65 71 02 14");
  await expect(cadre).not.toContainText(email);
  for (const mention of ["Morel","Rivière","Résidence des Acacias","600,00","40,00",bail.split("/").at(-1)!.slice(0,8).toUpperCase()]) await expect(cadre).toContainText(mention);
  // Le navigateur sans imprimante doit ouvrir l’impression du document contractuel lui-même.
  const imprimer = document.getByRole("button", { name: /Imprimer ou enregistrer en PDF/ });
  await expect(imprimer).toBeEnabled();
  const cadreImprime = document.locator("iframe").last();
  await cadreImprime.evaluate((element: HTMLIFrameElement) => {
    const fenetre = element.contentWindow;
    if (!fenetre) throw new Error("Le cadre de la quittance n’est pas disponible.");
    const imprimerNatif = fenetre.print.bind(fenetre);
    fenetre.print = () => {
      element.dataset.appelsImpression = String(Number(element.dataset.appelsImpression || 0) + 1);
      imprimerNatif();
    };
  });
  await imprimer.click();
  await expect(cadreImprime).toHaveAttribute("data-appels-impression", "1");
  await document.waitForLoadState("networkidle");
  expect(await debordementHorizontal(page)).toBe(0);
  await document.screenshot({path:info.outputPath("quittance-acacias.png"),fullPage:true,animations:"disabled"});
  const impression=await context.newPage();
  await impression.setContent(await cadre.locator("..").evaluate(e=>e.outerHTML));
  const pdf=await impression.pdf({path:info.outputPath("quittance-acacias.pdf"),format:"A4"});
  expect(pdf.subarray(0,5).toString()).toBe("%PDF-");
});
