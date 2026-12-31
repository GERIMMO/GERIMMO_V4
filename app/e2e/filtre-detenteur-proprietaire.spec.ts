import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { connecterVers, debordementHorizontal, sansSyntheseAlertes } from "./aides";

// PROPRIÉTAIRE : LE CHOIX D'UN DÉTENTEUR (nom propre, SCI) SUR CHAQUE ÉCRAN (31/12/2026).
//
// Un espace fictif, trois logements loués, un loyer du mois chacun :
//   - 800 € à Claire seule ; 650 € à la SCI seule ; 500 € à Claire et à la SCI, moitié chacune.
// Le parcours vérifie, à l'ordinateur puis au téléphone :
//   1. le tableau de bord d'un détenteur ne compte que son loyer, comme Finances, et dit que le loyer partagé n'est compté pour aucun ;
//   2. le choix suit le menu d'un écran à l'autre, passe par une fiche, et « Tout le patrimoine » l'enlève ;
//   3. chaque liste ne montre que ce qui revient au détenteur choisi.
// Tout est retiré à la fin.

test.use({ storageState: { cookies: [], origins: [] }, actionTimeout: 15_000 });

test("le détenteur choisi suit le menu et borne les montants et les listes", async ({ page }) => {
  test.setTimeout(240_000);
  const url = process.env.SUPALOCAL_DB;
  test.skip(!url || !/^postgres(?:ql)?:\/\/[^@]*@(?:localhost|127\.0\.0\.1):\d+\/gerimmo_ci_[a-z_]+_api$/.test(url), "Base API locale fictive requise");
  expect(["localhost", "127.0.0.1"]).toContain(new URL(process.env.E2E_BASE_URL ?? "http://localhost:3000").hostname);

  const db = new Client({ connectionString: url });
  await db.connect();
  const [ORG, compte, claire, sci, bien, lotA, lotB, lotC, camille, zoe, hugo, bailA, bailB, bailC] = Array.from({ length: 14 }, () => randomUUID());
  const email = `detenteur-${compte}@example.invalid`, motDePasse = randomUUID(), suffixe = lotA.slice(0, 6);
  const nomSci = `SCI TEST ${suffixe}`, nomClaire = `Claire Exemple ${suffixe}`;

  try {
    await db.query("begin");
    await db.query("insert into organizations(id,name,type,status,essai_fin,address_line1,postal_code,city) values($1,$2,'proprietaire_direct','essai',current_date+14,'2 rue de recette','75001','Paris')", [ORG, `TEST Détenteurs ${suffixe}`]);
    await db.query("insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values($1,'authenticated','authenticated',$2,extensions.crypt($3,extensions.gen_salt('bf')),now(),'{}','{}')", [compte, email, motDePasse]);
    await db.query("insert into memberships(organization_id,account_id,role) values($1,$2,'proprietaire_direct')", [ORG, compte]);
    await db.query("insert into persons(id,organization_id,nom,prenom,address_line1,postal_code,city) values($1,$3,$4,'Claire','2 rue de recette','75001','Paris'),($2,$3,$5,null,'2 rue de recette','75001','Paris')", [claire, sci, ORG, `Exemple ${suffixe}`, nomSci]);
    await db.query("insert into persons(id,organization_id,nom,prenom,email) values($1,$4,'Fictif','Camille','camille@example.invalid'),($2,$4,'Lambert','Zoé','zoe@example.invalid'),($3,$4,'Essai','Hugo','hugo@example.invalid')", [camille, zoe, hugo, ORG]);
    await db.query("insert into biens(id,organization_id,nom,type,address_line1,postal_code,city) values($1,$2,'TEST Immeuble','immeuble','1 rue de recette','75001','Paris')", [bien, ORG]);
    await db.query("insert into lots(id,organization_id,bien_id,nom,etat) values($1,$4,$5,'TEST Lot de Claire','loue'),($2,$4,$5,'TEST Lot de la SCI','loue'),($3,$4,$5,'TEST Lot partagé','loue')", [lotA, lotB, lotC, ORG, bien]);
    await db.query("insert into detentions(organization_id,lot_id,person_id,quote_part,date_debut) values($1,$2,$5,100,'2020-01-01'),($1,$3,$6,100,'2020-01-01'),($1,$4,$5,50,'2020-01-01'),($1,$4,$6,50,'2020-01-01')", [ORG, lotA, lotB, lotC, claire, sci]);
    for (const [bail, lot, locataire, loyer] of [[bailA, lotA, camille, 800], [bailB, lotB, zoe, 650], [bailC, lotC, hugo, 500]] as const) {
      await db.query("insert into baux(id,organization_id,lot_id,locataire_principal,type,etat,date_debut,loyer_hc,charges,jour_echeance) values($1,$2,$3,$4,'nu','actif',date_trunc('month',public.aujourdhui_paris())::date,$5,0,5)", [bail, ORG, lot, locataire, loyer]);
      await db.query("insert into appels_loyer(organization_id,bail_id,periode,date_echeance,loyer_hc,charges,montant_du) values($1,$2,date_trunc('month',public.aujourdhui_paris())::date,public.aujourdhui_paris(),$3,0,$3)", [ORG, bail, loyer]);
    }
    await db.query("commit");

    const pastille = (p: Page, nom: string) => p.locator("main:visible a.patrimoine-pastille").filter({ hasText: nom });
    const corps = page.locator("main:visible").first();
    const choix = new RegExp(`detenteur=${sci}`);

    // Ordinateur : le tableau de bord, puis Finances par le menu.
    await page.setViewportSize({ width: 1440, height: 900 });
    await sansSyntheseAlertes(page);
    await connecterVers(page, email, motDePasse, `/espace/${ORG}`);
    const bref = page.getByRole("region", { name: "Votre patrimoine en bref" });
    await expect(bref).toContainText(/sur 1\s950\s€/, { timeout: 30_000 });
    await pastille(page, nomSci).click();
    await expect(page).toHaveURL(choix);
    await expect(bref).toContainText(/sur 650\s€/);
    await expect(corps).toContainText(`${nomSci} : 1 bien, 2 lots.`);
    await expect(corps).toContainText("Un loyer n’est pas compté : le lot a plusieurs propriétaires");

    const menu = page.locator("aside nav.coquille-menu");
    await menu.getByRole("link", { name: "Finances" }).click();
    await expect(page).toHaveURL(new RegExp(`entite=${sci}`));
    await expect(pastille(page, nomSci)).toHaveAttribute("aria-current", "true");
    await expect(corps).toContainText(/Attendu\s*650,00\s€/);
    await expect(corps).not.toContainText(/1\s950,00\s€/);

    // Les listes : Zoé (lot de la SCI) et Hugo (lot partagé), jamais Camille.
    for (const [entree, chemin] of [["Personnes", "personnes"], ["Messages", "messages"], ["Biens et locations", "parc"], ["Documents", "documents"], ["Agenda", "agenda"], ["À faire", "alertes"], ["Incidents", "incidents"]]) {
      await menu.getByRole("link", { name: entree }).first().click();
      await expect(page).toHaveURL(new RegExp(`/${chemin}\\?detenteur=${sci}`));
      await expect(pastille(page, nomSci)).toHaveAttribute("aria-current", "true");
      if (chemin === "personnes" || chemin === "messages") {
        await expect(corps).toContainText("Zoé Lambert");
        await expect(corps).toContainText("Hugo Essai");
      }
      if (chemin === "parc") await expect(corps).toContainText("TEST Lot de la SCI");
      // Ce qui se lit à l'écran : les formulaires fermés (ajouter une personne, un rappel) proposent toujours tous les lots.
      await expect(corps).not.toContainText("Camille Fictif", { useInnerText: true });
      await expect(corps).not.toContainText("TEST Lot de Claire", { useInnerText: true });
    }

    // Une fiche ne porte pas le choix : le menu le garde pour la suite. « Tout le patrimoine » l'enlève partout.
    await menu.getByRole("link", { name: "Aide" }).click();
    await expect(page).toHaveURL(/\/faq$/);
    await menu.getByRole("link", { name: "Personnes" }).click();
    await expect(page).toHaveURL(choix);
    await pastille(page, "Tout le patrimoine").click();
    await expect(page).toHaveURL(/\/personnes$/);
    await expect(corps).toContainText("Camille Fictif");
    await menu.getByRole("link", { name: "Agenda" }).click();
    await expect(page).toHaveURL(/\/agenda$/);

    // Téléphone : la barre basse garde le choix, rien ne déborde.
    await page.setViewportSize({ width: 390, height: 844 });
    await pastille(page, nomClaire).click();
    await expect(page).toHaveURL(new RegExp(`detenteur=${claire}`));
    await page.locator("nav.coquille-basse").getByRole("link", { name: /^Finances/ }).click();
    await expect(page).toHaveURL(new RegExp(`entite=${claire}`));
    await page.locator("nav.coquille-basse").getByRole("link", { name: /^Tableau de bord/ }).click();
    await expect(page).toHaveURL(new RegExp(`detenteur=${claire}`));
    await expect(bref).toContainText(/sur 800\s€/);
    expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
  } finally {
    await db.query("rollback").catch(() => undefined);
    try {
      await db.query("begin");
      for (const bail of [bailA, bailB, bailC]) {
        await db.query("delete from relances where organization_id=$1 and bail_id=$2", [ORG, bail]);
        await db.query("delete from appels_loyer where bail_id=$1", [bail]);
        await db.query("delete from automation_events where organization_id=$1 and dossier_id=$2", [ORG, bail]);
      }
      await db.query("delete from detentions where lot_id in ($1,$2,$3)", [lotA, lotB, lotC]);
      await db.query("delete from baux where id in ($1,$2,$3)", [bailA, bailB, bailC]);
      await db.query("delete from lots where id in ($1,$2,$3)", [lotA, lotB, lotC]);
      await db.query("delete from biens where id=$1", [bien]);
      await db.query("delete from persons where id in ($1,$2,$3)", [camille, zoe, hugo]);
      await db.query("delete from memberships where organization_id=$1", [ORG]);
      await db.query("delete from persons where id in ($1,$2)", [claire, sci]);
      await db.query("delete from audit_log where organization_id=$1 or account_id=$2", [ORG, compte]);
      await db.query("delete from alerts where organization_id=$1", [ORG]);
      await db.query("delete from organizations where id=$1", [ORG]);
      await db.query("delete from auth.users where id=$1", [compte]);
      await db.query("commit");
    } catch (e) { await db.query("rollback"); throw e; } finally { await db.end(); }
  }
});
