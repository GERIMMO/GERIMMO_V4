import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { connecterVers, debordementHorizontal, sansSyntheseAlertes } from "./aides";
import { baseApiFictive } from "./local/base-api-fictive";
import { creerEspaceLot61, creerLocataireLot61 } from "./local/lot61-locataires";

// CONGÉ PUIS CLÔTURE DU BAIL, DANS LE NAVIGATEUR DU PROPRIÉTAIRE (audit du 10/12/2026, ADM-16).
//
// Audit du 10/12 (ADM-16) : aucun parcours navigateur n'enregistrait un congé ni ne clôturait un bail ; les deux gestes
// n'étaient couverts qu'au niveau des fonctions. Ici, un propriétaire qui gère lui-même, sur téléphone, dans un espace
// fictif neuf (jamais un espace partagé avec un autre parcours) :
//   1. enregistre, depuis la fiche du bail, le congé que son locataire lui a remis il y a quatre mois (bail nu : préavis
//      de trois mois, donc échu depuis un mois) ; la fiche passe « Préavis » et dit la date de fin ;
//   2. tant que l'état des lieux de sortie n'est pas signé, la clôture n'est pas proposée (RM-3.11.2) ;
//   3. l'état des lieux de sortie signé (posé directement en base : sa signature a ses propres parcours), il clôture le
//      bail à la date du jour, proposée par défaut ; la fin du préavis est passée, aucune confirmation n'est demandée ;
//      la fiche passe « Terminé », la date de fin reste celle du congé et la sortie réelle est celle du jour.
// Les dates suivent les règles de la base : enregistrer_conge (date de réception + 3 mois en nu, côté locataire) et
// terminer_bail (sortie ni future, ni antérieure à l'entrée ; avant la fin du préavis, confirmation exigée).
// Base fictive locale uniquement ; rien n'est envoyé ; l'espace porte une marque unique et reste dans la base du banc,
// comme ceux des autres parcours du lot 61.

test.use({ storageState: { cookies: [], origins: [] }, actionTimeout: 15_000 });

