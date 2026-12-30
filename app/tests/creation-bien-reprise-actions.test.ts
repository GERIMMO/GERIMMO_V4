import {beforeEach,expect,it,vi} from 'vitest';
const m = vi.hoisted(() => ({
  rpc: vi.fn(), from: vi.fn(), verifier: vi.fn(), redirect: vi.fn(),
  lireBien: vi.fn(), lireLots: vi.fn(), ban: vi.fn(), update: vi.fn(), filtreMaj: vi.fn(),
  lireMaj: vi.fn(), zonage: vi.fn(),
}));
vi.mock('@/lib/ged-acces',()=>({verifierGerant:m.verifier}));
vi.mock('next/cache',()=>({revalidatePath:vi.fn()}));
vi.mock('next/navigation',()=>({redirect:m.redirect}));
vi.mock('@/lib/ged-depot',()=>({deposerFichierGed:vi.fn()}));
vi.mock('@/lib/zone-tendue-commune',()=>({deduireZoneTendueBien:m.zonage}));
vi.mock("@/lib/validation-adresse-bien", async (original) => ({
  ...(await original<typeof import("@/lib/validation-adresse-bien")>()), verifierAdresseBien: m.ban,
}));
import {creerBien, modifierBien} from '@/app/actions/parc';
const cle='48d3f344-e341-4b50-977a-cc06c07eebfa';
function saisie(){const f=new FormData();for(const [k,v] of Object.entries({creation_id:cle,nom:'TEST Reprise',type:'appartement',address_line1:'1 rue TEST',postal_code:'75001',city:'Paris',annee_construction:'1990',parties_communes:'Hall',acces_tic:'Fibre',surface_m2:'42.25',pieces:'2',lots:JSON.stringify([{nom:'TEST Lot',surface:'42.25',pieces:'2'}])}))f.set(k,v);return f;}
beforeEach(() => {
  vi.resetAllMocks();
  m.verifier.mockResolvedValue({ supabase: { rpc: m.rpc, from: m.from }, user: { id: "user-test" }, role: "admin_agence" });
  m.redirect.mockImplementation((url) => { throw Error("REDIRECT:" + url); });
  m.lireBien.mockResolvedValue({ data: null, error: null });
  m.lireLots.mockResolvedValue({ data: [{ id: "lot-unique" }], error: null });
  m.ban.mockResolvedValue(null);
  m.zonage.mockResolvedValue(null);
  m.update.mockReturnValue({ eq: m.filtreMaj.mockReturnThis(), select: m.lireMaj });
  m.lireMaj.mockResolvedValue({ data: [{ id: "bien-unique" }], error: null });
  m.from.mockReturnValue({
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), neq: vi.fn().mockReturnThis(),
    maybeSingle: m.lireBien, limit: m.lireLots, update: m.update,
  });
});
it('un refus apres insertion conserve toutes les saisies et la cle, sans ecriture complementaire separee',async()=>{
 m.rpc.mockResolvedValue({data:null,error:{message:'Panne TEST apres insertion'}});const f=saisie();const retour=await creerBien('org-test',{},f);
 expect(retour.erreur).toContain('même demande');expect(retour.valeurs).toEqual(Object.fromEntries(f));expect(m.update).not.toHaveBeenCalled();expect(m.rpc).toHaveBeenCalledOnce();expect(m.rpc.mock.calls[0][0]).toBe('creer_bien_verifie');
});
it.each(["erreur", "exception", "sans zonage historique"])("confirmation perdue (%s) : reprend le bien malgré une panne IGN et un changement de zonage", async (mode) => {
  m.zonage.mockResolvedValue(false);
  m.rpc.mockImplementation(async (_nom, args) => {
    const creationRequete = { ...args.p_saisie };
    if (mode === "sans zonage historique") delete creationRequete.zone_tendue;
    m.lireBien.mockResolvedValue({ data: { id: "bien-unique", creation_requete: creationRequete }, error: null });
    if (mode === "exception") throw Error("réponse perdue");
    return { data: null, error: { message: "réponse perdue" } };
  });
  const retour = await creerBien("org-test", {}, saisie());
  expect(retour.valeurs?.creation_id).toBe(cle);
  m.ban.mockResolvedValue({ champErreur: "address_line1", erreur: "IGN en panne" });
  m.zonage.mockResolvedValue(true);
  await expect(creerBien("org-test", retour, saisie())).rejects.toThrow("REDIRECT:/agence/org-test/parc/bien-unique/lots/lot-unique");
  expect(m.rpc).toHaveBeenCalledOnce();
  expect(m.rpc.mock.calls[0][1].p_creation).toBe(cle);
  expect(m.rpc.mock.calls[0][1].p_saisie.zone_tendue).toBe(false);
  expect(m.ban).toHaveBeenCalledOnce();
  expect(m.zonage).toHaveBeenCalledOnce();
});
it("garde la saisie modifiée et propose le dossier initial sans mutation", async () => {
  m.lireBien.mockResolvedValue({ data: { id: "bien-unique", creation_requete: { nom: "Nom initial" } }, error: null });
  const formulaire = saisie();
  formulaire.set("nom", "Nom corrigé");
  const retour = await creerBien("org-test", {}, formulaire);
  expect(retour.valeurs?.nom).toBe("Nom corrigé");
  expect(retour.repriseHref).toBe("/agence/org-test/parc/bien-unique/lots/lot-unique");
  expect(m.redirect).not.toHaveBeenCalled();
  expect(m.rpc).not.toHaveBeenCalled();
  expect(m.ban).not.toHaveBeenCalled();
});

