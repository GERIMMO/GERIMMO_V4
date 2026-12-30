import { beforeEach, expect, it, vi } from 'vitest';
const banc=vi.hoisted(()=>({insert:vi.fn(),revalidate:vi.fn(),rpc:vi.fn(),lecture:vi.fn(),role:vi.fn()}));
vi.mock('next/cache',()=>({revalidatePath:banc.revalidate}));
vi.mock('@/lib/rapports-mensuels',()=>({remettreRapportMensuel:vi.fn()}));
// D05 : l'action lit d'abord si la clé d'envoi a déjà servi (rien ne l'a servie ici), puis insère.
const requete={eq:()=>requete,maybeSingle:banc.lecture};
vi.mock('@/lib/ged-acces',()=>({verifierGerant:async()=>({user:{id:'test'},role:banc.role(),supabase:{from:()=>({insert:banc.insert,select:()=>requete}),rpc:banc.rpc}})}));
import { ajouterEcriture, ventilerDepense } from '../src/app/actions/compta';
const CLE='6f1f0c1e-6c1a-4f3e-9d57-2b1d3c4e5f60';
function saisie(){const f=new FormData();for(const [k,v] of Object.entries({categorie:'Taxe foncière',sens:'depense',montant:'1124',teom:'168',lot_id:'lot-test',date_piece:'2026-09-15',date_imputation:'2026-10-01',cle_envoi:CLE}))f.set(k,v);return f;}
beforeEach(()=>{
 vi.clearAllMocks();
 banc.lecture.mockResolvedValue({data:null,error:null});
 banc.insert.mockResolvedValue({error:null});
 banc.rpc.mockResolvedValue({data:2,error:null});
 banc.role.mockReturnValue('owner');
});
it('envoie les deux parts dans une seule insertion avec même lot et dates',async()=>{
 expect((await ajouterEcriture('org-test',{},saisie())).succes).toBeDefined();
 expect(banc.insert).toHaveBeenCalledTimes(1);
 const lignes=banc.insert.mock.calls[0][0];
 expect(lignes).toHaveLength(2);
 expect(lignes.map((l:{categorie:string})=>l.categorie)).toEqual(['Taxe foncière','TEOM']);
 expect(lignes.map((l:{montant:number})=>l.montant)).toEqual([956,168]);
 for(const ligne of lignes)expect(ligne).toMatchObject({organization_id:'org-test',lot_id:'lot-test',date_piece:'2026-09-15',date_imputation:'2026-10-01'});
 // D05 : la clé d'envoi n'est posée que sur la première ligne de la saisie ventilée.
 expect(lignes.map((l:{cle_envoi:string|null})=>l.cle_envoi)).toEqual([CLE,null]);
});
it('refuse une ventilation invalide sans écriture',async()=>{const f=saisie();f.set('teom','1125');expect((await ajouterEcriture('org-test',{},f)).erreur).toBeDefined();expect(banc.insert).not.toHaveBeenCalled();});
it('ne présente aucun succès si la base refuse le lot ou le mois',async()=>{banc.insert.mockResolvedValue({error:{message:'Mois clôturé'}});const r=await ajouterEcriture('org-test',{},saisie());expect(r.erreur).toBeDefined();expect(r.succes).toBeUndefined();});

it.each(['', 'Dépense inventée', '222', '230'])('refuse la catégorie de dépense %j dans les deux formulaires',async(categorie)=>{
 const f=saisie();
 f.set('categorie',categorie);
 f.set('teom','0');
 f.set('bien_id','bien-test');
 const refus={champErreur:'categorie',erreur:'Choisissez une catégorie de dépense dans la liste.'};
 expect(await ajouterEcriture('org-test',{},f)).toMatchObject(refus);
 expect(await ventilerDepense('org-test',{},f)).toMatchObject(refus);
 expect(banc.insert).not.toHaveBeenCalled();
 expect(banc.rpc).not.toHaveBeenCalled();
});

it('répartit le montant saisi sans transformation pour une provision de copropriété',async()=>{
 const f=saisie();
 f.set('bien_id','bien-test');
 f.set('montant','120,50');
 f.set('categorie','Provisions de copropriété');
 expect((await ventilerDepense('org-test',{},f)).succes).toBeDefined();
 expect(banc.rpc).toHaveBeenCalledWith('ventiler_depense_bien',expect.objectContaining({
  p_bien:'bien-test',p_categorie:'Provisions de copropriété',p_montant:120.50,
 }));
});

it('conserve la catégorie libre d’une recette',async()=>{
 const f=saisie();
 f.set('categorie','Remboursement du plombier');
 f.set('sens','recette');
 f.set('teom','0');
 expect((await ajouterEcriture('org-test',{},f)).succes).toBeDefined();
 expect(banc.insert).toHaveBeenCalledWith([expect.objectContaining({sens:'recette',categorie:'Remboursement du plombier'})]);
});

it('reconnaît la clé d’un ancien envoi déjà enregistré avec son ancienne catégorie',async()=>{
 banc.lecture.mockResolvedValue({data:{montant:1124,date_piece:'2026-09-15'},error:null});
 const f=saisie();
 f.set('categorie','Ancienne catégorie libre');
 f.set('teom','0');
 expect(await ajouterEcriture('org-test',{},f)).toMatchObject({dejaEnregistre:true,succes:expect.stringContaining('déjà enregistrée')});
 expect(banc.insert).not.toHaveBeenCalled();
});

it('indique sous le lot l’oubli d’un agent et sous le bien l’oubli en répartition',async()=>{
 banc.role.mockReturnValue('agent');
 const f=saisie();
 f.delete('lot_id');
 expect(await ajouterEcriture('org-test',{},f)).toMatchObject({champErreur:'lot_id',erreur:'Choisissez un lot.'});
 expect(await ventilerDepense('org-test',{},f)).toMatchObject({champErreur:'bien_id',erreur:'Choisissez le bien.'});
 expect(banc.insert).not.toHaveBeenCalled();
 expect(banc.rpc).not.toHaveBeenCalled();
});