test("le propriétaire enregistre le congé reçu puis clôture le bail une fois la sortie signée", async ({ page, baseURL }, info) => {
  test.setTimeout(180_000);
  baseApiFictive(process.env.SUPALOCAL_DB);
  expect(baseURL && new URL(baseURL).hostname).toMatch(/^(?:localhost|127\.0\.0\.1)$/);
  const db = new Client({ connectionString: process.env.SUPALOCAL_DB });
  await db.connect();
  try {
    const espace = await creerEspaceLot61(db, "proprietaire_direct", true);
    const locataire = await creerLocataireLot61(db, espace, "actif");
    // Le bail du lot 61 commence il y a trois mois : le congé reçu il y a quatre mois le précéderait. L'entrée est
    // reculée de deux ans (bail fictif propre à ce parcours, encore sans loyer appelé).
    await db.query("update baux set date_debut = (public.aujourdhui_paris() - interval '2 years')::date where id = $1", [locataire.bail]);
    const bailleur = randomUUID(), email = `bailleur-adm16-${bailleur}@example.invalid`, mot = `${randomUUID()}!A`;
    await db.query(`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,
      created_at,updated_at,confirmation_token,recovery_token,email_change,email_change_token_new,email_change_token_current)
      values('00000000-0000-0000-0000-000000000000',$1,'authenticated','authenticated',$2,extensions.crypt($3,extensions.gen_salt('bf')),now(),'{}','{}',now(),now(),'','','','','')`,
      [bailleur, email, mot]);
    await db.query("insert into memberships(organization_id,account_id,role) values($1,$2,'proprietaire_direct')", [espace.org, bailleur]);

    // Les dates, calculées par la base comme enregistrer_conge les calcule (jour de Paris).
    const { rows: [d] } = await db.query(`with r as (select (public.aujourdhui_paris() - interval '4 months')::date reception)
      select public.aujourdhui_paris()::text jour, to_char(public.aujourdhui_paris(), 'DD/MM/YYYY') jour_fr,
        reception::text reception, to_char(reception, 'DD/MM/YYYY') reception_fr,
        (reception + interval '3 months')::date::text effet, to_char((reception + interval '3 months')::date, 'DD/MM/YYYY') effet_fr
      from r`);

    const base = `/espace/${espace.org}`;
    const fiche = `${base}/baux/${locataire.bail}`;
    const entete = page.locator("main header").filter({ has: page.getByRole("heading", { level: 1 }) });
    const cloturer = page.getByRole("button", { name: "Clôturer le bail", exact: true });

    await sansSyntheseAlertes(page);
    await connecterVers(page, email, mot, base);

    // ── 1. Le congé reçu, enregistré depuis la fiche du bail (l'ancre ouvre l'onglet « Départ » et sa rubrique).
    await page.goto(`${fiche}#conge-date`);
    await expect(entete.getByText("Actif", { exact: true })).toBeVisible({ timeout: 30_000 });
    const formulaireConge = page.locator("form").filter({ has: page.getByRole("button", { name: "Enregistrer le congé", exact: true }) });
    await expect(formulaireConge.getByLabel("Donné par", { exact: true })).toHaveValue("locataire");
    await formulaireConge.getByLabel("Date de réception du congé", { exact: true }).fill(d.reception);
    await expect(formulaireConge).toContainText("Préavis appliqué : 3 mois (locataire, nu).");
    expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
    await formulaireConge.getByRole("button", { name: "Enregistrer le congé", exact: true }).click();

    // La fiche se met à jour : bail en préavis, date de fin, congé au dossier ; le formulaire de congé n'est plus proposé.
    await expect(entete.getByText("Préavis", { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(`Fin indiquée au ${d.effet_fr}`, { exact: true })).toBeVisible();
    const congeEnCours = page.locator('[data-slot="card"]').filter({ has: page.getByText("Congé en cours", { exact: true }) });
    await expect(congeEnCours).toContainText(`Donné par le locataire, reçu le ${d.reception_fr}, préavis 3 mois → effet le ${d.effet_fr}`);
    await expect(page.getByRole("button", { name: "Enregistrer le congé", exact: true })).toHaveCount(0);
    // ── 2. Sans état des lieux de sortie signé, la clôture n'est pas proposée ; l'annulation du congé l'est.
    await expect(cloturer).toHaveCount(0);
    await expect(congeEnCours.getByRole("button", { name: "Annuler le congé", exact: true })).toBeVisible();
    expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
    await congeEnCours.screenshot({ path: info.outputPath("conge-enregistre.png") });

    const apresConge = (await db.query(`select c.par, c.date_premiere_presentation::text reception, c.preavis_mois, c.date_effet::text effet,
        c.annule_le, b.etat, b.date_fin::text fin, l.etat lot
      from conges c join baux b on b.id = c.bail_id join lots l on l.id = b.lot_id where c.bail_id = $1`, [locataire.bail])).rows;
    expect(apresConge).toEqual([{ par: "locataire", reception: d.reception, preavis_mois: 3, effet: d.effet, annule_le: null, etat: "preavis", fin: d.effet, lot: "preavis" }]);

    // ── 3. L'état des lieux de sortie est signé (hors de ce parcours), puis la fiche est rouverte sur le départ.
    await db.query(`insert into etats_des_lieux(organization_id,bail_id,type,etat,date_edl,signe_le,personnes_presentes,observations)
      values($1,$2,'sortie','signe',public.aujourdhui_paris(),now(),'Le bailleur et la locataire','Néant')`, [espace.org, locataire.bail]);
    // Même document, autre ancre : le changement d'ancre ne recharge pas la page, le rechargement lit l'état des lieux signé.
    await page.goto(`${fiche}#sortie-bail`);
    await page.reload();
    // La date de sortie réelle est celle du jour, posée par défaut ; la fin du préavis est passée : pas de confirmation.
    const dateSortie = page.getByLabel("Date de sortie réelle du locataire", { exact: true });
    await expect(dateSortie).toHaveValue(d.jour, { timeout: 30_000 });
    await expect(page.getByLabel("Je confirme la clôture avant la fin du préavis.")).toHaveCount(0);
    expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
    await cloturer.click();

    // La fiche dit le bail terminé : la date de fin reste celle du congé, la sortie réelle est datée du jour.
    await expect(entete.getByText("Terminé", { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(`Fin indiquée au ${d.effet_fr} · Sortie enregistrée le ${d.jour_fr}`, { exact: true })).toBeVisible();
    await expect(cloturer).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Annuler le congé", exact: true })).toHaveCount(0);
    const conges = page.locator('[data-slot="card"]').filter({ has: page.getByText("Congés", { exact: true }) });
    await expect(conges).toContainText(`Donné par le locataire, reçu le ${d.reception_fr}, préavis 3 mois → effet le ${d.effet_fr}`);
    expect(await debordementHorizontal(page)).toBeLessThanOrEqual(1);
    await entete.screenshot({ path: info.outputPath("bail-cloture-entete.png") });
    await conges.screenshot({ path: info.outputPath("bail-cloture-conges.png") });

    const apresCloture = (await db.query(`select b.etat, b.date_fin::text fin, b.date_sortie_reelle::text sortie, l.etat lot, m.status adhesion
      from baux b join lots l on l.id = b.lot_id join memberships m on m.organization_id = b.organization_id and m.account_id = $2
      where b.id = $1`, [locataire.bail, locataire.compte])).rows;
    // Le lot redevient disponible ; le locataire sorti garde son espace en consultation (adhésion inactive).
    expect(apresCloture).toEqual([{ etat: "termine", fin: d.effet, sortie: d.jour, lot: "disponible", adhesion: "inactive" }]);
  } finally {
    await db.end();
  }
});