it("bloque une nouvelle création refusée par la BAN et renvoie la saisie au champ", async () => {
  const refus = { champErreur: "postal_code", erreur: "Le code postal ne correspond pas à cette adresse." };
  m.ban.mockResolvedValue(refus);
  const formulaire = saisie();
  expect(await creerBien("org-test", {}, formulaire)).toEqual({ ...refus, valeurs: Object.fromEntries(formulaire) });
  expect(m.zonage).not.toHaveBeenCalled();
  expect(m.rpc).not.toHaveBeenCalled();
});

it("garde l’adresse historique tant que la voie, le code postal et la ville restent identiques", async () => {
  const date = "2026-12-29T13:00:00Z";
  m.lireBien.mockResolvedValue({ data: { address_line1: " Rue historique ", postal_code: "7500", city: "Paris", zone_tendue: true, updated_at: date }, error: null });
  const formulaire = saisie();
  formulaire.set("address_line1", "Rue historique");
  formulaire.set("postal_code", "7500");
  expect(await modifierBien("org-test", "bien-unique", {}, formulaire)).toMatchObject({ succes: "Bien mis à jour." });
  expect(m.ban).not.toHaveBeenCalled();
  expect(m.update.mock.calls[0][0]).not.toHaveProperty("address_line1");
  expect(m.update.mock.calls[0][0]).not.toHaveProperty("postal_code");
  expect(m.update.mock.calls[0][0]).not.toHaveProperty("city");
  expect(m.update.mock.calls[0][0].zone_tendue).toBe(true);
  expect(m.filtreMaj).toHaveBeenCalledWith("updated_at", date);
});

it("bloque une adresse modifiée quand le géocodeur ne la confirme pas", async () => {
  m.lireBien.mockResolvedValue({ data: { address_line1: "Ancienne voie", postal_code: "75001", city: "Paris", updated_at: "2026-12-29" }, error: null });
  const refus = { champErreur: "address_line1", erreur: "Vérification indisponible." };
  m.ban.mockResolvedValue(refus);
  expect(await modifierBien("org-test", "bien-unique", {}, saisie())).toMatchObject(refus);
  expect(m.zonage).not.toHaveBeenCalled();
  expect(m.update).not.toHaveBeenCalled();
});

