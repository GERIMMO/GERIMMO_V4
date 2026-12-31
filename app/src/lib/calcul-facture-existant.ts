import { nombreAffiche } from "@/lib/nombre-affiche";
import type { SupabaseClient } from "@supabase/supabase-js";
import { clesPourFourniture, lotsDeLaCle, partsEgalesEnregistrees } from "@/lib/cle-facture";
import { consommationMesuree, controleCompteurGeneral } from "@/lib/controle-compteur-general";
import { segmentsConsommation } from "@/lib/segments-consommation";
import { sansJargon } from "@/lib/erreurs";
import { proposerPartsOccupation, type RepartitionFourniture, type OccupationRepartition, type ChambreRepartition } from "@/lib/proposition-repartition";
import { compteursDuContrat, type ContratFourniture } from "@/lib/consommations";
import { lireCollectionConsommations, lireLiensConsommations } from "@/lib/lecture-consommations";
import { periodesCompteurs, compteursPourFacture } from "@/lib/compteurs-facture";

import type { EtatRepartition } from "@/app/actions/repartition-fourniture";
export async function calculerFactureExistante(supabase:SupabaseClient,orgId:string,factureId:string,f:FormData):Promise<EtatRepartition> {
  try {
    const { data: facture, error: ef } = await supabase.from("factures_fourniture").select("*").eq("organization_id", orgId).eq("id", factureId).single();
    if (!facture || ef) return { erreur: "La facture n’est pas accessible." };
    const { data: contrat, error: ec } = await supabase.from("contrats_fourniture").select("*").eq("organization_id", orgId).eq("id", facture.contrat_id).single();
    if (!contrat || ec) return { erreur: "Le contrat n’est pas accessible." };
    const c = contrat as ContratFourniture;
    const mode = String(f.get("mode") ?? "cle");
    if (!["cle", "egales", "consommations"].includes(mode)) return { erreur: "Choisissez une clé de répartition." };
    const lr = await lireCollectionConsommations((debut, fin) => supabase.from("lots").select("id,nom", { count: "exact" }).eq("organization_id", orgId).eq("bien_id", c.bien_id).order("id").range(debut, fin));
    if (lr.error) return { erreur: "Les logements sont indisponibles." };
    const lotsBien = (lr.data ?? []).filter(l => !c.lot_id || l.id === c.lot_id);
    const cleNecessaire = !c.lot_id && (mode !== "consommations" || facture.frais_fixes_cents > 0);
    const cles = c.lot_id ? { data: [], error: null } : await lireCollectionConsommations((debut, fin) => supabase.from("cles_repartition")
      .select("id,categorie_fourniture,date_effet,invalidated_at,cle_repartition_lignes(lot_id,pourcentage)", { count: "exact" })
      .eq("organization_id", orgId).eq("bien_id", c.bien_id).lte("date_effet", facture.periode_fin)
      .order("date_effet", { ascending: false }).order("id").range(debut, fin));
    if (cles.error) return { erreur: "La clé du bâtiment n’a pas pu être chargée." };
    const regles = clesPourFourniture(cles.data, c.categorie, facture.periode_debut, facture.periode_fin);
    if (regles.changeDediee || (cleNecessaire && regles.changee)) return { erreur: "La clé a changé pendant la période facturée. Séparez les périodes avant la répartition." };
    if (cleNecessaire && !regles.cle) return { erreur: "Enregistrez la clé applicable à cette période dans la fiche du bâtiment." };
    const lots = lotsDeLaCle(lotsBien, regles.dediee);
    if (!lots.length) return { erreur: "Aucun lot n’est concerné par ce contrat." };
    if (mode === "egales" && cleNecessaire && !partsEgalesEnregistrees(regles.pertinentes, lots, facture.periode_debut, facture.periode_fin)) {
      return { erreur: "Les parts égales doivent correspondre à la clé enregistrée pour ces lots." };
    }
    const br = await lireLiensConsommations(lots.map(l => l.id), (ids, debut, fin) => supabase.from("baux").select("id,lot_id,chambre_id,date_debut,date_fin,charges_mode", { count: "exact" }).eq("organization_id", orgId).in("lot_id", ids).in("etat", ["actif", "preavis", "termine"]).order("id").range(debut, fin));
    if (br.error) return { erreur: "Les périodes de location sont indisponibles." };
    const baux = br.data as OccupationRepartition[];
    const cle = cleNecessaire ? regles.cle : undefined;
    const poids = cle ? new Map(cle.cle_repartition_lignes.map(l => [l.lot_id, Math.round(Number(l.pourcentage) * 100)]))
      : new Map(lots.map(l => [l.id, 1]));
    const recuperable = c.role_payeur !== "locataire" && f.get("recuperable") === "on";
    let motif = cle ? `Clé du bâtiment applicable depuis le ${cle.date_effet}, puis prorata des jours d’occupation.`
      : "Prorata des jours d’occupation.";
    motif += " La vacance et les forfaits restent au propriétaire.";
    const choixColoc = String(f.get("colocation") ?? "");
    if (choixColoc && !["egales", "surfaces"].includes(choixColoc)) return { erreur: "Vérifiez la clé entre les chambres." };
    const chambresR = choixColoc ? await lireLiensConsommations(lots.map(l => l.id), (ids, debut, fin) => supabase.from("lot_chambres").select("id,lot_id,surface_m2", { count: "exact" }).eq("organization_id", orgId).in("lot_id", ids).order("id").range(debut, fin)) : { data: [], error: null };
    if (chambresR.error) return { erreur: "Les chambres n’ont pas pu être chargées." };
    const colocation = choixColoc ? { mode: choixColoc as "egales" | "surfaces", chambres: (chambresR.data ?? []) as ChambreRepartition[] } : undefined;
    if (colocation) motif += colocation.mode === "egales" ? " Colocation : parts égales par chambre, chambres vacantes comprises." : " Colocation : parts suivant les surfaces des chambres, vacance conservée au propriétaire.";
    const lotsPonderes = lots.map(lot => ({ ...lot, poids: poids.get(lot.id) ?? 0 }));
    const lotsPourLaCle = mode === "consommations" && cle && !regles.dediee
      ? lotsPonderes.filter(lot => lot.poids !== 0)
      : lotsPonderes;
    let parts = proposerPartsOccupation(lotsPourLaCle, baux, facture.periode_debut, facture.periode_fin, c.categorie, recuperable, colocation);
    if (mode === "consommations") {
      const { data: compteursBien, error } = await lireCollectionConsommations((debut, fin) => supabase.from("compteurs_consommation").select("id,lot_id,contrat_id,type,date_index_initial,index_initial,unite,compteur_principal_id,remplacement:remplacements_compteur!ancien_id(ancien_id,nouveau_id,date_pose)", { count: "exact" }).eq("organization_id", orgId).eq("bien_id", c.bien_id).lte("date_index_initial", facture.periode_fin).order("id").range(debut, fin));
      if (error) return { erreur: "Les compteurs n’ont pas pu être chargés." };
      const compteurs = compteursDuContrat(compteursBien, c.id, facture.periode_fin);
      const cr = await lireLiensConsommations(compteurs.map(c => c.id), (ids, debut, fin) => supabase.from("releves_consommation").select("id,compteur_id,date_releve,index_releve", { count: "exact" }).eq("organization_id", orgId).in("compteur_id", ids).order("id").range(debut, fin));
      if (cr.error) return { erreur: "Les dates des relevés n’ont pas pu être chargées." };
      const liens = compteurs.flatMap(m => m.remplacement ?? []);
      const periodesMesurees = new Map<string,{debut:string;fin:string}>();
      const avant = parts;
      parts = [];
      for (const lot of lots) {
        const choix = String(f.get(`compteur_${lot.id}`) ?? "");
        const chaines = periodesCompteurs(compteurs, liens, facture.periode_debut, facture.periode_fin, c.categorie, lot.id, choix);
        const completes = chaines.filter(chaine => chaine.every(p =>
          compteursPourFacture([p.compteur], cr.data, {periode_debut:p.debut, periode_fin:p.fin}, c.categorie, lot.id).length === 1));
        if (completes.length !== 1) return { erreur: completes.length ? `Plusieurs compteurs couvrent cette période pour ${lot.nom}. Vérifiez le compteur concerné avant de répartir.` : `Il manque un relevé au début ou à la fin de la facture pour ${lot.nom}. Vérifiez aussi les index du remplacement.` };
        const chaine = completes[0];
        const dates: string[] = [];
        for (const p of chaine) {
          const m = p.compteur;
          if (facture.unite_consommation && m.unite !== facture.unite_consommation) return {erreur: `Le compteur de ${lot.nom} et la facture doivent utiliser la même unité.`};
          consommationMesuree(m, cr.data, p.debut, p.fin);
          dates.push(p.debut, p.fin, ...cr.data.filter(r => r.compteur_id === m.id && r.date_releve > p.debut && r.date_releve < p.fin).map(r => r.date_releve));
          periodesMesurees.set(m.id,{debut:p.debut,fin:p.fin});
        }
        const segments = segmentsConsommation({ lotId: lot.id, compteurId: chaine[0].compteur.id, datesRelevees: dates, debut: facture.periode_debut, fin: facture.periode_fin,
          baux, partsFixes: avant, categorie: c.categorie, recuperable, colocation });
        for (const segment of segments) {
          const p = chaine.find(p => p.debut <= segment.periode_debut! && p.fin >= segment.periode_fin!);
          if (!p) throw new Error("Le segment ne correspond à aucun compteur.");
          parts.push({...segment, compteur_id:p.compteur.id});
        }
      }
      const bilans = controleCompteurGeneral(compteurs, cr.data, [...periodesMesurees.keys()], facture.periode_debut, facture.periode_fin, periodesMesurees);
      if (!Number(facture.frais_fixes_cents)) motif = "Répartition de la part variable aux consommations réelles.";
      motif += " Consommations vérifiées aux dates exactes de la facture ; frais fixes suivant la clé ; écart du compteur général conservé au propriétaire.";
      for (const b of bilans) motif += ` Compteur principal : ${nombreAffiche(b.general)} ${b.unite}, divisionnaires retenus : ${nombreAffiche(b.divisionnaires)} ${b.unite}, écart : ${nombreAffiche(b.ecart)} ${b.unite}.`;
    }
    const { data: id, error } = await supabase.rpc("preparer_repartition_fourniture", { p_facture: factureId, p_parts: parts, p_motif: motif, p_mode: mode === "consommations" ? "consommations" : "cle", p_reglages: { mode_interface: mode, colocation: choixColoc || null } });
    if (error || !id) return { erreur: sansJargon(error?.message ?? "La répartition n’a pas été préparée.") };
    const r = await supabase.from("repartitions_fourniture").select("*").eq("organization_id", orgId).eq("id", id).single();
    if (r.error) return { erreur: "La répartition a été préparée mais son aperçu est indisponible. Rechargez la page." };
    return { repartition: r.data as RepartitionFourniture };
  } catch (e) { return { erreur: sansJargon(e instanceof Error ? e.message : "La répartition n’a pas pu être préparée.") }; }
}
