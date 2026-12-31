import {describe,expect,it} from 'vitest';
import {CATEGORIES_DEPENSE_SAISIE,recapitulatifFiscal,rubriqueDe,ventilerLoyer,estFondsTravauxAlur,type EcritureFiscale,type QualificationFiscale,type ExerciceFiscalLot,type OptionsFiscales} from '../src/lib/fiscal';
const piece=(id:string,categorie:string,montant:number,sens='depense',extra:Partial<EcritureFiscale>={}):EcritureFiscale=>({id,categorie,montant,sens,date_piece:'2026-10-12',lot_id:'lot',...extra});
const q=(id:string,nature:QualificationFiscale['nature'],rubrique:string|null,extra:Partial<QualificationFiscale>={}):[string,QualificationFiscale]=>[id,{ecriture_id:id,nature,rubrique,justification:'Pièce et traitement vérifiés',...extra}];
const exercice=(extra:Partial<ExerciceFiscalLot>={}):ExerciceFiscalLot=>({lot_id:'lot',annee:2026,periodes:[{debut:'2026-01-01',fin:'2026-12-31',quote_part:100,regime:'nu'}],justification:'Acte et bail vérifiés',regularisation230:0,quote_part230:100,justification230:'Décompte N−1 : zéro confirmé',...extra});
const options=(extra:OptionsFiscales={}):OptionsFiscales=>({exigerPerimetre:true,exercices:new Map([['lot',exercice()]]),...extra});
const ligne=(r:ReturnType<typeof recapitulatifFiscal>,code:string)=>r.rubriques.find(x=>x.code===code)!;
describe('FISC01 copropriété et qualification',()=>{
 it('229 conserve les 1200 versés, sans retirer les 400 récupérables de la même année',()=>{const r=recapitulatifFiscal([piece('c','Copropriété',1200)],2026,options({qualifications:new Map([q('c','deductible','229')]),chargesCoproRecuperables:new Map([['lot',400]])}));expect(ligne(r,'229').montant).toBe(1200);expect(ligne(r,'230')).toMatchObject({montant:0,aCompleter:false});expect(r.totalCharges).toBe(1200);});
 it('230 positive diminue les charges et augmente le revenu net, sans diminuer 229',()=>{const r=recapitulatifFiscal([piece('c','Copropriété',1200)],2026,options({qualifications:new Map([q('c','deductible','229')]),exercices:new Map([['lot',exercice({regularisation230:450})]])}));expect(ligne(r,'229').montant).toBe(1200);expect(ligne(r,'230').montant).toBe(450);expect(r.totalCharges).toBe(750);expect(r.revenuNet).toBe(-750);});
 it('230 absente n’est pas un zéro confirmé',()=>{const r=recapitulatifFiscal([piece('c','Copropriété',1200)],2026,options({qualifications:new Map([q('c','deductible','229')]),exercices:new Map([['lot',exercice({regularisation230:null,justification230:null})]])}));expect(ligne(r,'230').aCompleter).toBe(true);expect(r.incomplet).toBe(true);});
 it('une provision non qualifiée comme payée reste hors charges confirmées',()=>{const r=recapitulatifFiscal([piece('c','Appel copro non payé',1200)],2026,options());expect(r.totalCharges).toBe(0);expect(r.aQualifier).toBe(1200);});
 it('fonds ALUR versé reste séparé du montant déductible',()=>{const r=recapitulatifFiscal([piece('a','Fonds travaux ALUR',120)],2026,options());expect(estFondsTravauxAlur('Fonds de travaux')).toBe(true);expect(r.fondsTravauxAlur).toBe(120);expect(r.totalCharges).toBe(0);});
});
describe('FISC02 composantes historiques',()=>{
 const e=piece('loyer','loyer',840,'recette',{bail_id:'bail',encaissement_id:'enc'});
 const capture=new Map([['loyer',{ecriture_id:'loyer',loyer_hc:780,charges:60,non_ventile:0}]]);
 it('840 reste 780 + 60 après révision à 900 + 60',()=>{const r=recapitulatifFiscal([e],2026,options({composantes:capture,ventilationLoyers:new Map([['bail',{loyerHc:900,charges:60}]])}));expect(ligne(r,'211').montant).toBe(780);expect(r.chargesRecuperees).toBe(60);});
 it('une clé de bail courant ne suffit jamais à chiffrer une ancienne recette',()=>{const r=recapitulatifFiscal([e],2026,options({ventilationLoyers:new Map([['bail',{loyerHc:780,charges:60}]])}));expect(r.totalRecettes).toBe(0);expect(r.aQualifier).toBe(840);});
 it('une qualification documentée des parts anciennes est utilisable',()=>{const r=recapitulatifFiscal([e],2026,options({qualifications:new Map([q('loyer','recette','211',{loyer_hc:780,charges:60})])}));expect(r.totalRecettes).toBe(780);});
 it('le fait automatique complet prime sur des parts manuelles divergentes',()=>{const r=recapitulatifFiscal([e],2026,options({composantes:capture,qualifications:new Map([q('loyer','recette','211',{loyer_hc:840,charges:0})])}));expect(r.totalRecettes).toBe(780);});
 it('avance non affectée signalée, seule la part démontrée entre en recettes',()=>{const r=recapitulatifFiscal([{...e,montant:900}],2026,options({composantes:new Map([['loyer',{ecriture_id:'loyer',loyer_hc:780,charges:60,non_ventile:60}]])}));expect(r.totalRecettes).toBe(780);expect(r.aQualifier).toBe(60);expect(r.incomplet).toBe(true);});
 it('contre-écriture réutilise les composantes exactes de son origine',()=>{const r=recapitulatifFiscal([e,{...e,id:'inverse',sens:'depense',contre_ecriture_de:'loyer'}],2026,options({composantes:capture}));expect(r.totalRecettes).toBe(0);expect(r.chargesRecuperees).toBe(0);});
 it('date effective du journal détermine l’exercice, pas la période appelée',()=>{const r=recapitulatifFiscal([{...e,date_piece:'2025-12-31'},e],2026,options({composantes:capture}));expect(r.totalRecettes).toBe(780);expect(r.nbEcritures).toBe(1);});
 it('un arrondi inverse annule exactement le montant de départ',()=>{expect(ventilerLoyer(100,780,60)).toEqual({part211:92.86,part212:7.14});expect(ventilerLoyer(-100,780,60)).toEqual({part211:-92.86,part212:-7.14});});
 it('parts incohérentes ne donnent aucun montant confirmé',()=>{const r=recapitulatifFiscal([e],2026,options({composantes:new Map([['loyer',{ecriture_id:'loyer',loyer_hc:900,charges:60,non_ventile:0}]])}));expect(r.totalRecettes).toBe(0);expect(r.aQualifier).toBe(840);});
 it("au micro-foncier, conserve le loyer brut hors charges et ses corrections sans déduire de dépenses", () => {
  const indemnite = piece("indemnite", "Indemnité", 120, "recette");
  const annulation = { ...indemnite, id: "annulation", sens: "depense", contre_ecriture_de: "indemnite" };
  const r = recapitulatifFiscal([e, indemnite, annulation, piece("travaux", "Travaux", 300)], 2026, options({
   recettesSeules: true,
   composantes: capture,
   qualifications: new Map([q("indemnite", "recette", "213")]),
   exercices: new Map([["lot", exercice({ regularisation230: null, justification230: null })]]),
  }));
  expect(r).toMatchObject({ totalRecettes: 780, totalCharges: 0, chargesRecuperees: 60, incomplet: false });
 });
});
describe('FISC03 choix explicites',()=>{
 it('propose les rubriques de saisie du journal sans déduire une dépense catégorisée',()=>{
  const rubriques=CATEGORIES_DEPENSE_SAISIE.filter(categorie=>/^\d+$/.test(categorie.rubrique));
  expect(rubriques.map(categorie=>categorie.rubrique)).toEqual(['221','223','224','225','227','229','250']);
  const ecritures=rubriques.map(({valeur,rubrique})=>{
   expect(rubriqueDe(valeur,'depense')).toBe(rubrique);
   return piece(rubrique,valeur,100);
  });
  expect(recapitulatifFiscal(ecritures,2026,options())).toMatchObject({totalCharges:0,aQualifier:700});
  expect(rubriqueDe('TEOM','depense')).toBe('hors');
  expect(rubriqueDe('Autre dépense à qualifier','depense')).toBe('autres');
 });
 it.each(['Achat terrain','Travaux construction nouvel étage'])('ne déduit pas automatiquement %s',categorie=>{const r=recapitulatifFiscal([piece('x',categorie,10000)],2026,options());expect(rubriqueDe(categorie,'depense')).toBe('non_deductible');expect(r.totalCharges).toBe(0);expect(r.aQualifier).toBe(10000);});
 it('inconnue visible hors total puis exclue après choix non déductible',()=>{const e=piece('x','Divers',1000),r=recapitulatifFiscal([e],2026,options({qualifications:new Map([q('x','non_deductible',null)])}));expect(r.totalCharges).toBe(0);expect(r.nonDeductible).toBe(1000);expect(r.aQualifier).toBe(0);});
 it('proposition indicative ne vaut jamais qualification',()=>{const e=piece('x','Assurance PNO',100);expect(rubriqueDe(e.categorie,e.sens)).toBe('223');expect(recapitulatifFiscal([e],2026,options()).totalCharges).toBe(0);expect(recapitulatifFiscal([e],2026,options({qualifications:new Map([q('x','deductible','223')])})).totalCharges).toBe(100);});
 it('TEOM et régularisation récupérée qualifiées restent hors revenus fonciers',()=>{const r=recapitulatifFiscal([piece('tf','Taxe foncière',900),piece('teom','TEOM',200),piece('r','Régularisation charges',120,'recette')],2026,options({qualifications:new Map([q('tf','deductible','227'),q('teom','hors_2044',null),q('r','hors_2044',null)])}));expect(r.totalCharges).toBe(900);expect(r.teomExclue).toBe(200);expect(r.chargesRecuperees).toBe(120);});
 it('recettes diverses explicitement qualifiées en 213, pas en loyer',()=>{const r=recapitulatifFiscal([piece('r','Indemnité assurance',500,'recette')],2026,options({qualifications:new Map([q('r','recette','213')])}));expect(ligne(r,'213').montant).toBe(500);expect(ligne(r,'211').montant).toBe(0);});
 it('annulation d’une dépense réutilise la qualification de sa pièce',()=>{const e=piece('x','Réparation',200),r=recapitulatifFiscal([e,{...e,id:'annulation',sens:'recette',contre_ecriture_de:'x'}],2026,options({qualifications:new Map([q('x','deductible','224')])}));expect(r.totalCharges).toBe(0);expect(r.totalRecettes).toBe(0);});
});
describe('périmètre daté, aucune reprise du lot courant',()=>{
 const e=piece('x','Assurance',100),qualifications=new Map([q('x','deductible','223')]);
 it('périmètre absent bloque le chiffrage, sans 100 % implicite',()=>{const r=recapitulatifFiscal([e],2026,{exigerPerimetre:true,qualifications});expect(r.totalCharges).toBe(0);expect(r.alertes.join(' ')).toContain('quote-part');});
 it('quote-part et régime appliqués à la date de chaque pièce',()=>{const periodes=[{debut:'2026-01-01',fin:'2026-06-30',quote_part:50,regime:'nu' as const},{debut:'2026-07-01',fin:'2026-12-31',quote_part:100,regime:'meuble' as const}];const r=recapitulatifFiscal([{...e,date_piece:'2026-06-30'},e],2026,options({qualifications,exercices:new Map([['lot',exercice({periodes})]])}));expect(r.totalCharges).toBe(100);expect(r.totalChargesQuotePart).toBe(50);expect(r.meuble.depenses).toBe(100);});
 it('cession : période hors droits exclue sans recatégoriser la période conservée',()=>{const r=recapitulatifFiscal([e],2026,options({qualifications,exercices:new Map([['lot',exercice({periodes:[{debut:'2026-01-01',fin:'2026-12-31',quote_part:0,regime:'hors_perimetre'}]})]])}));expect(r.totalCharges).toBe(0);expect(r.aQualifier).toBe(0);});
 it('lot manquant peut être attribué dans la qualification sans modifier le journal',()=>{const r=recapitulatifFiscal([{...e,lot_id:null}],2026,options({qualifications:new Map([q('x','deductible','223',{lot_id:'lot'})])}));expect(r.totalCharges).toBe(100);});
 it('222 et intérêts restent annoncés à compléter s’ils ne sont pas suivis',()=>{const r=recapitulatifFiscal([],2026);expect(ligne(r,'222').aCompleter).toBe(true);expect(ligne(r,'250').aCompleter).toBe(true);});
});
