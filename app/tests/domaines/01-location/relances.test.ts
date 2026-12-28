import { expect, test, vi } from "vitest";
import { actualiserRelance, verifierAvantRemise, type Bareme, type FileRelances,
  type IntentionRelance, type ReleveRelances, type Reste } from "@/domaines/01-location/relances";
import { acces, cible } from "./dossier-modele";

function ligne(ligneId = "avril", resteCentimes = 1200, echeance = "2027-04-04"): Reste {
  return { ...cible, ligneId, echeance, resteCentimes };
}

function seuils(): Bareme {
  return { rappel: { retardJours: 3, minimumCentimes: 1200 }, detail: { retardJours: 9, minimumCentimes: 2000 } };
}

function banc() {
  const releve: ReleveRelances = { ...cible, cycleId: "c1", aujourdhui: "2027-04-07",
    restes: [ligne()], bareme: seuils(), envoyes: [] };
  // File locale à une seule case pour ce bail. La lecture et le remplacement
  // sont synchrones. Aucun transport. Le journal des envois est distinct.
  const enAttente = new Map<string,IntentionRelance>();
  const actualiser = vi.fn<FileRelances["actualiser"]>(async (bail, calcul) => {
    expect(bail).toEqual(cible);
    const prochaine = calcul(releve);
    enAttente.clear();
    if (prochaine) enAttente.set(prochaine.cle,prochaine);
    return prochaine;
  });
  const file = { actualiser };
  const preparer = () => actualiserRelance(acces,cible,file);
  const verifier = (i: IntentionRelance) => verifierAvantRemise(acces,i,file);
  return { releve, enAttente, file, preparer, verifier };
}

test("un seul rappel au jour et au centime du seuil, puis une seule relance détaillée par cycle", async () => {
  const b = banc();
  const [un,deux] = await Promise.all([b.preparer(), b.preparer()]);
  expect(un).toEqual({ ...cible, cle: expect.any(String), cycleId: "c1", palier: "rappel",
    premiereEcheance: "2027-04-04", montantCentimes: 1200 });
  expect(deux).toEqual(un);
  expect([...b.enAttente.values()]).toEqual([un]);
  b.releve.envoyes = ["rappel"];
  expect(await b.preparer()).toBeNull();
  b.releve.aujourdhui = "2027-04-13";
  expect(await b.preparer()).toBeNull();
  b.releve.restes = [ligne(),ligne("autre",800,"2027-04-12")];
  const suite = await b.preparer();
  expect(suite).toMatchObject({ palier: "detail", montantCentimes: 2000, premiereEcheance: "2027-04-04" });
  expect(suite!.cle).not.toBe(un!.cle);
  expect(await b.verifier(un!)).toBeNull();
  expect(await b.verifier(suite!)).toEqual(suite);
  expect([...b.enAttente.values()]).toEqual([suite]);
  b.releve.envoyes = ["rappel","detail"];
  expect(await b.verifier(suite!)).toBeNull();
  expect(b.enAttente.size).toBe(0);
});

test("une première lecture tardive respecte l'ordre des deux paliers", async () => {
  const b = banc();
  b.releve.restes = [ligne("mars",7000,"2027-03-01")];
  expect(await b.preparer()).toMatchObject({ palier: "rappel", montantCentimes: 7000 });
  b.releve.envoyes = ["rappel"];
  expect((await b.preparer())?.palier).toBe("detail");
});

test.each([
  ["veille du seuil", [ligne("avril",5000,"2027-04-05")]],
  ["jour de l'échéance", [ligne("avril",5000,"2027-04-07")]],
  ["somme à venir", [ligne("avril",5000,"2027-04-08")]],
  ["somme soldée", [ligne("avril",0)]],
  ["un centime sous le seuil", [ligne("avril",1199)]],
  ["solde ancien et retard récent", [ligne("mars",0,"2027-03-01"),ligne("avril",2000,"2027-04-06")]],
  ["complément à venir", [ligne("avril",1199),ligne("mai",5000,"2027-05-01")]],
] as const)("relance annulée après relecture, %s", async (_, restes) => {
  const b = banc();
  const i = await b.preparer();
  b.releve.restes = restes;
  expect(await b.verifier(i!)).toBeNull();
  expect(b.enAttente.size).toBe(0);
});

