import { verifierAccesEspace } from "@/lib/espace";
import { aujourdhuiParis } from "@/lib/ged";
import { VuePersonnes } from "./vue-personnes";
import parcours from "@/components/presentation-parcours.module.css";
import { rolesDePersonne } from "@/lib/roles-personnes";
import { EchecLecture } from "../documents/echec-lecture";
import { FormulairePersonne } from "./formulaire-personne";
import { ListePersonnes, type PersonneListe } from "./liste-personnes";
import { lireRetourBailPersonne, suiteCreationPersonne } from "@/lib/retour-bail-personne";
import { lireToutEnReponse } from "@/lib/lecture-complete";
import { MARQUE } from "@/lib/marque";
import { situerDetention } from "@/lib/dates-detention";
import { Suspense } from "react";
import listeFiche from "@/components/liste-fiche.module.css";
import { FiltreDetenteur } from "@/components/filtre-detenteur";
import { avecDetenteur, detenteurDemande, lirePerimetreDetenteur } from "@/lib/perimetre-detenteur";
import { finProche, jourLu, lireTermesDesBaux, loyerDuMois, seReconduit } from "@/lib/fiche-immeuble";
import { totalLoyersDuParc } from "@/lib/locations-parc";
import { chargerRetardsARelancer } from "@/lib/retards-a-relancer";
import { baseEspace } from "@/lib/racine-espace";
import { lireEcheancesMensuelles } from "@/lib/suivi-mensuel-loyers";
import { ApercuPersonne } from "./apercu-personne";

const MOIS_COURTS = ["de janv.", "de févr.", "de mars", "d’avr.", "de mai", "de juin", "de juil.", "d’août", "de sept.", "d’oct.", "de nov.", "de déc."];

// La rubrique comprend aussi les propriétaires : son titre couvre tous les rôles.
export async function generateMetadata(props: PageProps<"/agence/[orgId]/personnes">) {
  const { orgId } = await props.params;
  await verifierAccesEspace(orgId);
  return { title: `Personnes — ${MARQUE.nom}` };
}

