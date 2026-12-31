import { randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { simulerCanaux, type Canal, type Suivi } from "@/domaines/03-mise-en-location/canaux";
import { cycle, jour, offre, diagnostic } from "./exemple-annonce";

const courante = { ...cycle, version:4 };
const origine = "https://visites.example.invalid";
const premier: Canal = { organisationId:cycle.organisationId, destinationId:randomUUID(),
  active:true, contratActif:true, sansDepenseNouvelle:true, deduplication:true, mentionsCompatibles:true };
const second = { ...premier, destinationId:randomUUID() };
const horsAccord = { ...premier, destinationId:randomUUID(), contratActif:false };
const projection = { source:offre, aujourdHui:jour, version:4, etat:"ouverte", photos:[],
  supportCompatible:true, visite:{ ...cycle, codePublic:"OffreFictive5874", active:true } } as const;

test("deux intentions distinctes, aucune publication sur le troisième site, reprise de la seule réponse perdue", async () => {
  const acceptations = new Map<string,string>();
  const recevoir = vi.fn(async ({ cle, destinationId }: { cle:string; destinationId:string }, texte: string) => {
    const reference = acceptations.get(cle);
    if (reference) return reference;
    acceptations.set(cle, randomUUID());
    if (destinationId === premier.destinationId) throw new Error("Panne après acceptation " + texte);
    return acceptations.get(cle)!;
  });
  const relire = async () => ({ ...projection, canaux:[premier,second,horsAccord] });
  const initial = await simulerCanaux(courante, origine, relire, [], recevoir);
  expect(initial.blocages).toEqual([]);
  expect(initial.canaux.map(c => c.etat)).toEqual(["a_reprendre","confirmee","export"]);
  expect(recevoir.mock.calls.map(([i]) => i.destinationId)).toEqual([premier.destinationId,second.destinationId]);
  for (const [intention, texte] of recevoir.mock.calls) {
    expect(texte).toContain("820 € par mois charges comprises");
    expect(texte).not.toMatch(/secret@|Confidentielle/);
    expect(intention.cle).toBe(["03",cycle.organisationId,cycle.lotId,cycle.evenementVacanceId,
      cycle.revision,intention.destinationId,"publier",4].join(":"));
  }
  expect(acceptations.size).toBe(2);
  expect(JSON.stringify(initial)).not.toMatch(/Panne|820 €|Géorisques|privée/);
  const aSuivre = initial.canaux.filter((c): c is Suivi => "cle" in c);
  const reprise = await simulerCanaux(courante, origine, relire, aSuivre, recevoir);
  expect(recevoir.mock.calls[2][0]).toEqual(recevoir.mock.calls[0][0]);
  expect(reprise.canaux.map(c => c.etat)).toEqual(["confirmee","confirmee","export"]);
  expect(reprise.canaux[1]).toEqual(initial.canaux[1]);
  expect(reprise.canaux[0]).toMatchObject({ referenceDistante:acceptations.get(aSuivre[0].cle) });
  expect(acceptations.size).toBe(2);
  expect(await simulerCanaux(courante, origine, relire,
    reprise.canaux.filter((c): c is Suivi => "cle" in c), recevoir)).toEqual(reprise);
  expect(recevoir).toHaveBeenCalledTimes(3);
});

test("l'export reste manuel sans accord, activation, garantie de déduplication ou absence de dépense", async () => {
  const recevoir = vi.fn(async () => randomUUID());
  for (const cle of ["contratActif","active","deduplication","sansDepenseNouvelle"]) {
    const relire = async () => ({ ...projection, canaux:[{ ...premier, [cle]:false }] });
    const resultat = await simulerCanaux(courante, origine, relire, [], recevoir);
    expect(resultat.canaux).toEqual([{ destinationId:premier.destinationId, etat:"export" }]);
  }
  const relire = async () => ({ ...projection, canaux:[{ ...premier, mentionsCompatibles:false }] });
  expect((await simulerCanaux(courante, origine, relire, [], recevoir)).canaux)
    .toEqual([{ destinationId:premier.destinationId, etat:"incompatible" }]);
  expect(recevoir).not.toHaveBeenCalled();
});

test("avant de reprendre, recontrôler l'offre, le contrat et l'échéance du diagnostic", async () => {
  const recevoir = vi.fn(async () => "réponse non reconnue");
  const lecture = { ...projection, canaux:[premier] };
  const initial = await simulerCanaux(courante, origine, async () => lecture, [], recevoir);
  const suivi = initial.canaux.filter((c): c is Suivi => "cle" in c);
  expect(suivi[0].etat).toBe("a_reprendre");
  for (const modifiee of [null, { ...lecture, version:5 }, { ...lecture, etat:"retenue" as const },
    { ...lecture, source:{ ...offre, diagnostic:{ ...diagnostic, valableJusquAu:jour } } },
    { ...lecture, visite:{ ...lecture.visite, active:false } }]) {
    const sortie = await simulerCanaux(courante, origine, async () => modifiee, suivi, recevoir);
    expect(sortie.canaux).toEqual([]);
    expect(sortie.blocages.length).toBeGreaterThan(0);
  }
  const sansContrat = async () => ({ ...lecture, canaux:[{ ...premier, contratActif:false }] });
  expect((await simulerCanaux(courante, origine, sansContrat, suivi, recevoir)).canaux[0].etat).toBe("export");
  expect(recevoir).toHaveBeenCalledTimes(1);
});

test("refuser toute la liste avant le premier appel en cas de doublon ou de croisement entre organisations", async () => {
  const recevoir = vi.fn(async () => randomUUID());
  for (const canal of [premier, { ...second, organisationId:randomUUID() }, { ...second, destinationId:"invalide" }]) {
    const relire = async () => ({ ...projection, canaux:[premier,canal] });
    await expect(simulerCanaux(courante, origine, relire, [], recevoir)).rejects.toThrow("destinations");
  }
  const relire = async () => ({ ...projection, canaux:[premier,second] });
  const autre = { ...courante, organisationId:randomUUID() };
  expect((await simulerCanaux(autre, origine, relire, [], recevoir)).canaux).toEqual([]);
  const suivi: Suivi = { destinationId:second.destinationId, operation:"publier", version:4,
    cle:["03",autre.organisationId,cycle.lotId,cycle.evenementVacanceId,cycle.revision,second.destinationId,"publier",4].join(":"),
    etat:"confirmee", referenceDistante:randomUUID() };
  await expect(simulerCanaux(courante, origine, relire, [suivi], recevoir)).rejects.toThrow("suivi");
  expect(recevoir).not.toHaveBeenCalled();
});
