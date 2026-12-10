import { beforeEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FinanceDashboard } from "@/app/admin/finances";
import { presentationAbonnement, ResumeAbonnementClient } from "@/app/admin/presentation-abonnement";
import type { FinancialAccount } from "@/lib/finances-supervision";

const m = vi.hoisted(() => ({ sa: true, trace: true, panne: false, from: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc:m.rpc, from:m.from }) }));
vi.mock("next/navigation", () => ({ redirect: () => { throw Error("Accès refusé"); }, notFound: () => { throw Error("Introuvable"); } }));
vi.mock("@/app/actions/controle-supervision", () => ({ controlerOrganisation:vi.fn(), reprendreConfirmationClient:vi.fn(), renvoyerInvitation:vi.fn() }));
vi.mock("@/components/geste-controle", () => ({ GesteControle: ({titre,bouton}:{titre:string;bouton:string}) => createElement("div",null,titre,createElement("button",null,bouton)) }));
vi.mock("@/app/admin/organisations/[orgId]/factures-abonnement", () => ({ FacturesAbonnement: () => createElement("p",null,"Factures fictives"), ProcedureFacturation: () => createElement("p",null,"Procédure conservée") }));
import Page from "@/app/admin/organisations/[orgId]/page";
const initial:FinancialAccount={id:"org",name:"Camille Martin",type:"proprietaire_direct",status:"active",essai_fin:null,created_at:"2026-01-01",grille_tarifaire:"2026-09-28",stripe_statut:"active",periodicite:"mensuel",formule:"gerimmo",montant_periode_cents:599,periode_fin:"2026-12-01",periodicite_suivante:null,unites_a_couvrir:1,unites_souscrites:1,annulation_demandee:false,paiement_en_defaut_depuis:null,derniere_synchro:null,a_resynchroniser:false,synchro_en_erreur:false,premiere_facture_payee:true,avantages_en_attente:0};
let compte:FinancialAccount;
beforeEach(()=>{m.sa=true;m.trace=true;m.panne=false;compte={...initial};m.from.mockReset();m.rpc.mockReset();m.rpc.mockImplementation(async(n:string)=>({data:n==="is_super_admin"?m.sa:n==="supervision_abonnement"?[{...compte,public_tarif:compte.type,grille:compte.grille_tarifaire}]:null,error:n==="log_sa_access"&&!m.trace||n==="supervision_abonnement"&&m.panne?{message:"panne"}:null}));m.from.mockImplementation((n:string)=>{const q:Record<string,unknown>={};for(const k of ['select','eq','neq','or'])q[k]=()=>q;const rep=()=>({data:n==="organizations"?compte:[],count:0,error:null});q.maybeSingle=async()=>rep();q.then=(ok:(x:unknown)=>unknown)=>Promise.resolve(rep()).then(ok);return q;});});
const liste=()=>renderToStaticMarkup(createElement(FinanceDashboard,{accounts:[compte],today:"2026-11-18",unavailable:false,partial:false,budget:null}));
const fiche=async()=>renderToStaticMarkup(await Page({params:Promise.resolve({orgId:"org"}),searchParams:Promise.resolve({})} as never));

