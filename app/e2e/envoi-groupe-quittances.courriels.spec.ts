import { expect, test } from "@playwright/test";
import { Client } from "pg";
import { debordementHorizontal, sansSyntheseAlertes } from "./aides";
import { baseApiFictive } from "./local/base-api-fictive";
import { appelerTermeNonEchu, creerEspaceLot61, creerLocataireLot61 } from "./local/lot61-locataires";

test("l’aperçu exact précède l’envoi fictif et une adresse modifiée oblige à confirmer de nouveau", async ({ page, context, baseURL }, info) => {
  baseApiFictive(process.env.SUPALOCAL_DB);
  expect(new URL(baseURL!).origin).toMatch(/^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/);
  await context.route("**/*", (route) => ["localhost", "127.0.0.1"].includes(new URL(route.request().url()).hostname)
    ? route.continue() : route.abort());
  await sansSyntheseAlertes(page);
  const db = new Client({ connectionString: process.env.SUPALOCAL_DB });
  await db.connect();
  try {
    const espace = await creerEspaceLot61(db, "proprietaire_direct", true);
    const { org, lot, marque, bailleur } = espace;
    const initial = `camille-${marque}@example.invalid`;
    const nouvelleAdresse = `camille-maj-${marque}@example.invalid`;
    const autreAdresse = `sami-${marque}@example.invalid`;
    const compteBailleur = `bailleur-${marque}@example.invalid`;
    const motDePasseFictif = `Quittances-${marque}!A`;
    const { rows: [{ id: compte }] } = await db.query<{ id: string }>(`insert into auth.users
      (instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,
        created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current)
      values('00000000-0000-0000-0000-000000000000',gen_random_uuid(),'authenticated','authenticated',$1,
        extensions.crypt($2,extensions.gen_salt('bf')),now(),'{}','{}',now(),now(),'','','','','') returning id`,
    [compteBailleur, motDePasseFictif]);
    await db.query("insert into memberships(organization_id,account_id,role) values($1,$2,'proprietaire_direct')", [org, compte]);
    await db.query("update public.lots set nom='Appartement des Tilleuls' where id=$1", [lot]);
    const { rows: [{ id: autreLot }] } = await db.query<{ id: string }>(`insert into public.lots(organization_id,bien_id,nom,etat)
      select $1,bien_id,'Studio du Parc','disponible' from public.lots where id=$2 returning id`, [org, lot]);
    await db.query("insert into public.detentions(organization_id,lot_id,person_id,quote_part) values($1,$2,$3,100)", [org, autreLot, bailleur]);
    const camille = await creerLocataireLot61(db, espace, "actif");
    const sami = await creerLocataireLot61(db, { ...espace, lot: autreLot }, "actif");
    await db.query("update public.persons set prenom='Camille', nom='Moreau', email=$2 where id=$1", [camille.personne, initial]);
    await db.query("update public.persons set prenom='Sami', nom='Lefèvre', email=$2 where id=$1", [sami.personne, autreAdresse]);
    await db.query(`insert into public.consentements_documents_locataire(organization_id,person_id,account_id,adresse_email,quittances_electroniques)
      values($1,$2,$3,$4,true),($1,$5,$6,$7,true)`, [org, camille.personne, camille.compte, initial, sami.personne, sami.compte, autreAdresse]);
    await appelerTermeNonEchu(db, espace, camille.bail, 640);
    await appelerTermeNonEchu(db, espace, sami.bail, 180);

    const destinataires = new Set([initial, nouvelleAdresse, autreAdresse]);
    const courriers = async () => {
      const boite = await page.request.get("http://127.0.0.1:25520/messages");
      expect(boite.ok()).toBe(true);
      return (await boite.json() as { to: string[]; subject: string; html: string }[]).filter((m) => m.to.some((email) => destinataires.has(email)));
    };
    await page.goto(`/connexion?suite=${encodeURIComponent(`/espace/${org}/loyers`)}`);
    await page.locator("#email").fill(compteBailleur);
    await page.locator("#mot-de-passe").fill(motDePasseFictif);
    await page.evaluate(() => sessionStorage.setItem("gerimmo-synthese-alertes-vue", "1"));
    await page.getByRole("button", { name: "Se connecter", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Finances", exact: true })).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`/(?:espace|agence)/${org}/loyers$`));
    // Maquette du 30/12/2026 : la grille des loyers mène au tableau du mois et ouvre les cartes repliées qui le contiennent.
    await page.getByRole("link", { name: /^Envoyer les quittances d/ }).click();
    const preparer = page.getByRole("button", { name: /Préparer l’envoi.*1 quittance et 1 reçu/ });
    await preparer.click();
    const apercu = page.getByRole("region", { name: "Documents et destinataires" });
    const confirmer = apercu.getByRole("button", { name: "Confirmer l’envoi" });
    await apercu.getByRole("button", { name: "Annuler" }).click();
    await expect(apercu).toHaveCount(0);
    expect(await courriers()).toEqual([]);
    await preparer.click();
    await expect(apercu.getByRole("link", { name: /Quittance de loyer/ })).toBeVisible();
    await expect(apercu.getByRole("link", { name: /Reçu de paiement/ })).toBeVisible();
    await expect(apercu.getByText(initial, { exact: false })).toBeVisible();
    await expect(apercu.getByText(autreAdresse, { exact: false })).toBeVisible();
    await expect(apercu.getByRole("listitem")).toHaveCount(2);
    expect(await courriers()).toEqual([]);
    for (const width of [390, 768, 1440]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
      expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
      await apercu.screenshot({ path: info.outputPath(`apercu-${width}.png`), animations: "disabled", scale: "css" });
    }

    // Deux opérations sur un compte fictif : nouvelle adresse, puis accord explicite sur cette adresse.
    await db.query("update public.persons set email=$2 where id=$1", [camille.personne, nouvelleAdresse]);
    await db.query("update public.consentements_documents_locataire set adresse_email=$2 where person_id=$1", [camille.personne, nouvelleAdresse]);
    await confirmer.click();
    await expect(page.getByRole("alert").filter({ hasText: /liste d’envoi a changé/ })).toBeVisible();
    await expect(apercu.getByText(nouvelleAdresse, { exact: false })).toBeVisible();
    await expect(apercu.getByText(initial, { exact: false })).toHaveCount(0);
    expect(await courriers()).toEqual([]);
    await confirmer.click();
    await expect(page.getByRole("status").filter({ hasText: "2 documents envoyés." })).toBeVisible();
    const envoyes = await courriers();
    expect(envoyes).toHaveLength(2);
    expect(envoyes).toEqual(expect.arrayContaining([
      expect.objectContaining({ to: [nouvelleAdresse], subject: expect.stringMatching(/^Quittance de loyer/) }),
      expect.objectContaining({ to: [autreAdresse], subject: expect.stringMatching(/^Reçu de paiement/) }),
    ]));
    const { rows } = await db.query<{ id: string; email_envoye_at: string }>("select id,email_envoye_at from public.quittances where organization_id=$1", [org]);
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      expect(row.email_envoye_at).toBeTruthy();
      expect(envoyes.some((courrier) => courrier.html.includes(`/quittance/${row.id}`))).toBe(true);
    }
  } finally { await db.end(); }
});