it("refuse une écriture si le bien a changé pendant le contrôle IGN", async () => {
  const date = "2026-12-29T13:00:00Z";
  m.lireBien.mockResolvedValue({ data: { address_line1: "Ancienne voie", postal_code: "75001", city: "Paris", updated_at: date }, error: null });
  m.lireMaj.mockResolvedValue({ data: [], error: null });
  expect(await modifierBien("org-test", "bien-unique", {}, saisie())).toMatchObject({ erreur: /changé entre-temps/ });
  expect(m.ban).toHaveBeenCalledOnce();
  expect(m.filtreMaj).toHaveBeenCalledWith("updated_at", date);
});
it.each([null,'[null]','[42]','[{"surface":"Infinity","pieces":"2"}]','[{"surface":"42","pieces":"1.5"}]'])('refuse liste ou nombres invalides avant la mutation : %s',async(lots)=>{
 const f=saisie();f.set('lots',lots??'null');expect((await creerBien('org-test',{},f)).erreur).toBeTruthy();expect(m.rpc).not.toHaveBeenCalled();
});
it('aucun acces ne devient une mutation et la saisie reste disponible',async()=>{m.verifier.mockResolvedValue({user:null});const r=await creerBien('org-test',{},saisie());expect(r.erreur).toBe('Accès refusé.');expect(r.valeurs?.nom).toBe('TEST Reprise');expect(m.rpc).not.toHaveBeenCalled();});
it('cle manquante ne cree rien',async()=>{const f=saisie();f.delete('creation_id');expect((await creerBien('org-test',{},f)).erreur).toContain('référence');expect(m.rpc).not.toHaveBeenCalled();});

it('le brouillon reçoit une confirmation uniquement après création réussie', async()=>{
 const f=saisie();f.set('confirmation_creation','1');
 m.rpc.mockResolvedValue({data:{bien_id:'bien-unique',lot_unique_id:'lot-unique',saisie_differente:false},error:null});
 expect(await creerBien('org-test',{},f)).toEqual({succes:'Lot enregistré.',creationConfirmeeHref:'/agence/org-test/parc/bien-unique/lots/lot-unique'});
 expect(m.redirect).not.toHaveBeenCalled();
 m.rpc.mockResolvedValue({data:null,error:{message:'Panne TEST'}});
 expect((await creerBien('org-test',{},f)).creationConfirmeeHref).toBeUndefined();
 m.rpc.mockResolvedValue({data:{bien_id:'bien-unique',lot_unique_id:'lot-unique',saisie_differente:true},error:null});
 expect((await creerBien('org-test',{},f)).creationConfirmeeHref).toBeUndefined();
});

it('propose la fiche existante avant une seconde création', async()=>{
 const f=saisie();m.rpc.mockResolvedValue({data:{doublon_id:cle},error:null});
 const r=await creerBien('org-test',{},f);
 expect(r.repriseHref).toBe('/agence/org-test/parc/'+cle);expect(r.doublonBien).toBe(cle);
 expect(r.creationConfirmeeHref).toBeUndefined();expect(r.valeurs?.nom).toBe('TEST Reprise');
});

it('déduit la zone de la commune pour une création, jamais du choix envoyé', async()=>{
 const f=saisie();f.set('zone_tendue','non');f.set('confirmation_creation','1');
 m.zonage.mockResolvedValue(true);
 m.rpc.mockResolvedValue({data:{bien_id:'bien-unique',lot_unique_id:'lot-unique',saisie_differente:false},error:null});
 expect((await creerBien('org-test',{},f)).succes).toBeDefined();
 expect(m.zonage).toHaveBeenCalledWith(expect.anything(),'75001','Paris',null);
 expect(m.rpc.mock.calls[0][1].p_saisie.zone_tendue).toBe(true);
});
