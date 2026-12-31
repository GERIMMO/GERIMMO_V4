import { Suspense } from "react";
import { QuittancesDuMois } from "./quittances-du-mois";
import { ManquantsProprietaire } from "./manquants-proprietaire";
import { InfoContextuelle } from "@/components/info-contextuelle";
import { titreDocumentProprietaire, presentationDocumentProprietaire } from "./presentation-proprietaire";
import { FiltreDetenteur } from "@/components/filtre-detenteur";
import { avecDetenteur, detenteurDemande, lirePerimetreDetenteur } from "@/lib/perimetre-detenteur";
import { lireParIdentifiants } from "@/lib/lectures-fiscales";
import { lireToutesLesPages } from "@/lib/lecture-complete";
import { NavigationBiens } from "@/components/navigation-biens";
import { TitreEcran } from "@/components/titre-ecran";
import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight, FileImage, FileText, TriangleAlert } from "lucide-react";
import { lirePresentationSignatures } from "@/lib/lecture-presentation-signatures";
import { etatSignatureDocument } from "@/lib/presentation-signatures";
import { presentationDocument } from "@/lib/presentation-document";
import { verifierAccesEspace } from "@/lib/espace";
import {
  TYPES_DOCUMENT,
  formaterDate,
  limiteRenouvellement,
  motifLitteral,
} from "@/lib/ged";
import { formaterTaille } from "@/lib/file-type";
import { lotsDuPortefeuille, PortefeuilleIndisponible } from "@/lib/portefeuille";
import { EcranPortefeuilleIndisponible } from "../portefeuille-indisponible";
import { nomComplet } from "@/lib/roles-personnes";
import { estUuid } from "@/lib/identifiants";
import { libelleLot } from "@/lib/parc";
import { premier, type UnOuPlusieurs } from "@/lib/postgrest";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { IndicateurLien } from "@/components/ui/indicateur-lien";
import { FormulaireDepot } from "./formulaire-depot";
import { EchecLecture } from "./echec-lecture";
import { PaneDocument } from "./pane-document";
import { FiltresProprietaire } from "./filtres-proprietaire";
import { titreAffiche } from "./titre-document";
import { presentationRapport, syntheseRapport, usagesParDocument, type UsageRapport } from "@/lib/rapports-diagnostic";
import { baseEspace } from "@/lib/racine-espace";
import styles from "./documents-proprietaire.module.css";
import { MARQUE } from "@/lib/marque";

// Les diagnostics qui citent la pièce, archivés compris. Littéral local : le contrôle des embeds ambigus
// (tests/embeds-ambigus.test.ts) ne lit que les constantes du fichier.
const CHAMPS_USAGE_RAPPORT =
  "document_id, type, date_realisation, date_expiration, archived_at, lot_id, bien_id, lot:lots!diagnostics_lot_id_fkey(nom, bien_id, bien:biens!lots_bien_id_fkey(nom)), bien:biens!diagnostics_bien_id_fkey(nom)";

export const metadata = { title: `Documents — ${MARQUE.nom}` };

// La colonne ne descend pas indéfiniment : au-delà, c'est la recherche qui
// sert, pas le défilement. Le plafond est NOMMÉ et DIT à l'écran — annoncer
// 340 pièces et n'en montrer que 100 sans le signaler est un mensonge (relevé
// du 11/09).
const PLAFOND_LISTE = 100;

type LienRang = { entite: string; entite_id: string };

type DocRang = {
  id: string;
  type: string;
  titre: string | null;
  mime_type: string | null;
  taille_octets: number | null;
  expire_le: string | null;
  verifie_le: string | null;
  purged_at: string | null;
  created_at: string;
  liens: LienRang[];
};

type ARenouveler = { id: string; titre: string | null; expire_le: string; rattachement?: string | null };

// Couleurs de la barre « Par type » (maquette apercuDocs) — tokens charte
// Répartition par type : des nuances de la marque (bleu nuit, champagne). Rouge et vert restent aux états métier.
const COULEURS_TYPES = [
  "var(--marque)",
  "var(--prestige-champagne)",
  "color-mix(in srgb, var(--marque) 55%, #fff)",
  "var(--prestige-champagne-texte)",
  "color-mix(in srgb, var(--marque) 28%, #fff)",
  "var(--texte-secondaire)",
];

