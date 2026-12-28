import { randomUUID } from "node:crypto";
import { chromium } from "@playwright/test";
import { ecranDomaine } from "../../socle/navigateur";
import { expect, test, vi } from "vitest";
import { avecBase, logement, session, url } from "../../socle/banc-intervention";
import { mesLogements } from "@/socle/interventions/acces";
import { executer } from "@/socle/interventions/commandes";
import { joindreAuBot } from "@/socle/interventions/bot";
import { declarerMonIncident } from "@/app/actions/incidents";

test("assistant photo • reprise privée et essai temporaire, du choix à la réponse perdue", async () => {
  const afficher = await ecranDomaine("07-incidents", "banc-photo.tsx");
  const navigateur = await chromium.launch({ executablePath: process.env.GERIMMO_CHROME || process.env.PLAYWRIGHT_CHROMIUM });
  try {
    const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=", "base64");
    const situations = [
      { temporaire: true, avecPhoto: true }, { temporaire: true, avecPhoto: false },
      { temporaire: false, avecPhoto: true }, { temporaire: false, avecPhoto: false },
    ];
    for (const viewport of [{ width: 390, height: 844 }, { width: 1440, height: 1000 }]) {
      for (const { temporaire, avecPhoto } of situations) {
        const page = await navigateur.newPage({ viewport });
        page.setDefaultTimeout(4000);
        const envois: string[] = [];
        await page.exposeFunction("situation", () => ({ temporaire, avecPhoto }));
        await page.exposeFunction("confirmer", (cle: string) => {
          envois.push(cle);
          if (envois.length === 1) throw new Error("Réponse perdue sur le banc");
        });
        await afficher(page);
        const dialogue = page.getByRole("region", { name: "Assistant de signalement" });
        await dialogue.waitFor();
        const messages = () => dialogue.innerText();
        const image = dialogue.getByRole("img", { name: "Votre photo avant envoi" });
        const verifierPhoto = async (presente: boolean) => {
          expect(await image.count()).toBe(presente ? 1 : 0);
          const texte = await messages();
          if (temporaire) {
            expect(texte).toContain("Actualiser efface l’image et les informations saisies.");
            expect(texte).not.toMatch(/retrouvé la photo|Photo enregistrée|conservée pour la reprise|Reprenons votre demande/);
          } else {
            expect(texte).not.toContain("Actualiser efface");
            if (presente) expect(texte).toContain("seule la photo sera conservée pour la reprise");
            else expect(texte).toContain("Montrez-moi le problème avec une photo.");
          }
        };
        await verifierPhoto(avecPhoto);
        if (avecPhoto && !temporaire) expect(await messages()).toContain("J’ai retrouvé la photo");
        const originale = avecPhoto ? await image.getAttribute("src") : null;
        const choisir = (type: string) => page.locator('input[type="file"]').setInputFiles({
          name: type === "image/png" ? "lavabo.png" : "refus.txt", mimeType: type,
          buffer: type === "image/png" ? png : Buffer.from("essai"),
        });
        await choisir("text/plain");
        const alerte = page.getByRole("alert");
        const refus = await alerte.innerText();
        if (temporaire) {
          expect(refus).toContain("JPEG ou PNG");
          expect(refus).not.toMatch(/actualisez|retrouver/);
        } else expect(refus).toContain("actualisez pour retrouver votre demande");
        await verifierPhoto(avecPhoto);
        if (avecPhoto) expect(await image.getAttribute("src")).toBe(originale);
        await choisir("image/png");
        await alerte.waitFor({ state: "hidden" });
        await expect.poll(() => image.evaluate(element => (element as HTMLImageElement).naturalWidth)).toBe(1);
        await verifierPhoto(true);
        expect(await image.getAttribute("src")).not.toBe(originale);
        expect(await messages()).toContain(temporaire ? "Image prête pour l’essai." : "Photo enregistrée.");
        await page.getByRole("button", { name: "Envoyer le signalement" }).click();
        const interruption = await alerte.innerText();
        if (temporaire) {
          expect(interruption).toContain("Réessayez sans actualiser la page");
          expect(interruption).not.toContain("actualisez pour consulter");
        } else expect(interruption).toContain("actualisez pour consulter son état");
        await page.getByRole("button", { name: "Réessayer" }).click();
        await dialogue.waitFor({ state: "detached" });
        const resultat = await page.getByRole("status").innerText();
        expect(resultat).toContain(temporaire ? "Signalement simulé" : "Retrouvez-le dans Mes demandes");
        if (temporaire) expect(resultat).not.toContain("Mes demandes");
        expect(envois).toHaveLength(2);
        expect(envois[0]).toBeTruthy();
        expect(envois[1]).toBe(envois[0]);
        await page.close();
      }
    }
  } finally { await navigateur.close(); }
}, 30000);