// Les personnes de l'agence. La fiche n'a pas de rôle en propre (module 0b) :
// il se déduit des détentions, des baux et des mandats — et la liste l'affiche,
// sinon elle n'apprend rien.
export default async function PagePersonnes(props: PageProps<"/agence/[orgId]/personnes">) {
  const { orgId } = await props.params;
  const { supabase, role, user, estProprietaire } = await verifierAccesEspace(orgId);
  const base = baseEspace(orgId, estProprietaire);
  // Audit du 01/12/2026 : une fiche créée depuis un bail en préparation y revient (lib/retour-bail-personne.ts).
  const demande = await props.searchParams;
  const retourDemande = lireRetourBailPersonne(demande);

  const aujourdhui = aujourdhuiParis();
  const [
    { data: personnes, error: erreurPersonnes },
    { data: detentions, error: erreurDetentions },
    { data: mandats, error: erreurMandats },
    { data: baux, error: erreurBaux },
    { data: bailPersonnes, error: erreurBailPersonnes },
    { data: lots, error: erreurLots },
    { data: biens, error: erreurBiens },
    { data: nonLusRows, error: erreurNonLus },
    perimetre,
  ] = await Promise.all([
    // Audit du 02/12/2026 (PA-VOLUME-06) : une agence de quelques centaines de lots dépasse vite 1 000 personnes, baux ou
    // liens de bail — le plafond de lignes de l'API, qui coupe sans le dire. Le compte de fiches et les rôles déduits
    // (un locataire dont le bail tombait après la 1 000ᵉ ligne perdait son rôle) se calculaient sur une partie des données.
    // Chaque table se lit donc en entier, page par page (ordre stable, compte exact vérifié) ; une lecture qui ne peut pas
    // être prouvée complète est une lecture en échec, et l'écran la nomme.
    lireToutEnReponse<{ id: string; nom: string; prenom: string | null; email: string | null; telephone: string | null }>(
      (debut, fin) => supabase.from("persons").select("id, nom, prenom, email, telephone", { count: "exact" })
        .eq("organization_id", orgId).is("archived_at", null).order("nom").order("id").range(debut, fin),
      (p) => p.id
    ),
    lireToutEnReponse<{ id: string; person_id: string; date_debut: string; date_fin: string | null; lot_id: string }>(
      (debut, fin) => supabase.from("detentions").select("id, person_id, date_debut, date_fin, lot_id", { count: "exact" })
        .eq("organization_id", orgId).order("id").range(debut, fin),
      (d) => d.id
    ),
    lireToutEnReponse<{ id: string; person_id: string }>(
      (debut, fin) => supabase.from("mandats").select("id, person_id", { count: "exact" })
        .eq("organization_id", orgId).eq("etat", "actif").order("id").range(debut, fin),
      (m) => m.id
    ),
    lireToutEnReponse<{ id: string; locataire_principal: string | null; etat: string; type: string; meuble_etudiant: boolean | null; lot_id: string | null; date_debut: string | null; date_fin: string | null; loyer_hc: number | string | null; charges: number | string | null }>(
      (debut, fin) => supabase.from("baux").select("id, locataire_principal, etat, type, meuble_etudiant, lot_id, date_debut, date_fin, loyer_hc, charges", { count: "exact" })
        .eq("organization_id", orgId).order("id").range(debut, fin),
      (b) => b.id
    ),
    lireToutEnReponse<{ id: string; person_id: string; role: string; bail_id: string; date_depart: string | null }>(
      (debut, fin) => supabase.from("bail_personnes").select("id, person_id, role, bail_id, date_depart", { count: "exact" })
        .eq("organization_id", orgId).order("id").range(debut, fin),
      (l) => l.id
    ),
    // Lots rattachables depuis l'assistant (adresse du bien pour la recherche).
    // Pas d'embed lots→biens : la table a deux clés étrangères vers biens
    // (simple + composite), PostgREST refuse la jointure ambiguë et la liste
    // sortait vide (recette 13/08) — deux requêtes plates, jointure en mémoire.
    lireToutEnReponse<{ id: string; nom: string; bien_id: string }>(
      (debut, fin) => supabase.from("lots").select("id, nom, bien_id", { count: "exact" })
        .eq("organization_id", orgId).neq("etat", "archive").order("nom").order("id").range(debut, fin),
      (l) => l.id
    ),
    lireToutEnReponse<{ id: string; nom: string; address_line1: string; city: string }>(
      (debut, fin) => supabase.from("biens").select("id, nom, address_line1, city", { count: "exact" })
        .eq("organization_id", orgId).is("archived_at", null).order("id").range(debut, fin),
      (b) => b.id
    ),
    supabase.rpc("messages_non_lus_gerant", { p_org: orgId }),
    estProprietaire ? lirePerimetreDetenteur(supabase, orgId, detenteurDemande(demande.detenteur)) : null,
  ]);

  const nonLusParPersonne = new Map(
    ((nonLusRows ?? []) as { person_id: string; non_lus: number }[]).map((r) => [
      r.person_id,
      r.non_lus,
    ])
  );

  const bienParId = new Map((biens ?? []).map((b) => [b.id, b]));
  const lotsActifs = (lots ?? []).filter((lot) => bienParId.has(lot.bien_id));
  const idsLotsActifs = new Set(lotsActifs.map((lot) => lot.id));
  const detentionsCourantes = (detentions ?? []).filter((detention) =>
    idsLotsActifs.has(detention.lot_id) && situerDetention(detention, aujourdhui) === "actuelle",
  );
  const liensBailCourants = (bailPersonnes ?? []).filter((lien) => !lien.date_depart || lien.date_depart >= aujourdhui);

  // Les rôles en cours se déduisent des détentions actuelles et des baux vivants.
  const bauxVivants = new Set(
    ((baux ?? []) as { id: string; etat: string }[])
      .filter((b) => b.etat === "actif" || b.etat === "preavis")
      .map((b) => b.id)
  );
  const liens = {
    proprietaires: new Set(detentionsCourantes.map((d) => d.person_id)),
    mandants: new Set(((mandats ?? []) as { person_id: string }[]).map((m) => m.person_id)),
    locataires: new Set([
      ...((baux ?? []) as { locataire_principal: string | null; etat: string }[])
        .filter((b) => (b.etat === "actif" || b.etat === "preavis") && b.locataire_principal)
        .map((b) => b.locataire_principal as string),
      ...liensBailCourants
        .filter((l) => l.role === "colocataire" && bauxVivants.has(l.bail_id))
        .map((l) => l.person_id),
    ]),
    garants: new Set(
      liensBailCourants
        .filter((l) => l.role === "garant" && bauxVivants.has(l.bail_id))
        .map((l) => l.person_id)
    ),
  };

  // La liste dit ce que dit la fiche : une personne d'un bail encore en préparation
  // n'est pas « Sans bail en cours » (audit #264, FL-09 ; mêmes libellés que la fiche).
  const bauxEnPreparation = new Set(
    ((baux ?? []) as { id: string; etat: string }[]).filter((b) => b.etat === "brouillon").map((b) => b.id)
  );
  const enPreparation = {
    locataires: new Set([
      ...((baux ?? []) as { id: string; locataire_principal: string | null }[])
        .filter((b) => bauxEnPreparation.has(b.id) && b.locataire_principal)
        .map((b) => b.locataire_principal as string),
      ...liensBailCourants
        .filter((l) => l.role === "colocataire" && bauxEnPreparation.has(l.bail_id))
        .map((l) => l.person_id),
    ]),
    garants: new Set(
      liensBailCourants
        .filter((l) => l.role === "garant" && bauxEnPreparation.has(l.bail_id))
        .map((l) => l.person_id)
    ),
  };

  // Chez le propriétaire, le tableau dit où loge chaque locataire, si son loyer du mois est là et quand vient le terme de son bail
  // (maquette du 30/12/2026). Au-delà du plafond, les termes calculés par la base ne sont pas demandés un à un.
  const TERMES_MAX = 200;
  const mois = aujourdhui.slice(0, 7);
  // Un détenteur choisi : les personnes de ses baux, et lui-même ; le logement affiché est l'un des siens.
  const choisi = perimetre?.choisi ?? null;
  const bauxEnCours = estProprietaire && !erreurBaux ? (baux ?? []).filter(b => bauxVivants.has(b.id) && (!choisi || choisi.baux.has(b.id))) : [];
  const [echeances, termes] = estProprietaire ? await Promise.all([
    lireEcheancesMensuelles(supabase, orgId, mois),
    bauxEnCours.length <= TERMES_MAX ? lireTermesDesBaux(supabase, bauxEnCours, aujourdhui) : new Map<string, string | null>(bauxEnCours.map(b => [b.id, b.date_fin?.slice(0, 10) ?? null])),
  ]) : [null, new Map<string, string | null>()];
  const retards = echeances ? await chargerRetardsARelancer(supabase, orgId, echeances, aujourdhui) : null;
  const parBail = retards && !retards.erreur ? new Map(retards.baux.map(b => [b.bail_id, b.reste])) : null;
  const lotParId = new Map((lots ?? []).map(l => [l.id, l]));
  const bailDe = new Map<string, (typeof bauxEnCours)[number]>();
  for (const bail of bauxEnCours) {
    if (bail.locataire_principal && !bailDe.has(bail.locataire_principal)) bailDe.set(bail.locataire_principal, bail);
    for (const lien of liensBailCourants) if (lien.bail_id === bail.id && lien.role === "colocataire" && !bailDe.has(lien.person_id)) bailDe.set(lien.person_id, bail);
  }
  const situer = (personId: string): PersonneListe["location"] => {
    const bail = bailDe.get(personId), lot = bail?.lot_id ? lotParId.get(bail.lot_id) : undefined;
    if (!bail) return undefined;
    const bien = lot ? bienParId.get(lot.bien_id) : undefined, fin = termes.get(bail.id) ?? null;
    const loyer = loyerDuMois(bail.id, echeances, parBail);
    return { lot: lot ? (lot.nom === "Lot unique" && bien ? bien.nom : lot.nom) : "Logement archivé", bien: lot?.nom === "Lot unique" ? null : bien?.nom ?? null,
      loyer, attendu: echeances !== null && (loyer.ton === "urgent" || loyer.ton === "attente"), fin: fin ? jourLu(fin) : null, finProche: bail.etat === "preavis" || (!seReconduit(bail) && finProche(fin, aujourdhui)) };
  };

  const fiches: PersonneListe[] = (
    (personnes ?? []) as Omit<PersonneListe, "roles">[]
  ).filter(p => !choisi || choisi.personnes.has(p.id)).map((p) => ({
    ...p,
    roles: [
      ...rolesDePersonne(p.id, liens, role === "proprietaire_direct"),
      ...(!liens.locataires.has(p.id) && enPreparation.locataires.has(p.id)
        ? [{ libelle: "Locataire · Bail en préparation", classe: "text-muted-foreground", puce: "puce-grise" }] : []),
      ...(!liens.garants.has(p.id) && enPreparation.garants.has(p.id)
        ? [{ libelle: "Garant · Bail en préparation", classe: "text-muted-foreground", puce: "puce-grise" }] : []),
    ],
    bailEnPreparation: enPreparation.locataires.has(p.id) || enPreparation.garants.has(p.id),
    messagesNonLus: nonLusParPersonne.get(p.id) ?? 0,
    location: situer(p.id),
  }));
  // La fiche en bref : celle de l'adresse, sinon le premier locataire dont le loyer est attendu, sinon la première.
  const choisie = estProprietaire ? fiches.find(f => f.id === demande.fiche) ?? fiches.find(f => f.location?.loyer.ton === "urgent") ?? fiches[0] ?? null : null;
  const bailChoisi = choisie ? bailDe.get(choisie.id) : undefined;
  const nbLocataires = fiches.filter(f => liens.locataires.has(f.id)).length, nbAttendus = fiches.filter(f => f.location?.attendu).length;

  const lotsRattachables = lotsActifs.map(
    (l) => {
      const bien = bienParId.get(l.bien_id);
      return {
        id: l.id,
        libelle: bien ? `${l.nom} — ${bien.address_line1}, ${bien.city}` : l.nom,
      };
    }
  );

  // Un rôle est DÉDUIT de quatre lectures (détentions, mandats, baux, liens de
  // bail). Si l'une échoue, la fiche s'affiche sans rôle — un propriétaire
  // mandant devient une fiche anonyme, sans rien pour le signaler.
  // `erreurPersonnes` n'est pas de la partie : la colonne le dit elle-même, à
  // la place exacte de la liste.
  const lecturesManquees = [
    erreurDetentions && "les détentions (rôle propriétaire)",
    erreurMandats && "les mandats (rôle mandant)",
    (erreurBaux || erreurBailPersonnes) &&
      "les baux (rôles locataire et garant)",
    (erreurLots || erreurBiens) && "les lots rattachables",
    erreurNonLus && "les messages non lus",
  ].filter((q): q is string => Boolean(q));
  const rolesIllisibles = Boolean(erreurDetentions || erreurMandats || erreurBaux || erreurBailPersonnes || erreurLots || erreurBiens);

  // Ce que la fin de la création propose pour un bail : retour d'office au bail d'origine, ou suite proposée.
  const suiteBail = suiteCreationPersonne({
    retour: retourDemande,
    baux: erreurBaux ? null : (baux ?? []) as { id: string; etat: string; lot_id: string | null; locataire_principal: string | null }[],
    lots: erreurLots || erreurBiens ? null : lotsActifs,
    detentions: erreurDetentions ? null : detentions ?? [],
    aujourdhui,
  });

  return (
    <main className={`mx-auto w-full p-4 sm:p-7 ${parcours.pageCreation} ${estProprietaire ? "texte-lisible" : ""}`}>
      <EchecLecture quoi={lecturesManquees} />
      <VuePersonnes titre="Personnes"
        estProprietaire={estProprietaire}
        resume={erreurPersonnes || erreurBaux || erreurBailPersonnes ? undefined : `${nbLocataires} locataire${nbLocataires > 1 ? "s" : ""}${echeances ? `, ${nbAttendus} loyer${nbAttendus > 1 ? "s" : ""} attendu${nbAttendus > 1 ? "s" : ""}` : ""}`}
        nombre={erreurPersonnes ? "nombre indisponible" : `${fiches.length} fiche${fiches.length > 1 ? "s" : ""}`}
        filtre={perimetre && <FiltreDetenteur perimetre={perimetre} lien={id => avecDetenteur(`${base}/personnes`, id ? { id } : null)} />}
        liste={<ListePersonnes orgId={orgId} detenteur={choisi && { id: choisi.id, nom: choisi.nom }} personnes={fiches} listeIllisible={Boolean(erreurPersonnes)} rolesIllisibles={rolesIllisibles} estBailleurDirect={estProprietaire}
          moisCourt={MOIS_COURTS[Number(mois.slice(5, 7)) - 1]} choisie={choisie?.id ?? null}
          apercu={choisie && <Suspense key={choisie.id} fallback={<div className={listeFiche.carte} aria-hidden="true" style={{ minHeight: 420 }} />}>
            <ApercuPersonne supabase={supabase} orgId={orgId} base={base} personne={choisie} annee={Number(mois.slice(0, 4))}
              bail={bailChoisi ? { id: bailChoisi.id, debut: bailChoisi.date_debut, fin: termes.get(bailChoisi.id) ?? null, reconduit: seReconduit(bailChoisi), loyer: totalLoyersDuParc([{ lot_id: "", loyer_hc: bailChoisi.loyer_hc, charges: bailChoisi.charges }], new Set([""])) } : null} />
          </Suspense>} />}
        creation={<FormulairePersonne compteId={user.id} orgId={orgId} lots={lotsRattachables} estBailleurDirect={role === "proprietaire_direct"} suiteBail={suiteBail} />}
      />
    </main>
  );
}