describe("UX 12A — présentation commerciale sans invention",()=>{
 it.each([
  // La fiche lit la date du jour réelle (la liste, le 18/11/2026) : une fin d'essai écrite en dur (01/12/2026) rendait la
  // fiche « Essai terminé » dès le 02/12/2026. La fin d'essai suit le jour du test, toujours après les deux dates.
  // Pendant le lancement gratuit (audit du 10/12, ECR-02), la liste et la fiche disent « Lancement gratuit ».
  ["essai",{status:"essai",stripe_statut:null,montant_periode_cents:null,formule:null,essai_fin:new Date(Date.now()+60*86400000).toISOString().slice(0,10),periode_fin:null},"Lancement gratuit"],
  ["actif",{},"Abonnement actif"],
  ["attente",{stripe_statut:"incomplete"},"Paiement en attente"],
  ["impayé",{stripe_statut:"unpaid",paiement_en_defaut_depuis:"2026-11-01"},"Impayé"],
  ["résilié",{stripe_statut:"canceled"},"Abonnement résilié"],
 ] as const)("%s : liste et fiche concordent",async(_,patch,label)=>{
   compte={...compte,...patch};const l=liste(),f=await fiche();
   expect(l).toContain(label);expect(f).toContain(label);
   expect(l).toContain('href="/admin/organisations/org"');
   expect(f.indexOf('id="abonnement-client-titre"')).toBeLessThan(f.indexOf('Identité de l’organisation'));
   expect(l).not.toContain("Aucune synchronisation reçue");expect(l).not.toContain("Aucun montant facturé connu");
   if(compte.stripe_statut){expect(l).toContain("5,99");expect(f).toContain("5,99");expect(f).toContain('/admin/organisations/org?factures=1#historique-factures');}
   else {expect(f).toContain("Sans carte bancaire ni conversion automatique");expect(f).not.toContain("Factures et historique");}
 });
 it("ne confond pas accès actif et contrat payé",()=>{compte.stripe_statut=null;compte.montant_periode_cents=null;expect(presentationAbonnement(compte,"2026-11-18").statut).toBe("Sans souscription payante");});
 it("l'essai expiré reste expiré, sans prolongation inventée (hors lancement)",()=>{Object.assign(compte,{status:"essai",stripe_statut:null,essai_fin:"2026-11-01"});expect(presentationAbonnement(compte,"2026-11-18",false).statut).toBe("Essai terminé");expect(presentationAbonnement(compte,"2026-11-18",false).dateLibelle).toBe("Fin de l’essai");});
 // Audit du 10/12 (ECR-02, CON-15) : pendant le lancement, la fin d'essai ne ferme rien ; ni « Essai terminé » ni date.
 it("pendant le lancement, un essai échu se lit « Lancement gratuit », sans fin d'essai annoncée",()=>{Object.assign(compte,{status:"essai",stripe_statut:null,essai_fin:"2026-11-01"});const p=presentationAbonnement(compte,"2026-11-18",true);expect(p.statut).toBe("Lancement gratuit");expect(p.date).toBeNull();const l=liste();expect(l).toContain("Clients du lancement gratuit");expect(l).not.toMatch(/Essais? terminés?|Fins? d’essai|Fin de l’essai|Essai gratuit/);});
 it("pendant le lancement, une souscription Stripe garde son état",()=>{Object.assign(compte,{status:"essai",stripe_statut:"trialing",essai_fin:"2026-12-24"});expect(presentationAbonnement(compte,"2026-11-18",true).statut).toBe("Essai avec souscription");});
 it("montant absent, zéro réel et annuel restent distincts",()=>{compte.montant_periode_cents=null;expect(presentationAbonnement(compte,"2026-11-18").montant).toBeNull();compte.montant_periode_cents=0;expect(presentationAbonnement(compte,"2026-11-18").montant).toMatch(/^0,00/);compte.montant_periode_cents=5990;compte.periodicite="annuel";expect(presentationAbonnement(compte,"2026-11-18")).toMatchObject({montant:expect.stringContaining("59,90"),periode:"/ an"});});
 it("résiliation programmée et effective n'annoncent pas un prochain renouvellement",()=>{compte.annulation_demandee=true;expect(presentationAbonnement(compte,"2026-11-18").dateLibelle).toBe("Fin prévue");compte.stripe_statut="canceled";expect(presentationAbonnement(compte,"2026-11-18")).toMatchObject({dateLibelle:"Dernière période",finProgrammee:false});});
 it("un seul filtre commercial, tous les choix et détails conservés",()=>{const l=liste();expect(l.match(/<select/g)??[]).toHaveLength(2);expect(l).toContain("Situation commerciale");expect(l).toContain("Synchronisation à vérifier");expect(l).toContain("Détails du client");expect(l).toContain("Accès à l’espace");expect(l).toContain("Revenus, répartition et prochaines échéances");});
 it("affiche la distinction avec les encaissements et garde la méthode sous le bouton d’information", () => {
   const html = liste();
   expect(html).toContain("Équivalent mensuel des abonnements actifs. Encaissements consultables séparément.");
   expect(html).toMatch(/<button[^>]*aria-label="Comprendre les revenus des abonnements"/);
   expect(html).not.toContain("Les abonnements annuels sont divisés par 12");
 });
 it("affiche les conséquences, la journalisation et sa durée près de l’entrée dans l’espace", async () => {
   const html = await fiche();
   const avertissement = html.match(/<p[^>]*id="trace-consultation-organisation"[^>]*>([^<]*)<\/p>/)?.[1] ?? "";
   expect(avertissement).toContain("Entrer dans un espace client donne accès à ses données réelles.");
   expect(avertissement).toContain("L’ouverture de cette fiche et chaque entrée dans l’espace du client sont inscrites au journal d’audit.");
   expect(avertissement).toContain("Les traces sont conservées trois ans.");
   expect(html).toMatch(/<a[^>]*aria-describedby="trace-consultation-organisation"[^>]*>Entrer dans son espace<\/a>/);
   expect(html).toContain("Elles ne résilient pas l’abonnement Stripe et n’arrêtent pas ses prélèvements.");
   expect(html).toMatch(/<button[^>]*aria-label="Retrouver les consultations dans l’historique"/);
 });
 it("les données indisponibles ne deviennent pas un essai ou une gratuité",()=>{const h=renderToStaticMarkup(createElement(ResumeAbonnementClient,{situation:compte,erreur:true,taxe:null}));expect(h).toContain("Abonnement indisponible");expect(h).not.toContain("Abonnement actif");expect(h).not.toContain("5,99");});
 it("conserve actions, factures, preuves et journalisation",async()=>{const h=await fiche();for(const libelle of ["Détails de l’abonnement","Historique de facturation","Vérifier et reprendre","Suspendre","Archiver","Entrer dans son espace","Comptes rattachés"])expect(h).toContain(libelle);expect(m.rpc).toHaveBeenCalledWith("log_sa_access",{org:"org",sa_action:"consultation_organisation"});});
 it("refuse l'accès sans super-administration avant toute lecture",async()=>{m.sa=false;await expect(fiche()).rejects.toThrow("Accès refusé");expect(m.from).not.toHaveBeenCalled();});
 it("refuse de lire le dossier si la journalisation échoue",async()=>{m.trace=false;expect(await fiche()).toContain("Journal des consultations");expect(m.from).not.toHaveBeenCalled();});
 it("la panne d'abonnement reste visible dès la synthèse",async()=>{m.panne=true;expect(await fiche()).toContain('role="alert">Abonnement indisponible');});
});