export default async function PageDocuments(
  props: PageProps<"/agence/[orgId]/documents">
) {
  const { orgId } = await props.params;
  // searchParams bornés : une valeur répétée (?type=a&type=b) arrive en
  // tableau — seule une chaîne simple est acceptée (même garde qu'incidents)
  const brut = (await props.searchParams) as Record<string, string | string[] | undefined>;
  const uneValeur = (v: string | string[] | undefined) =>
    typeof v === "string" && v ? v : undefined;
  const recherche = {
    bien: uneValeur(brut.bien),
    type: uneValeur(brut.type),
    q: uneValeur(brut.q),
    du: uneValeur(brut.du),
    au: uneValeur(brut.au),
  };
  const sel = uneValeur(brut.sel) ?? null;
  const lotDemande = uneValeur(brut.lot);
  const { supabase, role, user, estProprietaire } = await verifierAccesEspace(orgId);
  // Décision D27 : les écrans du propriétaire direct vivent sous /espace/<id>, ceux des agences sous /agence/<id>.
  const base = baseEspace(orgId, estProprietaire);
  // Périmètre portefeuille (RM-18.1.3, audit 09/09) : l'agent ne voit que les
  // pièces rattachées à ses lots, baux, incidents et locataires — les pièces
  // d'organisation (sans rattachement) restent visibles de tous. Le filtre
  // s'applique EN SQL, aux listes comme aux agrégats.
  const portefeuille = await lotsDuPortefeuille(supabase, orgId, role, user.id);
  // Audit du 02/12/2026 (PA-ERREUR-04, suite du 03/12) : illisible, le portefeuille réduisait la liste aux pièces
  // d'organisation et amputait les comptes par type. On s'arrête avant toute lecture ; le refus reste fermé.
  if (portefeuille instanceof PortefeuilleIndisponible) {
    return <EcranPortefeuilleIndisponible rubrique="documents" titre="Documents" reessayer={`${base}/documents`} />;
  }
  // Dépôt ouvert depuis la fiche d'un lot (audit #264, DOC-05) : le lot est
  // relu dans cet espace, sous la RLS (un agent ne lit que son portefeuille),
  // avant d'être proposé au rattachement ; l'action le revérifie. Un lot
  // inconnu n'est simplement pas proposé ; une lecture refusée est dite.
  const { data: lotLu, error: erreurLot } = sel === "depot" && estUuid(lotDemande)
    ? await supabase
        .from("lots")
        .select("id, nom, bien_id, bien:biens!lots_bien_id_fkey(nom)")
        .eq("id", lotDemande)
        .eq("organization_id", orgId)
        .neq("etat", "archive")
        .maybeSingle()
    : { data: null, error: null };
  const lotDepot = lotLu ? {
    id: lotLu.id as string,
    libelle: libelleLot(lotLu.nom, premier(lotLu.bien as UnOuPlusieurs<{ nom: string }>)?.nom),
    // La fiche du lot du propriétaire montre ses « Autres documents » : le
    // dépôt y revient. Celle de l'agence ne les liste pas : pas de retour forcé.
    retour: estProprietaire ? `${base}/parc/${lotLu.bien_id}/lots/${lotLu.id}#documents-lot` : undefined,
  } : undefined;
  // Le détenteur choisi (nom propre, SCI) : les pièces de ses lots, et les documents généraux qui n'ont pas de bien.
  const perimetre = estProprietaire ? await lirePerimetreDetenteur(supabase, orgId, detenteurDemande(brut.detenteur)) : null;
  const choisi = perimetre?.choisi ?? null;
  const lotsPerimetre = choisi ? Array.from(choisi.lots) : portefeuille ? Array.from(portefeuille) : null;

  const {data:biensLus,error:erreurBiens}=estProprietaire?await supabase.from("biens").select("id,nom,archived_at").eq("organization_id",orgId).order("nom"): {data:[],error:null};
  const biens=choisi?(biensLus??[]).filter(b=>choisi.biens.has(b.id)):biensLus;
  const bienChoisi=estProprietaire&&recherche.bien;
  const bienInvalide=Boolean(bienChoisi&&(!estUuid(bienChoisi)||!(biens??[]).some(b=>b.id===bienChoisi)));
  const rpcDocuments=bienChoisi?"documents_du_bien":"documents_courants";
  const argsDocuments=bienChoisi?{p_org:orgId,p_bien:bienInvalide?"00000000-0000-0000-0000-000000000000":bienChoisi,...(lotsPerimetre ? {p_lots:lotsPerimetre} : {})}:{p_org:orgId,...(lotsPerimetre ? {p_lots:lotsPerimetre} : {})};
  const filtresActifs = Boolean(recherche.type || recherche.q || recherche.du || recherche.au);
  // Navigation par filtres, jamais par dossiers (RM-12.5.1). La fonction
  // documents_courants (security invoker : la RLS s'applique) écarte les
  // versions remplacées EN SQL — pas de fenêtre applicative faussée.
  // `count: exact` sur la requête MÊME : le total rendu décrit exactement ce
  // que les filtres retiennent, plafond compris. Sans lui, la seule façon de
  // savoir combien de pièces la liste tait serait de ne pas le savoir.
  let requete = supabase
    .rpc(rpcDocuments, argsDocuments, { count: "exact" })
    .select(
      "id, type, titre, mime_type, taille_octets, expire_le, verifie_le, purged_at, created_at, liens:document_liens(entite, entite_id)"
    )
    .order("created_at", { ascending: false })
    .limit(PLAFOND_LISTE);
  if (recherche.type) requete = requete.eq("type", recherche.type);
  if (recherche.q) {
    // Un titre de diagnostic déposé avant le 24/09 porte sa date en AAAA-MM-JJ
    // (« DPE — 2026-09-24 ») alors que l'écran l'affiche en français : une
    // recherche « 24/09/2026 » retrouve les deux écritures. La date seule est
    // faite de chiffres, donc sans risque pour la syntaxe du filtre `or`.
    const date = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(recherche.q.trim());
    requete = date
      ? requete.or(`titre.ilike.%${date[1]}/${date[2]}/${date[3]}%,titre.ilike.%${date[3]}-${date[2]}-${date[1]}%`)
      : requete.ilike("titre", `%${motifLitteral(recherche.q)}%`);
  }
  if (recherche.du) requete = requete.gte("created_at", recherche.du);
  if (recherche.au) requete = requete.lte("created_at", `${recherche.au}T23:59:59`);

  const [
    { data: documents, error: erreurDocuments, count: totalFiltre },
    { data: statsTypes, error: erreurStats },
    { data: aRenouvelerBrut, error: erreurRenouveler },
    { data: diagnosticsARenouveler, error: erreurDiagnosticsARenouveler },
    { count: totalCourants, error: erreurTotal },
    { data: personnes, error: erreurPersonnes },
  ] = await Promise.all([
    requete,
    // La vue d'ensemble se calcule sur TOUTES les pièces courantes, agrégées
    // EN SQL — jamais sur une fenêtre plafonnée (revue 26/08, passes 1 et 2)
    // Chez le propriétaire, ce compte nourrit les onglets de types ; il est du parc entier, donc muet sous un bien ou un détenteur choisi.
    estProprietaire && (bienChoisi || choisi || sel)
      ? Promise.resolve({ data: [], error: null })
      : supabase.rpc("documents_stats_par_type", { p_org: orgId, p_lots: lotsPerimetre }),
    bienChoisi ? supabase.rpc(rpcDocuments,argsDocuments).select("id,titre,expire_le").not("expire_le","is",null).is("purged_at",null).lte("expire_le",limiteRenouvellement()).order("expire_le").limit(100) : supabase.rpc("documents_a_renouveler", {
      p_org: orgId,
      p_limite: limiteRenouvellement(),
      p_lots: lotsPerimetre,
    }),
    // DOC-04 : l'échéance d'un rapport de diagnostic vit dans `diagnostics` (plafond du DPE compris).
    supabase.rpc("diagnostics_a_renouveler", {
      p_org: orgId,
      p_limite: limiteRenouvellement(),
      p_lots: lotsPerimetre,
    }),
    // Le total du PARC, utile au seul cas où il diffère de la liste : sous
    // filtre. Sans filtre, le compte exact de la requête ci-dessus est déjà
    // celui-là — pas deux COUNT(*) pour le même nombre.
    // En HEAD, les arguments passent dans l'URL : un p_lots nul y devenait la
    // chaîne « null », illisible comme uuid[] (24/09). Hors portefeuille, on
    // l'omet — la fonction le prend nul par défaut.
    filtresActifs && !choisi
      ? supabase.rpc(
          rpcDocuments,
          argsDocuments,
          { count: "exact", head: true }
        )
      : Promise.resolve({ count: null, error: null }),
    supabase
      .from("persons")
      .select("id, nom, prenom")
      .eq("organization_id", orgId)
      .is("archived_at", null)
      .order("nom"),
  ]);

  // Le typage de .rpc().select() hésite entre ligne et tableau : la fonction
  // renvoie toujours un setof, on fixe le tableau
  let docs = ((documents ?? []) as unknown as DocRang[]);
  const listePleine = docs.length >= PLAFOND_LISTE;
  // DOC-04 et DOC-N1 : les rapports de diagnostic de la liste disent leur échéance et le bien ou le lot qu'ils servent.
  const idsVivants = docs.filter(d => !d.purged_at).map(d => d.id);
  const { data: usagesBruts, error: erreurUsages } = idsVivants.length
    ? await supabase.from("diagnostics").select(CHAMPS_USAGE_RAPPORT).eq("organization_id", orgId).in("document_id", idsVivants)
    : { data: [], error: null };
  const usages = usagesParDocument((usagesBruts ?? []) as unknown as UsageRapport[]);
  const lectureLiens=estProprietaire && docs.length ? await lireToutesLesPages<{id:string;document_id:string;entite:string;entite_id:string}>((debut,fin)=>supabase.from("document_liens").select("id,document_id,entite,entite_id",{count:"exact"}).eq("organization_id",orgId).in("document_id",docs.map(d=>d.id)).order("id").range(debut,fin),l=>l.id):null;
  if(lectureLiens&&!lectureLiens.echec)for(const d of docs)d.liens=lectureLiens.lignes.filter(l=>l.document_id===d.id).map(l=>({entite:l.entite,entite_id:l.entite_id}));
  const nomsPersonnes = new Map((personnes ?? []).map((p) => [p.id, nomComplet(p)]));
  const nomsGroupes = new Map<string,string>();
  /** Les immeubles auxquels une pièce se rattache, y compris par une facture ou un diagnostic que la base ne suit pas ici. */
  const biensDesDocuments = new Map<string,Set<string>>();
  const lecturesClassement = estProprietaire ? await Promise.all([
    lireToutesLesPages<{id:string;nom:string;bien_id:string}>((debut,fin)=>supabase.from("lots").select("id,nom,bien_id",{count:"exact"}).eq("organization_id",orgId).order("id").range(debut,fin),l=>l.id),
    lireToutesLesPages<{id:string;lot_id:string}>((debut,fin)=>supabase.from("baux").select("id,lot_id",{count:"exact"}).eq("organization_id",orgId).order("id").range(debut,fin),b=>b.id),
  ]) : null;
  // Les diagnostics et les factures portent aussi leur rattachement dans leur dossier métier.
  // Un document de diagnostic peut n’avoir qu’un lien d’organisation dans la GED.
  const idsDocuments = docs.map(d=>d.id);
  const [diagnosticsClasses,facturesClassees] = estProprietaire ? await Promise.all([
    lireParIdentifiants<{document_id:string;bien_id:string|null;lot_id:string|null}>(idsDocuments,ids=>supabase.from("diagnostics").select("document_id,bien_id,lot_id").eq("organization_id",orgId).in("document_id",ids)),
    lireParIdentifiants<{document_id:string;contrat_id:string}>(idsDocuments,ids=>supabase.from("factures_fourniture").select("document_id,contrat_id").eq("organization_id",orgId).in("document_id",ids)),
  ]) : [{data:[],error:null,tronquee:false},{data:[],error:null,tronquee:false}];
  const contratsClasses=estProprietaire?await lireParIdentifiants<{id:string;bien_id:string}>((facturesClassees.data??[]).map(f=>f.contrat_id),ids=>supabase.from("contrats_fourniture").select("id,bien_id").eq("organization_id",orgId).in("id",ids)):{data:[],error:null,tronquee:false};
  let erreurClassement = !!lectureLiens?.echec || lecturesClassement?.some(l=>l.echec) || [diagnosticsClasses,facturesClassees,contratsClasses].some(r=>r.error||r.tronquee);
  const idsInterventions=[...new Set(docs.flatMap(d=>(d.liens??[]).filter(l=>l.entite==="intervention").map(l=>l.entite_id)))];
  const interventionsDocs=estProprietaire?await lireParIdentifiants<{id:string;incident_id:string}>(idsInterventions,ids=>supabase.from("incident_interventions").select("id,incident_id").eq("organization_id",orgId).in("id",ids)):{data:[],error:null,tronquee:false};
  const incidentsIds=[...new Set([...docs.flatMap(d=>(d.liens??[]).filter(l=>l.entite==="incident").map(l=>l.entite_id)),...(interventionsDocs.data??[]).map(i=>i.incident_id)])];
  const incidentsDocs=estProprietaire?await lireParIdentifiants<{id:string;lot_id:string|null;bien_id:string|null;description:string|null}>(incidentsIds,ids=>supabase.from("incidents").select("id,lot_id,bien_id,description").eq("organization_id",orgId).in("id",ids)):{data:[],error:null,tronquee:false};
  erreurClassement=erreurClassement||!!interventionsDocs.error||interventionsDocs.tronquee||!!incidentsDocs.error||incidentsDocs.tronquee;
  if(estProprietaire && !erreurClassement && lecturesClassement) {
    const lotsClasses=new Map((lecturesClassement[0].lignes ?? []).map(l=>[l.id,l as {id:string;nom:string;bien_id:string}]));
    const bauxClasses=new Map((lecturesClassement[1].lignes ?? []).map(b=>[b.id,b as {id:string;lot_id:string}]));
    const nomsBiens=new Map((biensLus ?? []).map(b=>[b.id,b.nom]));
    for(const d of docs) {
      const noms=new Set<string>(), biensDoc=new Set<string>();
      for(const dg of diagnosticsClasses.data??[])if(dg.document_id===d.id){
        const bien=dg.bien_id??(dg.lot_id?lotsClasses.get(dg.lot_id)?.bien_id:null);
        if(bien&&nomsBiens.has(bien)){noms.add(nomsBiens.get(bien)!);biensDoc.add(bien);}
      }
      for(const f of facturesClassees.data??[])if(f.document_id===d.id){
        const bien=contratsClasses.data?.find(c=>c.id===f.contrat_id)?.bien_id;
        if(bien&&nomsBiens.has(bien)){noms.add(nomsBiens.get(bien)!);biensDoc.add(bien);}
      }
      for(const l of d.liens ?? []) {
        const incidentId=l.entite==="incident"?l.entite_id:l.entite==="intervention"?interventionsDocs.data?.find(i=>i.id===l.entite_id)?.incident_id:null;
        const incident=incidentId?incidentsDocs.data?.find(i=>i.id===incidentId):null;
        const lotIncident=incident?.lot_id?lotsClasses.get(incident.lot_id):null;
        const bienIncident=incident?.bien_id??lotIncident?.bien_id;
        if(bienIncident&&nomsBiens.has(bienIncident)){noms.add(nomsBiens.get(bienIncident)!);biensDoc.add(bienIncident);}
        const lot=l.entite==="lot"?lotsClasses.get(l.entite_id):l.entite==="bail"?lotsClasses.get(bauxClasses.get(l.entite_id)?.lot_id ?? ""):null;
        const bienLien=l.entite==="bien"?l.entite_id:lot?.bien_id, nom=bienLien?nomsBiens.get(bienLien):null;
        if(bienLien&&nom){noms.add(nom);biensDoc.add(bienLien);}
      }
      biensDesDocuments.set(d.id,biensDoc);
      const personnesDoc=(d.liens??[]).filter(l=>l.entite==="personne").map(l=>nomsPersonnes.get(l.entite_id)).filter(Boolean);
      nomsGroupes.set(d.id,noms.size?[...noms].sort((a,b)=>a.localeCompare(b,"fr")).join(" · "):personnesDoc.length?`Dossier de ${personnesDoc.join(", ")}`:d.liens?.some(l=>l.entite!=="organisation")?"Rattachement à vérifier":"Documents généraux");
    }
    // Une pièce dont tous les immeubles connus appartiennent à d'autres (facture d'un fournisseur) sort de la liste du détenteur choisi.
    if(choisi)docs=docs.filter(d=>{const siens=biensDesDocuments.get(d.id);return !siens?.size||[...siens].some(b=>choisi.biens.has(b));});
    docs.sort((a,b)=>(nomsGroupes.get(a.id)??"").localeCompare(nomsGroupes.get(b.id)??"","fr")||b.created_at.localeCompare(a.created_at));
  }
  // Le montant affiché vient uniquement de la facture explicitement liée à ce document.
  const lectureFactures = estProprietaire
    ? await lireParIdentifiants<{ document_id: string; montant_ttc_cents: number; validee_le: string | null; decision_motif: string | null; refusee_le: string | null }>(
        docs.filter(d => d.type === "facture_artisan").map(d => d.id),
        ids => supabase.from("intervention_factures")
          .select("document_id,montant_ttc_cents,validee_le,decision_motif,refusee_le")
          .eq("organization_id", orgId).in("document_id", ids))
    : { data: [], error: null, tronquee: false };
  const factureDuDocument = (id: string) => {
    const factures = lectureFactures.data?.filter(f => f.document_id === id) ?? [];
    return factures.length === 1 ? factures[0] : null;
  };
  const titreProprietaire = (d: DocRang) => {
    const ids = new Set((d.liens ?? []).flatMap(l => l.entite === "incident" ? [l.entite_id]
      : l.entite === "intervention" ? (interventionsDocs.data ?? []).filter(i => i.id === l.entite_id).map(i => i.incident_id) : []));
    const incidents = (incidentsDocs.data ?? []).filter(i => ids.has(i.id));
    return titreDocumentProprietaire(d.titre, {
      incident: incidents.length === 1 ? incidents[0].description : null,
      facture: factureDuDocument(d.id),
    });
  };
  const suiviSignatures = await lirePresentationSignatures(orgId, { documents: docs.filter(d => !d.purged_at).map(d => d.id) });

  const aRenouveler = [
    ...((aRenouvelerBrut ?? []) as ARenouveler[]),
    ...((diagnosticsARenouveler ?? []) as ARenouveler[]),
  ].filter((d, i, liste) => liste.findIndex(x => x.id === d.id) === i).sort((a, b) => a.expire_le.localeCompare(b.expire_le));
  const entreesTypes = ((statsTypes ?? []) as { type: string; total: number }[]).map(
    (s) => [s.type, Number(s.total)] as [string, number]
  );
  const totalVivants = entreesTypes.reduce((somme, [, n]) => somme + n, 0);

  // Les lectures d'appoint : si l'une échoue, la page reste utile mais elle le
  // DIT — sinon une répartition absente passerait pour un parc sans pièces et
  // un rattachement manquant pour une pièce sans personne.
  const lecturesManquees = [
    (erreurBiens || bienInvalide) && "le bien sélectionné",
    erreurStats && "la répartition par type",
    (erreurRenouveler || erreurDiagnosticsARenouveler) && "les documents à renouveler",
    erreurUsages && "l’échéance et le rattachement des rapports de diagnostic",
    erreurTotal && "le nombre total de documents",
    erreurPersonnes && "les personnes rattachées",
    erreurLot && "le lot d’où le dépôt a été ouvert",
    erreurClassement && "le classement par bien",
    (lectureFactures.error || lectureFactures.tronquee) && "les informations des factures d’artisan",
    suiviSignatures.erreur && "le suivi des signatures",
  ].filter((q): q is string => Boolean(q));

  // Ce que le compteur d'en-tête a le droit d'affirmer. Avec un filtre actif,
  // le total du parc et le total filtré ne sont PAS le même nombre : les deux
  // s'affichent, sinon l'en-tête décrit une liste qui n'est pas celle du dessous.
  // Le compte exact vient de l'en-tête Content-Range ; il peut manquer (24/09 :
  // l'émulateur local n'en pose pas sur une RPC, et la colonne n'affichait
  // jamais « · N »). Sous le plafond, la liste reçue EST le total : on le dit.
  // Au plafond sans compte, « 100+ » — jamais un chiffre plafonné qui se
  // lirait comme un total.
  const compteListe: number | null =
    // Sous un détenteur, la liste est encore triée après lecture : seul son propre compte est vrai.
    choisi ? (listePleine ? null : docs.length) : totalFiltre ?? (listePleine ? null : docs.length);
  const libelleCompte =
    compteListe === null
      ? `${PLAFOND_LISTE}+`
      : String(compteListe);
  const totalTronque =
    !erreurDocuments &&
    listePleine &&
    (compteListe === null || docs.length < compteListe);

  // L'état vide « propre » : aucun document, aucun filtre, aucune fiche
  // ouverte. Rien à filtrer ni à répartir : la page se réduit au guide et à
  // son seul geste de dépôt (24/09 — barre de filtres, deux cartes vides et
  // trois « Déposer » disaient la même chose).
  const parcVide = !erreurDocuments && !filtresActifs && docs.length === 0 && !sel;
  const indexSelection = docs.findIndex(d => d.id === sel);

  // Les liens préservent filtres et sélection (même motif que les incidents) ;
  // typeCible permet aux types cliquables de garder les autres filtres
  const lien = (
    selCible: string | null,
    typeCible: string | undefined = recherche.type
  ) => {
    const params = new URLSearchParams();
    if (recherche.bien) params.set("bien", recherche.bien);
    if (typeCible) params.set("type", typeCible);
    if (recherche.q) params.set("q", recherche.q);
    if (recherche.du) params.set("du", recherche.du);
    if (recherche.au) params.set("au", recherche.au);
    if (choisi) params.set("detenteur", choisi.id);
    if (selCible) params.set("sel", selCible);
    const q = params.toString();
    return `${base}/documents${q ? `?${q}` : ""}`;
  };

  // Le dépôt est une tâche à part entière : les filtres et la liste restent
  // dans l'adresse de retour, sans repousser le formulaire sous le premier écran.
  if (estProprietaire && sel === "depot") {
    return (
      <main className={`mx-auto w-full max-w-5xl flex-1 p-4 sm:p-7 ${styles.page}`}>
        <Link href={lotDepot?.retour ?? lien(null)} className="lien-discret mb-2 inline-flex min-h-11 items-center">
          {lotDepot?.retour ? "← Retour au lot" : "← Retour aux documents"}
        </Link>
        <div className={styles.entetePage}>
          <div className="entete-page">
            <TitreEcran rubrique="documents">Déposer un document</TitreEcran>
          </div>
        </div>
        <div className="max-w-2xl">
          <EchecLecture quoi={[erreurPersonnes && "les personnes rattachées", erreurLot && "le lot d’où le dépôt a été ouvert"].filter((q): q is string => Boolean(q))} />
          <Card>
            <CardContent>
              <FormulaireDepot orgId={orgId} personnes={personnes ?? []} lienAnnuler={lotDepot?.retour ?? lien(null)} typeInitial={recherche.type} lot={lotDepot} />
            </CardContent>
          </Card>
        </div>
      </main>
    );
  }

  return (
    // Même gabarit que les autres écrans de l'espace (audit 27/09 : en
    // max-w-6xl, le titre partait 12 px plus à gauche que partout ailleurs).
    <main className={`mx-auto w-full max-w-5xl flex-1 p-4 sm:p-7${estProprietaire ? ` ${styles.page}` : ""}`} data-document-ouvert={estProprietaire && Boolean(sel)}>
      {/* L'en-tête standard de l'espace (tour du 24/09) : le titre, la
          mention, l'action — sans fil d'Ariane, Documents est une page de
          premier niveau et le menu dit déjà où l'on est. Même ordre
          qu'Incidents : le compteur, l'action secondaire en lien discret,
          puis le seul bouton principal (charte 04). La phrase d'aide passe
          sous le filet. */}
      <div className={estProprietaire ? styles.entetePage : "mb-6"}>
        <div className="entete-page">
          {estProprietaire ? <div><TitreEcran rubrique="documents">Documents</TitreEcran><p>Classés par bien, les plus récents d’abord.</p>{perimetre && !sel && <FiltreDetenteur perimetre={perimetre} lien={id => avecDetenteur(`${base}/documents`, id ? { id } : null)} />}</div>
            : <TitreEcran rubrique="documents">Documents</TitreEcran>}
          <div className={`flex flex-wrap items-center gap-3${estProprietaire ? ` ${styles.actionsPage}` : ""}`}>
            {!estProprietaire && <span className="mono-discret">
              {portefeuille ? "Mon portefeuille · " : ""}
              {erreurDocuments ? (
                "nombre indisponible"
              ) : (
                <>
                  {libelleCompte} document
                  {compteListe === null || compteListe > 1 ? "s" : ""}
                  {filtresActifs && totalCourants != null && totalCourants !== compteListe
                    ? ` sur ${totalCourants}`
                    : ""}
                </>
              )}
            </span>}
            {/* Lot C du visuel (17/12) : à côté du bouton « Déposer », le second geste est un bouton secondaire, pas un
                texte bleu qu'on ne reconnaît pas comme une action. */}
            <Link href={`${base}/documents/catalogue`} className="btn-secondaire" aria-label={estProprietaire ? "Créer un document" : undefined}>
              {estProprietaire ? "Créer un document" : "Préparer un document"}
            </Link>
            {/* Parc vide : le guide, dessous, porte le seul geste de dépôt */}
            {!parcVide && (
              <Link href={lien("depot")} className="btn-or" aria-label={estProprietaire ? "Déposer un document" : undefined}>
                {estProprietaire ? "+ Déposer" : "+ Déposer un document"}
              </Link>
            )}
          </div>
        </div>
      </div>

      {estProprietaire && <NavigationBiens biens={biens ?? []} selection={recherche.bien} chemin={`${base}/documents`} parametres={choisi ? { detenteur: choisi.id } : {}} />}
      <EchecLecture quoi={lecturesManquees} />

      {/* Filtres — la recherche traite % et _ comme des caractères normaux.
          Sous 640 px (audit 09/09), chaque champ prend sa propre ligne :
          aucun débordement horizontal au niveau page. Les deux dates, courtes,
          partagent la leur (24/09). Parc vide : rien à filtrer, pas de barre. */}
      <div className={estProprietaire && !sel ? styles.colonnes : undefined}>
      <div className="min-w-0">
      {parcVide ? (
        <div className="vide-guide" data-ton="bleu">
          <p className="titre">Aucun document pour l’instant</p>
          <div className="geste flex flex-wrap items-center justify-center gap-x-1">
            <Link href={lien("depot")} className="btn-or">+ Déposer un document</Link>
            <InfoContextuelle libelle="Quels documents seront affichés ?">
              Les baux, diagnostics et justificatifs déposés ailleurs dans {MARQUE.nom} apparaissent aussi ici.
            </InfoContextuelle>
          </div>
        </div>
      ) : (
        <>
          {/* Les types présents, en onglets (maquette du 30/12/2026) ; la liste complète reste dans le filtre. */}
          {estProprietaire && entreesTypes.length > 1 && <nav className={styles.types} aria-label="Types de documents">
            <Link href={lien(null, "")} aria-current={!recherche.type ? "page" : undefined}>Tous</Link>
            {entreesTypes.slice().sort(([, a], [, b]) => b - a).slice(0, 6).map(([type, nombre]) =>
              <Link key={type} href={lien(null, type)} aria-current={recherche.type === type ? "page" : undefined}>{type === "devis" ? "Devis" : TYPES_DOCUMENT[type] ?? type}<span>{nombre}</span></Link>)}
          </nav>}
          {estProprietaire ? <FiltresProprietaire recherche={recherche} detenteur={choisi?.id} lienEffacer={`${base}/documents`} lienPersonnes={`${base}/personnes`} /> : <form method="get" className="barre-filtres mb-4 flex flex-wrap items-end gap-2">
            <div className="w-full sm:w-auto">
              <label htmlFor="type" className="libelle-champ mb-1 block">
                Type
              </label>
              <select
                id="type"
                name="type"
                defaultValue={recherche.type ?? ""}
                className="min-h-11 w-full rounded-[var(--rayon-champ)] border border-[var(--filet-champ)] bg-card px-3 text-sm sm:w-auto"
              >
                <option value="">Tous</option>
                {/* Le type de test (purge immédiate) est interne : il n'a rien à
                    faire dans un filtre d'utilisateur (24/09) */}
                {Object.entries(TYPES_DOCUMENT)
                  .filter(([valeur]) => valeur !== "document_test")
                  .map(([valeur, libelle]) => (
                    <option key={valeur} value={valeur}>
                      {libelle}
                    </option>
                  ))}
              </select>
            </div>
            <div className="grid w-full grid-cols-2 gap-2 sm:contents">
              <div className="w-full sm:w-auto">
                <label htmlFor="du" className="libelle-champ mb-1 block">
                  Du
                </label>
                <input
                  id="du"
                  name="du"
                  type="date"
                  defaultValue={recherche.du ?? ""}
                  className="min-h-11 w-full rounded-[var(--rayon-champ)] border border-[var(--filet-champ)] bg-card px-3 text-sm sm:w-auto"
                />
              </div>
              <div className="w-full sm:w-auto">
                <label htmlFor="au" className="libelle-champ mb-1 block">
                  Au
                </label>
                <input
                  id="au"
                  name="au"
                  type="date"
                  defaultValue={recherche.au ?? ""}
                  className="min-h-11 w-full rounded-[var(--rayon-champ)] border border-[var(--filet-champ)] bg-card px-3 text-sm sm:w-auto"
                />
              </div>
            </div>
            <div className="w-full flex-1 sm:min-w-40 sm:w-auto">
              <label htmlFor="q" className="libelle-champ mb-1 block">
                Recherche
              </label>
              <input
                id="q"
                name="q"
                type="search"
                placeholder="Titre…"
                defaultValue={recherche.q ?? ""}
                className="min-h-11 w-full rounded-[var(--rayon-champ)] border border-[var(--filet-champ)] bg-card px-3 text-sm"
              />
            </div>
            {sel && <input type="hidden" name="sel" value={sel} />}
            <button
              type="submit"
              className={buttonVariants({ variant: "outline", size: "sm", className: "min-h-11" })}
            >
              Filtrer
            </button>
          </form>}

          {estProprietaire && aRenouveler.length > 0 && (
            <details className={styles.renouvellements}>
              <summary>
                <TriangleAlert size={17} aria-hidden="true" />
                <span>{aRenouveler.length} document{aRenouveler.length > 1 ? "s" : ""} à renouveler</span>
                <span className={styles.voirRenouvellements}>Voir les documents</span>
              </summary>
              <ul>
                {aRenouveler.map((d) => <li key={d.id}>
                  <Link href={lien(d.id)}>
                    <span>{titreAffiche(d.titre) ?? "Sans titre"}<small>{d.rattachement ? `${d.rattachement} · ` : ""}Échéance : {formaterDate(d.expire_le)}</small></span>
                    <ChevronRight size={16} aria-hidden="true" />
                  </Link>
                </li>)}
              </ul>
            </details>
          )}

          {/* Vue scindée maquette : les documents à gauche, la fiche ou la vue
              d'ensemble à droite (?sel=…).
              Vue scindée mobile (socle 10/09) : `detail-actif` masque la liste
              sous 900px quand une sélection existe — la fiche (ou le formulaire
              de dépôt) remplace la liste au lieu d'être rendue dessous, avec un
              lien retour en tête. */}
          <div className={`split${sel ? " detail-actif" : estProprietaire ? "" : " split-apercu"}${estProprietaire ? ` ${styles.espaceDocuments}` : ""}`}>
            <div className="colonne-liste-split volet-liste">
              <div className="tete-liste">
                {/* L'intitulé de la colonne dit ce qu'elle CONTIENT : « tous les
                    documents » sous un filtre actif était faux. */}
                <span className="mono-discret">
                  {estProprietaire && !erreurDocuments ? <>
                    {libelleCompte} document{compteListe === null || compteListe !== 1 ? "s" : ""}
                    {filtresActifs && totalCourants != null && totalCourants !== compteListe ? ` sur ${totalCourants}` : ""}
                  </> : <>
                    {filtresActifs ? "Documents filtrés" : "Tous les documents"}
                    {!erreurDocuments ? ` · ${libelleCompte}` : ""}
                  </>}
                </span>
                {sel && !estProprietaire && (
                  <Link
                    href={lien(null)}
                    className="lien-discret inline-flex items-center gap-1.5"
                  >
                    Vue d’ensemble
                    <IndicateurLien />
                  </Link>
                )}
                {estProprietaire && !sel && !erreurDocuments && docs.length > 0 && <span className={styles.ordreListe}>Par bien · Plus récents dans chaque dossier</span>}
              </div>
              {erreurDocuments ? (
                /* Ni liste ni état vide : proposer « déposez la première pièce »
                   alors que la lecture a échoué serait un mensonge de plus. */
                <div className="p-3.5">
                  <EchecLecture quoi={["la liste des documents"]} />
                </div>
              ) : docs.length === 0 ? (
                /* Retrait du cadre de colonne, comme l'encart d'erreur : le
                   pointillé arrondi ne bute plus sur ses angles droits (24/09) */
                <div className="p-3.5">
                  <div className="vide-guide" data-ton="bleu">
                    {filtresActifs ? (
                      <>
                        <p className="titre">Aucun document ne correspond</p>
                        <p className="explication">
                          {estProprietaire ? "Essayez un autre titre ou retirez un filtre." : <>Le type, la période ou le titre cherché ne retiennent rien.
                          Repartez de la liste complète, puis resserrez d’un cran.</>}
                        </p>
                        <span className="geste">
                          <Link
                            href={`${base}/documents`}
                            className={`inline-flex items-center gap-1.5 ${buttonVariants({ variant: "outline", size: "sm" })}`}
                          >
                            Effacer les filtres
                            <IndicateurLien />
                          </Link>
                        </span>
                      </>
                    ) : (
                      /* Sans filtre, on n'arrive ici qu'avec une fiche ou le dépôt
                         ouverts à droite : l'en-tête porte déjà « Déposer ». */
                      <>
                        <p className="titre">Aucun document pour l’instant</p>
                        <p className="explication">
                          Baux, diagnostics et justificatifs déposés ailleurs dans
                          l’application se retrouvent ici tout seuls.
                        </p>
                      </>
                    )}
                  </div>
                </div>
              ) : (
                docs.map((d, indexDocument) => {
                  const actif = d.id === sel;
                  if (d.purged_at) {
                    // La fiche de traçabilité RGPD reste consultable (revue 26/08)
                    return (
                      <Link
                        key={d.id}
                        href={lien(d.id)}
                        className={`rang flex-wrap gap-y-2${actif ? " actif" : ""}`}
                        aria-current={actif ? "true" : undefined}
                      >
                        <small className="min-w-0 flex-1 italic">
                          Document purgé le {formaterDate(d.purged_at)} —{" "}
                          {estProprietaire && d.type === "devis" ? "Devis" : TYPES_DOCUMENT[d.type] ?? d.type} (supprimé à la fin de sa durée de conservation)
                        </small>
                        <IndicateurLien className="shrink-0" />
                      </Link>
                    );
                  }
                  const rattachements = (d.liens ?? [])
                    .filter((l) => l.entite === "personne")
                    .map((l) => nomsPersonnes.get(l.entite_id) ?? "Personne")
                    .join(", ");
                  const rapport = syntheseRapport(usages.get(d.id) ?? []);
                  const presentation = presentationRapport(d, rapport, doc => estProprietaire ? presentationDocumentProprietaire(doc, etatSignatureDocument(suiviSignatures.circuits, d.id, suiviSignatures.signesDeposes), false, factureDuDocument(d.id)) : presentationDocument(doc, etatSignatureDocument(suiviSignatures.circuits, d.id, suiviSignatures.signesDeposes)));
                  const lieA = rapport?.rattachements.map(r => r.libelle).join(", ");
                  if (estProprietaire) {
                    const Icone = d.mime_type?.startsWith("image/") ? FileImage : FileText;
                    const groupe=nomsGroupes.get(d.id)??"Classement indisponible";
                    const debutGroupe=indexDocument===0 || nomsGroupes.get(docs[indexDocument-1].id)!==groupe;
                    return <div key={d.id}>{debutGroupe && <h2 className={styles.groupeBien}>{groupe}</h2>}<Link
                      href={lien(d.id)}
                      className={`${styles.documentLigne}${actif ? ` ${styles.documentActif}` : ""}`}
                      aria-current={actif ? "true" : undefined}
                    >
                      <span className={styles.iconeFichier} aria-hidden="true"><Icone size={19} strokeWidth={1.6} /></span>
                      <span className={styles.identiteDocument}>
                        <span className={styles.titreLigne}>{titreProprietaire(d)}</span>
                        <span className={styles.metaDocument}>{estProprietaire && d.type === "devis" ? "Devis" : TYPES_DOCUMENT[d.type] ?? d.type}{lieA && ` · ${lieA}`}{rattachements && ` · ${rattachements}`}</span>
                      </span>
                      <time className={styles.dateDocument} dateTime={d.created_at} title="Date de dépôt">{formaterDate(d.created_at)}</time>
                      <span className={`${styles.statutDocument} puce ${presentation.classe}`} title={presentation.detail}>{presentation.libelle}</span>
                      <span className={styles.ouvrirDocument} aria-hidden="true"><IndicateurLien /><ChevronRight size={16} /></span>
                    </Link></div>;
                  }
                  return (
                    <Link
                      key={d.id}
                      href={lien(d.id)}
                      className={`rang flex-wrap gap-y-2${actif ? " actif" : ""}`}
                      aria-current={actif ? "true" : undefined}
                    >
                      <span className="min-w-0 flex-1">
                        <b className={estProprietaire ? styles.titreLigne : "block truncate"}>{titreAffiche(d.titre) ?? "Sans titre"}</b>
                        {/* Le détail passe à la ligne au lieu d'être tronqué
                            (25/09 : « · 160… » à 1280 px comme à 390 px). */}
                        <small className="block">
                          {estProprietaire && d.type === "devis" ? "Devis" : TYPES_DOCUMENT[d.type] ?? d.type}
                          {" · "}
                          {formaterDate(d.created_at)}
                          {!estProprietaire && d.taille_octets ? ` · ${formaterTaille(d.taille_octets)}` : ""}
                          {lieA && ` · ${lieA}`}
                          {rattachements && ` · ${rattachements}`}
                        </small>
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {/* Ouvrir une fiche ne recharge pas la liste : l'anneau
                            sur la ligne cliquée confirme le geste */}
                        <IndicateurLien />
                        {/* La conservation reste dans le détail ; ici on lit l’état du fichier. */}
                        <span
                          className={`puce ${presentation.classe}`}
                          title={presentation.detail}
                        >
                          {presentation.libelle}
                        </span>
                        {/* Le rang se clique en entier ; la flèche le dit
                            (25/09 : sans elle, la puce passait pour le seul
                            contenu de droite et rien n'invitait à ouvrir). */}
                        <span aria-hidden className="text-muted-foreground">→</span>
                      </span>
                    </Link>
                  );
                })
              )}
              {/* La colonne dit ce qu'elle ne montre pas. Sans cette ligne, 100
                  pièces sur 340 se lisaient comme 340 pièces (relevé du 11/09). */}
              {totalTronque && (
                <p className="border-t border-border px-3.5 py-2.5 text-[length:var(--pas-appui)] text-[var(--texte-secondaire)]">
                  Les {docs.length} documents les plus récents
                  {compteListe !== null ? `, sur ${compteListe}` : ""}. Affinez par
                  type, par période ou par titre pour atteindre les autres.
                </p>
              )}
            </div>

            {sel ? (
              <div className="min-w-0">
                {/* Visible sous 900px seulement (.retour-liste) : la liste est masquée */}
                {estProprietaire ? <nav className={styles.navigationDocument} aria-label="Navigation des documents">
                  <Link href={lien(null)}><ArrowLeft size={16} aria-hidden="true" />Retour à la liste</Link>
                  {indexSelection >= 0 && docs.length > 1 && <div className={styles.parcourirDocuments}>
                    {indexSelection > 0 ? <Link href={lien(docs[indexSelection - 1].id)} aria-label="Document précédent" title="Document précédent"><ChevronLeft size={18} aria-hidden="true" /></Link> : <span aria-disabled="true" aria-label="Document précédent"><ChevronLeft size={18} aria-hidden="true" /></span>}
                    {indexSelection < docs.length - 1 ? <Link href={lien(docs[indexSelection + 1].id)} aria-label="Document suivant" title="Document suivant"><ChevronRight size={18} aria-hidden="true" /></Link> : <span aria-disabled="true" aria-label="Document suivant"><ChevronRight size={18} aria-hidden="true" /></span>}
                  </div>}
                </nav> : <Link href={lien(null)} className="retour-liste mb-2">← Retour aux documents</Link>}
                {sel === "depot" ? (
                  <Card className="h-fit">
                    <CardHeader>
                      <CardTitle className="text-base">Déposer un document</CardTitle>
                      <CardDescription>
                        PDF, JPEG ou PNG · 10 Mo max · contenu réel vérifié · doublons
                        refusés. Le type choisi décide de qui peut voir le document et
                        de sa durée de conservation.
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <FormulaireDepot orgId={orgId} personnes={personnes ?? []} lot={lotDepot} />
                    </CardContent>
                  </Card>
                ) : (
                  <PaneDocument key={sel} orgId={orgId} documentId={sel} lienFermer={lien(null)} />
                )}
              </div>
            ) : !estProprietaire ? (
              <div className="space-y-3.5">
                {aRenouveler.length > 0 && (
                  <Card data-tone="critical">
                    {/* Sans pt-5 : la Card pose déjà sa marge (24/09) */}
                    <CardContent>
                      <div className="entete-carte">
                        <h2 className="titre-carte text-base font-medium">Documents à renouveler</h2>
                        <span className="puce puce-rouge">{aRenouveler.length}</span>
                      </div>
                      <ul className="divide-y divide-border text-sm">
                        {aRenouveler.map((d) => (
                          <li key={d.id}>
                            <Link
                              href={lien(d.id)}
                              className="flex items-center justify-between gap-3 py-2 hover:underline pointer-coarse:min-h-11"
                            >
                              <span className="min-w-0 flex-1 truncate">
                                {titreAffiche(d.titre) ?? "Sans titre"}
                                <small className="ml-2 text-muted-foreground">
                                  {d.rattachement ? `${d.rattachement} · ` : ""}expire le {formaterDate(d.expire_le)}
                                </small>
                              </span>
                              <span className="flex shrink-0 items-center gap-1.5">
                                <IndicateurLien />
                                <span className="puce puce-rouge">à renouveler</span>
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </CardContent>
                  </Card>
                )}

                <Card className="carte-rubrique" data-ton="bleu">
                  <CardContent>
                    <div className="entete-carte">
                      <h2 className="titre-carte text-base font-medium">Répartition des documents</h2>
                    </div>
                    {entreesTypes.length === 0 ? (
                      <p className="vide">Aucun document à répartir pour l’instant.</p>
                    ) : (
                      <>
                        <div
                          className="mb-3 flex h-2.5 gap-1 overflow-hidden rounded-full"
                          aria-hidden
                        >
                          {entreesTypes.map(([t, n], i) => (
                            <span
                              key={t}
                              style={{
                                flex: n,
                                background: COULEURS_TYPES[i % COULEURS_TYPES.length],
                              }}
                              title={`${TYPES_DOCUMENT[t] ?? t} : ${n}`}
                            />
                          ))}
                        </div>
                        <ul className="divide-y divide-border text-sm">
                          {entreesTypes.map(([t, n], i) => (
                            <li key={t}>
                              {/* Chaque type est un filtre cliquable (maquette) —
                                  les autres filtres sont conservés */}
                              <Link
                                href={lien(null, t)}
                                className="flex items-center justify-between gap-3 py-1.5 hover:underline pointer-coarse:min-h-11"
                              >
                                <span className="flex min-w-0 flex-1 items-center gap-2">
                                  <span
                                    aria-hidden
                                    className="inline-block size-[9px] shrink-0"
                                    style={{
                                      background: COULEURS_TYPES[i % COULEURS_TYPES.length],
                                    }}
                                  />
                                  {TYPES_DOCUMENT[t] ?? t}
                                </span>
                                <span className="flex shrink-0 items-center gap-1.5">
                                  <IndicateurLien />
                                  <span className="mono-discret">{n}</span>
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                        <p className="mt-3 text-xs text-muted-foreground">
                          Le type d’un document décide de qui peut le voir et de
                          sa durée de conservation. {totalVivants}{" "}
                          document{totalVivants > 1 ? "s" : ""} conservé
                          {totalVivants > 1 ? "s" : ""}, hors documents purgés (supprimés à la fin de leur durée de conservation).
                        </p>
                      </>
                    )}
                  </CardContent>
                </Card>
              </div>
            ) : null}
          </div>
        </>
      )}
      </div>
      {estProprietaire && !sel && <aside className={styles.manquants} aria-label="À compléter">
        <Suspense fallback={null}><ManquantsProprietaire supabase={supabase} orgId={orgId} userId={user.id} base={base} perimetre={choisi} /></Suspense>
        <Suspense fallback={null}><QuittancesDuMois supabase={supabase} orgId={orgId} base={base} perimetre={choisi} /></Suspense>
      </aside>}
      </div>
    </main>
  );
}