test("paiements intervenus entre la préparation et la remise et changement de cycle", async () => {
  const b = banc();
  b.releve.restes = [ligne("avril",3400)];
  const i = await b.preparer();
  b.releve.restes = [ligne("avril",1600)];
  expect(await b.verifier(i!)).toEqual({ ...i, montantCentimes: 1600 });
  b.releve.cycleId = "c2";
  expect(await b.verifier(i!)).toBeNull();
  expect((await b.preparer())!.cle).not.toBe(i!.cle);
});

test("le passage à l'heure d'été ne décale pas la relance d'un jour", async () => {
  const b = banc();
  b.releve.restes = [ligne("mars",1200,"2027-03-27")];
  b.releve.aujourdhui = "2027-03-30";
  expect((await b.preparer())?.montantCentimes).toBe(1200);
});

test("ni montant plancher ni délai inventé en cas de configuration absente ou incohérente", async () => {
  const b = banc();
  const i = await b.preparer();
  for (const bareme of [null, { ...seuils(), rappel: { minimumCentimes: -1, retardJours: 1 } },
    { ...seuils(), detail: { minimumCentimes: 1, retardJours: 1 } },
    { ...seuils(), rappel: { minimumCentimes: 0.1, retardJours: 1 } }]) {
    b.releve.bareme = bareme;
    expect(await b.verifier(i!)).toBeNull();
    expect(b.enAttente.size).toBe(0);
  }
});

test("reprise sur la même clé après une interruption avant confirmation", async () => {
  const b = banc();
  const i = await b.preparer();
  b.file.actualiser.mockRejectedValueOnce(new Error("Panne de lecture"));
  await expect(b.verifier(i!)).rejects.toThrow("Panne de lecture");
  expect([...b.enAttente.values()]).toEqual([i]);
  expect(await b.verifier(i!)).toEqual(i);
  expect(b.releve.envoyes).toEqual([]);
});

test("R4, ni locataire ni garant ni compte inactif ne prépare une relance", async () => {
  const b = banc();
  for (const role of ["locataire","garant"] as const) {
    await expect(actualiserRelance({
      ...acces, lien: { ...acces.lien, role }, adhesion: { ...acces.adhesion, role },
    },cible,b.file)).rejects.toThrow("Accès refusé");
  }
  await expect(actualiserRelance(null,cible,b.file)).rejects.toThrow("Accès refusé");
  await expect(actualiserRelance({ ...acces, adhesion: { ...acces.adhesion, statut: "inactive" } },
    cible,b.file)).rejects.toThrow("Accès refusé");
  await expect(actualiserRelance(acces,{ ...cible,organisationId: "autre" },b.file)).rejects.toThrow("Accès refusé");
  await expect(actualiserRelance(acces,{ ...cible,bailId: "b2" },b.file)).rejects.toThrow("Accès refusé");
  expect(b.file.actualiser).not.toHaveBeenCalled();
});

test("R4, rejet du relevé étranger et de la ligne d'un autre bail", async () => {
  const b = banc();
  b.releve.organisationId = "autre";
  await expect(b.preparer()).rejects.toThrow("Accès refusé");
  b.releve.organisationId = cible.organisationId;
  b.releve.restes = [ligne(), { ...ligne("autre"), bailId: "b2" }];
  await expect(b.preparer()).rejects.toThrow("Accès refusé");
  expect(b.enAttente.size).toBe(0);
});

test("pas de calcul sur des lignes ambiguës, des centimes invalides ou une date impossible", async () => {
  const b = banc();
  for (const lignes of [[ligne(),ligne()], [ligne("avril",-50)], [ligne("avril",1.3)],
    [ligne(),ligne("mars",Number.MAX_SAFE_INTEGER)], [ligne("avril",7000,"2027-02-29")]]) {
    b.releve.restes = lignes;
    await expect(b.preparer()).rejects.toThrow();
    expect(b.enAttente.size).toBe(0);
  }
  b.releve.restes = [ligne()];
  b.releve.cycleId = " ";
  await expect(b.preparer()).rejects.toThrow("Historique");
});
