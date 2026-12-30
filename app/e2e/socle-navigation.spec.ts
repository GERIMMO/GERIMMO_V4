import { expect, test } from "@playwright/test";
import { adresseEssai, ouvrirEssai } from "./local/essai-guide";

test("aperçu public • saisie fictive sans compte et sans envoi", async ({ page }) => {
  await page.goto("/outils/comparateur-gli-visale");
  await expect(page.getByTestId("cmp-gli-manque")).toContainText("le loyer");
  await page.locator("#cmp-loyer").fill("950");
  await expect(page.getByTestId("cmp-gli-manque")).not.toContainText("le loyer");
  await page.locator("#cmp-loyer").clear();
  await expect(page.getByTestId("cmp-gli-manque")).toContainText("le loyer");
});

test("l’essai guidé reste introuvable hors recette", async ({ page }) => {
  await page.goto(adresseEssai);
  // Next peut commencer à envoyer la page avant le refus. Vérifier le contenu.
  await expect(page.getByRole("heading", { name: "Cette page est introuvable" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Loyer et quittance|Incident et facture/ })).toHaveCount(0);
});

test("le lien de mise en location ne peut pas activer un aperçu ordinaire", async ({ page }) => {
  await page.goto(adresseEssai + "?parcours=location");
  await expect(page.getByRole("heading", { name: "Cette page est introuvable" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Voir l’annonce" })).toHaveCount(0);
});

// Le travail de compilation dispose du build. Le travail de développement
// vérifie le refus ci-dessus sans démarrer de serveur à partir d'un ancien build.
if (process.env.E2E_USE_BUILD === "1") {
  test("le lien de recette ouvre seulement l’offre fictive et la reprise de diffusion", async ({ page }) => {
    await ouvrirEssai(page);
    await page.getByRole("link", { name: "Mises en location" }).click();
    await page.getByRole("button", { name: "Voir l’annonce" }).click();
    await expect(page.getByRole("main")).toContainText(/820\s*€ par mois/);
    await expect(page.getByText("Site 2 · Réponse perdue")).toBeVisible();
    await page.getByRole("button", { name: "Réessayer", exact: true }).click();
    await expect(page.getByText("Publications sans doublon · 2")).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: "Voir l’annonce" })).toBeVisible();
    await expect(page.getByText("Publications sans doublon · 2")).toHaveCount(0);
  });

  test("l’essai guidé ouvre les deux parcours sur la copie locale de recette", async ({ page }) => {
    await ouvrirEssai(page);
    await page.getByRole("button", { name: /Loyer et quittance/ }).click();
    await expect(page.getByRole("button", { name: /Enregistrer 300/ })).toBeVisible();
    await page.getByRole("button", { name: /Revenir aux deux/ }).click();
    await page.getByRole("button", { name: /Incident et facture/ }).click();
    await expect(page.getByRole("button", { name: /Signaler la fuite/ })).toBeVisible();
    const envois: { methode: string; url: string; contenu: string | null }[] = [];
    page.on("request", r => {
      if (!["GET","HEAD"].includes(r.method())) envois.push({ methode: r.method(), url: r.url(), contenu: r.postData() });
    });
    const ouvrirAssistant = async () => {
      await page.getByRole("button", { name: /Démarrer avec l’assistant/ }).click();
      await expect(assistant).toContainText("Actualiser efface l’image et les informations saisies.");
      await expect(photo).toHaveAttribute("src", /^data:image\/svg\+xml/);
    };
    const assistant = page.getByRole("region", { name: "Assistant de signalement" });
    const photo = assistant.getByRole("img", { name: "Votre photo avant envoi" });
    const verifierEssai = async () => {
      await expect(assistant).toContainText("Actualiser efface l’image et les informations saisies.");
      await expect(assistant).not.toContainText(/retrouvé la photo|Photo enregistrée|conservée pour la reprise/);
      await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    };
    await ouvrirAssistant();
    const dessin = await photo.getAttribute("src");
    const fichier = assistant.getByLabel("Changer la photo");
    await fichier.setInputFiles({ name: "erreur.txt", mimeType: "text/plain", buffer: Buffer.from("Essai") });
    await expect(assistant.getByRole("alert")).toContainText("Choisissez un fichier JPEG ou PNG");
    await expect(photo).toHaveAttribute("src", dessin!);
    await verifierEssai();
    await fichier.setInputFiles({
      name: "lavabo.png", mimeType: "image/png",
      buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64"),
    });
    await expect(photo).toHaveAttribute("src", /^blob:/);
    await expect(assistant.getByRole("alert")).toHaveCount(0);
    await verifierEssai();
    const piece = assistant.getByLabel("Pièce (facultatif)");
    await piece.fill("Cuisine");
    expect(envois).toEqual([]);
    await page.reload();
    await page.getByRole("button", { name: /Incident et facture/ }).click();
    await ouvrirAssistant();
    await expect(photo).toHaveAttribute("src", dessin!);
    await expect(piece).toHaveValue("");
    await verifierEssai();
    // Seule l'actualisation compte une visite de la page, jamais le contenu du formulaire.
    expect(envois).toEqual([{ methode: "POST", url: new URL("/api/visite",page.url()).href, contenu: adresseEssai }]);
  });

  for (const desaccord of [false, true]) {
    const chemin = desaccord ? "accord du bailleur après alerte" : "réservation automatique";
    test("essai guidé • " + chemin, async ({ page }) => {
      await ouvrirEssai(page);
      const bouton = (name: RegExp) => page.getByRole("button", { name }).click();
      await bouton(/Incident et facture/);
      await bouton(/Signaler la fuite/);
      await page.getByRole("radio").first().check();
      await page.getByRole("checkbox").check();
      await bouton(/Confirmer le choix/);
      const date = page.locator('input[name="jour"]');
      const jour = await date.inputValue();
      const horaires = async (debut: string, fin: string) => {
        await page.locator('input[name="debut"]').fill(debut);
        await page.locator('input[name="fin"]').fill(fin);
      };
      if (desaccord) await horaires("14:00", "15:00");
      await bouton(/Enregistrer mes disponibilités/);
      if (desaccord) {
        await expect(page.getByText("Rôle simulé · Bailleur")).toBeVisible();
        await expect(page.getByRole("heading", { name: "Rendez-vous à arbitrer" })).toBeVisible();
        await date.fill(jour);
        await horaires("15:00", "16:00");
        await page.getByRole("checkbox").check();
        await bouton(/Enregistrer l’accord/);
      }
      await expect(page.getByRole("heading", { name: "Rendez-vous confirmé" })).toBeVisible();
      await expect(page.getByText(desaccord ? /15:00 – 16:00/ : /10:00 – 11:00/)).toBeVisible();
      await expect(page.getByRole("heading", { name: "Rendez-vous à arbitrer" })).toHaveCount(0);
    });
  }

  for (const cas of ["silence", "réserves", "accord"] as const) {
    test("essai complet • assistant, horaires, " + cas + " et décision sur la facture", async ({ page }) => {
      await ouvrirEssai(page);
      const envois: string[] = [];
      page.on("request", r => { if (!["GET","HEAD"].includes(r.method())) envois.push(r.method()); });
      const bouton = (name: RegExp) => page.getByRole("button", { name });
      const texte = (t: string) => page.getByText(t, { exact: true });
      const largeur = async () => {
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      };
      await bouton(/Incident et facture/).click();
      await bouton(/Démarrer avec l’assistant/).click();
      await expect(page.getByRole("img", { name: "Votre photo avant envoi" })).toBeVisible();
      const assistant = page.getByRole("region", { name: "Assistant de signalement" });
      await expect(assistant).toContainText("Image prête pour l’essai.");
      await expect(assistant).not.toContainText(/retrouvé la photo|Photo enregistrée|conservée pour la reprise/);
      await largeur();
      if (cas === "silence") {
        await page.getByLabel("Pièce (facultatif)").fill("Salle d’eau");
        await bouton(/Envoyer le signalement/).click();
        await expect(page.getByRole("region", { name: "Assistant de signalement" }).getByRole("alert")).toContainText("la pièce et l’élément");
        await page.getByLabel("Élément (facultatif)").fill("Lavabo");
      }
      await bouton(/Envoyer le signalement/).click();
      await expect(texte("Signalement de Lou reçu avec l’image d’essai.")).toBeVisible();
      if (cas === "silence") await expect(texte("Pièce · salle d’eau — Élément · lavabo")).toBeVisible();
      await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
      await page.getByRole("radio", { name: /Alpha/ }).check();
      await page.getByRole("checkbox", { name: /mon choix/ }).check();
      await bouton(/Confirmer le choix/).click();
      await expect(texte("Rôle simulé · Artisan")).toBeVisible();
      const jour = await page.locator('input[name="jour"]').inputValue();
      await page.locator('input[name="debut"]').fill("10:15");
      await bouton(/Enregistrer mes disponibilités/).click();
      await expect(texte("Rôle simulé · Locataire")).toBeVisible();
      await expect(texte("Rendez-vous confirmé")).toHaveCount(0);
      await bouton(/Enregistrer mes disponibilités/).click();
      await expect(page.getByText(/Plomberie Alpha.*10:15 – 11:00/)).toBeVisible();
      await bouton(/Simuler la fin des travaux/).click();
      await expect(texte("Réponse des occupants attendue")).toBeVisible();
      // Contrôle indépendant de l’horloge des boutons, y compris si Paris change d’heure.
      // Le navigateur d’essai est réglé sur Europe/Paris.
      const echeance = await page.evaluate(jour =>
        new Date(Date.parse(jour + "T11:00") + 168 * 3600000).toISOString(),jour);
      await expect(page.getByRole("region", { name: "Retour sur les travaux" }).locator("time"))
        .toHaveAttribute("datetime", echeance);
      await largeur();
      if (cas !== "silence") {
        if (cas === "réserves") {
          await page.getByLabel("J’ai des réserves").check();
          await page.getByLabel("Ce qui reste à corriger").fill("Le joint fuit encore");
        } else await page.getByLabel("Les travaux sont terminés").check();
        await bouton(/Envoyer mon constat/).click();
      }
      if (cas !== "accord") {
        await bouton(/Avancer de 6 jours/).click();
        await expect(texte("Il reste une heure avant la fin des sept jours.")).toBeVisible();
        await expect(page.getByText(/Validation tacite/)).toHaveCount(0);
        await bouton(/Avancer d’une heure/).click();
      }
      if (cas === "silence") await expect(texte("Validation tacite d’essai après sept jours")).toBeVisible();
      if (cas === "réserves") {
        await expect(texte("Réserve · Le joint fuit encore")).toBeVisible();
        await expect(page.getByText(/Validation tacite/)).toHaveCount(0);
      }
      if (cas === "accord") await expect(texte("Travaux confirmés par les occupants")).toBeVisible();
      await expect(texte("Facture validée")).toHaveCount(0);
      await bouton(/Examiner la facture/).click();
      await expect(texte("Rôle simulé · Bailleur")).toBeVisible();
      await expect(bouton(/Enregistrer la décision/)).toBeDisabled();
      if (cas === "réserves") {
        await expect(page.getByText(/Réserves du locataire maintenues/)).toBeVisible();
        await page.getByLabel("Refuser la facture").check();
        await page.getByLabel("Motif du refus").fill("Exemple fictif");
        await bouton(/Enregistrer la décision/).click();
        await bouton(/Simuler un nouveau dépôt/).click();
        await expect(page.getByText(/version 2/)).toBeVisible();
      }
      await page.getByLabel("Valider la facture").check();
      await bouton(/Enregistrer la décision/).click();
      await expect(texte("Facture validée")).toHaveCount(0);
      await page.getByLabel(/Je confirme la version/).check();
      await bouton(/Enregistrer la décision/).click();
      await expect(page.getByText(/Aucun paiement effectué/)).toBeVisible();
      await bouton(/Reprendre le suivi/).click();
      await expect(page.getByRole("listitem").filter({ hasText: "Facture validée" })).toHaveCount(1);
      if (cas === "silence") await expect(texte("Pièce · salle d’eau — Élément · lavabo")).toBeVisible();
      if (cas === "réserves") await expect(page.getByText(/Réserves du locataire maintenues/)).toBeVisible();
      await largeur();
      expect(envois).toEqual([]);
      await page.reload();
      await expect(texte("Tester les parcours")).toBeVisible();
      await expect(texte("Facture validée")).toHaveCount(0);
    });
  }
}