test("bot • l’ancienne action locataire refuse tout dépôt pendant le parcours intégré", async () => {
  const cible = "postgresql://postgres@127.0.0.1:55487/gerimmo_ci_socle";
  const local = {
    GERIMMO_PARCOURS_LOCAL: "1", SUPALOCAL_DB: cible, SOCLE_TEST_DB: cible,
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3100",
  };
  try {
    for (const [cle,valeur] of Object.entries(local)) vi.stubEnv(cle,valeur);
    expect(await declarerMonIncident(randomUUID(),{},new FormData())).toEqual({
      erreur: "Reprenez votre signalement avec l’assistant dans Mes demandes.",
    });
  } finally { vi.unstubAllEnvs(); }
});

test.skipIf(!url)("bot • photo privée avant confirmation, interruption, remplacement, réponse perdue et un seul événement", () =>
  avecBase(async pool => {
    const b = await logement(pool);
    const { organisationId, lotId, bailId } = b;
    const contexte = { organisationId,lotId,bailId };
    session.compte = b.locataire;
    const consulter = async () => (await mesLogements(pool,{ role: "locataire", organisationId }))[0]?.reprise;
    const fichier = new File([new Uint8Array(b.piece.contenu)],"absent-du-journal.png");
    const premier = await joindreAuBot(pool,contexte,b.saisie.cle,fichier);
    expect(premier.apercu).toMatch(/^data:image\/jpeg;base64,/);
    expect(await consulter()).toEqual(premier);
    expect((await pool.query("select id from socle.signalements where organization_id=$1",[organisationId])).rows).toEqual([]);
    session.compte = b.bailleur;
    expect((await mesLogements(pool,{ role: "bailleur",organisationId }))[0].reprise).toBeNull();
    session.compte = b.locataire;
    const photo = await joindreAuBot(pool,contexte,randomUUID(),fichier);
    const saisie = { ...b.saisie, urgent: false, cle: photo.cle, photoId: photo.photoId };
    expect(await consulter()).toEqual(photo);
    const envoyer = () => executer(pool,{ action: "signaler", saisie });
    await expect(executer(pool,{ action: "signaler", saisie: { ...b.saisie, photoId: premier.photoId } })).rejects.toThrow("Photo");
    await expect(executer(pool,{ action: "signaler", saisie: { ...saisie, cle: randomUUID() } })).rejects.toThrow("Photo");
    await expect(executer(pool,{ action: "signaler", saisie: { ...saisie, titre: "Autre entrée" } })).rejects.toThrow("refusé");
    await Promise.all([envoyer(),envoyer()]);
    expect(await consulter()).toBeNull();
    const suite = await joindreAuBot(pool,contexte,randomUUID(),fichier);
    await envoyer();
    expect(await consulter()).toEqual(suite);
    const { rows } = await pool.query(
      `select s.id,s.photo_id,s.demande->>'description' description,e.donnees
       from socle.signalements s join socle.evenements e on e.organization_id=s.organization_id and e.type='incident.signale'
       where s.organization_id=$1`,[organisationId]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ photo_id: photo.photoId, description: "", donnees: { incident_id: rows[0].id } });
    expect(JSON.stringify(rows[0].donnees)).not.toContain(photo.photoId);
  }));

test.skipIf(!url)("bot • impossible de reprendre ou confirmer à la place du locataire ou après retrait de ses droits", () =>
  avecBase(async pool => {
    const b = await logement(pool), autre = await logement(pool);
    const { organisationId, lotId, bailId } = b;
    const piece = new File([new Uint8Array(b.piece.contenu)],"avant.png");
    session.compte = b.locataire;
    const photo = await joindreAuBot(pool,{ organisationId, lotId, bailId },b.saisie.cle,piece);
    const envoyer = () => executer(pool,{ action: "signaler", saisie: { ...b.saisie, photoId: photo.photoId } });
    await pool.query("update public.memberships set status='inactive' where organization_id=$1 and account_id=$2",
      [organisationId,b.locataire]);
    for (const compte of [autre.locataire, b.bailleur, b.locataire]) {
      session.compte = compte;
      expect(await mesLogements(pool,{ role: "locataire",organisationId })).toEqual([]);
      await expect(envoyer()).rejects.toThrow("refusé");
    }
    expect((await pool.query("select id from socle.signalements where organization_id=$1",[organisationId])).rows).toEqual([]);
  }));
