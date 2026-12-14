import Link from "next/link";
import { notFound } from "next/navigation";
import { TitreEcran } from "@/components/titre-ecran";
import { verifierAccesEspace } from "@/lib/espace";
import { aujourdhuiParis, moisEnFrancais } from "@/lib/ged";
import { lireToutesLesPages } from "@/lib/lecture-complete";
import { MARQUE } from "@/lib/marque";
import { baseEspace } from "@/lib/racine-espace";
import {
  MOIS_BANCAIRE, moisPrecedent, moisSuivant, type EcritureArapprocher, type EtatRapprochement,
} from "@/lib/rapprochement-bancaire";
import { ControleDuReleve } from "./controle-du-releve";

export const metadata = { title: `Rapprochement bancaire — ${MARQUE.nom}` };

type Ecriture = { id: string; date_piece: string; montant: number | string; sens: string; categorie: string; libelle: string | null };

export default async function PageRapprochement({ params, searchParams }: {
  params: Promise<{ orgId: string }>;
  searchParams: Promise<{ mois?: string }>;
}) {
  const { orgId } = await params;
  const { supabase, estProprietaire, role, traverseeLectureSeule } = await verifierAccesEspace(orgId);
  if (!estProprietaire || role !== "proprietaire_direct" || traverseeLectureSeule) notFound();
  const base = baseEspace(orgId, estProprietaire);
  const dernier = moisPrecedent(aujourdhuiParis());
  const saisi = (await searchParams).mois;
  const mois = saisi && typeof saisi === "string" ? `${saisi}-01` : dernier;
  const valide = MOIS_BANCAIRE.test(mois) && mois <= dernier;
  const annee = Number((valide ? mois : dernier).slice(0, 4));
  const [journal, etats] = valide ? await Promise.all([
    lireToutesLesPages<Ecriture>((debut, fin) => supabase.from("ecritures")
      .select("id,date_piece,montant,sens,categorie,libelle", { count: "exact" })
      .eq("organization_id", orgId).gte("date_piece", mois).lt("date_piece", moisSuivant(mois))
      .order("date_piece").order("id").range(debut, fin), e => e.id),
    supabase.rpc("etats_rapprochements_bancaires", { p_org: orgId, p_annee: annee }),
  ]) : [null, null];
  const dernierPointage = ((etats?.data ?? []) as EtatRapprochement[]).find(e => e.mois === mois);
  const ecritures: EcritureArapprocher[] = (journal?.lignes ?? []).map(e => ({
    id: e.id,
    jour: e.date_piece,
    centimes: Math.round(Number(e.montant) * 100) * (e.sens === "recette" ? 1 : -1),
    categorie: e.categorie,
    libelle: e.libelle,
  }));
  const auCentime = (journal?.lignes ?? []).every(e => (
    Number.isFinite(Number(e.montant)) && Number(e.montant) === Math.round(Number(e.montant) * 100) / 100
  ));
  return (
    <main className="mx-auto w-full max-w-4xl space-y-5 p-4 sm:p-7">
      <header>
        <Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/comptabilite`}>← Livre recettes-dépenses</Link>
        <div className="entete-page"><TitreEcran rubrique="finances">Rapprochement bancaire</TitreEcran></div>
        <p className="text-sm text-muted-foreground">Comparez les entrées et les sorties d’un compte en euros au livre de gestion. Effectuez le contrôle mois par mois, à partir de vos relevés.</p>
      </header>
      <form className="loc-carte flex flex-wrap items-end gap-3" method="get">
        <label className="grid gap-1 text-sm">Mois à rapprocher
          <input required type="month" name="mois" defaultValue={(valide ? mois : dernier).slice(0, 7)} max={dernier.slice(0, 7)}
            className="min-h-11 rounded-lg border border-input bg-background px-3" />
        </label>
        <button type="submit" className="btn-secondaire min-h-11">Afficher le mois</button>
      </form>
      {!valide ? <p className="err" role="alert">Choisissez un mois terminé.</p>
        : !journal?.lignes || etats?.error ? <p className="err" role="alert">Le journal du mois n’a pas pu être lu. Rechargez la page avant de continuer.</p>
        : !auCentime ? <p className="err" role="alert">Certaines écritures du mois comportent une fraction de centime. Régularisez ces écritures avant de rapprocher le relevé.</p>
        : <>
          <section className="loc-carte space-y-2">
            <h2 className="text-lg font-semibold">{moisEnFrancais(mois)}</h2>
            <p className="text-sm" role="status">{dernierPointage
              ? dernierPointage.a_revoir ? "À refaire : le journal a changé depuis le dernier contrôle." : `Contrôle enregistré · version ${dernierPointage.version}`
              : "Aucun contrôle enregistré pour ce mois."}</p>
            <p className="text-sm text-muted-foreground">Enregistrez les loyers reçus et les dépenses manquantes avant de terminer le contrôle. Le pointage ne crée aucune écriture.</p>
            <div className="flex flex-wrap gap-x-4">
              <Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/loyers/pointage`}>Enregistrer les loyers du relevé</Link>
              <Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/comptabilite?vue=journal`}>Compléter le journal</Link>
              <Link className="lien-discret inline-flex min-h-11 items-center" href={`${base}/comptabilite/emprunt?mois=${mois.slice(0, 7)}`}>Ventiler une échéance d’emprunt</Link>
            </div>
          </section>
          <ControleDuReleve key={`${mois}:${dernierPointage?.version ?? 0}`}
            orgId={orgId} mois={mois} ecritures={ecritures} version={dernierPointage?.version ?? 0} />
        </>}
    </main>
  );
}
