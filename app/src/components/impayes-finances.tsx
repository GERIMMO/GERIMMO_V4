import Link from "next/link";
import { ArrowRight, CircleAlert } from "lucide-react";
import { eur, formaterDate } from "@/lib/ged";
import { dateDeReference, echeanceDeTache } from "@/lib/echeances";
import { impayesDeLaSelection, type Impaye } from "@/lib/impayes-proprietaire";

/**
 * En tête de Finances, ce que les locataires doivent à ce jour (P-13, audit des écrans du 05/12/2026) : qui, quel
 * logement, combien, depuis quand — baux terminés compris. Le bloc suit le patrimoine et le bien choisis ; il ne dépend
 * pas du mois affiché, un retard ne se range pas dans un mois. Pour un patrimoine, chaque échéance revient au détenteur
 * du lot à sa date, comme dans le tableau des loyers (contre-vérification de Codex du 05/12).
 */
export function ImpayesFinances({ lecture, base, aujourdHui, lots, entite = null }: {
  /** lireImpayesProprietaire, lu avec les autres lectures de la page. */
  lecture: { impayes: Impaye[]; erreur: boolean }; base: string; aujourdHui: string;
  /** Les lots du bien choisi ; null : tous les biens. */
  lots: Set<string> | null;
  /** Le patrimoine choisi, avec ses lots de l'année ; null : tout le patrimoine. */
  entite?: { id: string; nom: string; lots: string[] } | null;
}) {
  const { erreur } = lecture;
  const { impayes, aRattacher } = impayesDeLaSelection(lecture.impayes, { lots, entite });
  const total = impayes.reduce((n, i) => n + Math.round(i.reste * 100), 0) / 100;
  const reference = dateDeReference(aujourdHui);
  return <section id="impayes" aria-labelledby="titre-impayes" className="carte-rubrique space-y-2 p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 id="titre-impayes" className="titre-rubrique text-lg font-semibold"><CircleAlert size={22} aria-hidden="true" />Impayés à ce jour</h2>
      {!erreur && impayes.length > 0 && <span className="montant text-base font-semibold">{eur(total)} en retard</span>}
    </div>
    {erreur ? <p role="alert" className="err">Impossible de vérifier les impayés. Rechargez la page.</p>
      : impayes.length === 0 ? <p className="text-sm text-muted-foreground">Aucun loyer en retard{lots || entite ? " pour cette sélection" : ""}. Les échéances du jour ne sont pas encore en retard.</p>
      : <ul className="divide-y divide-border">{impayes.map(i => {
        const retard = echeanceDeTache(i.depuis, reference);
        return <li key={i.bail_id}>
          <Link href={`${base}/baux/${i.bail_id}#loyers`} className="flex min-h-11 items-start justify-between gap-3 py-3 no-underline">
            <span className="min-w-0 space-y-0.5">
              <b className="block">{i.locataire ?? "Locataire non renseigné"}</b>
              <span className="block text-sm text-muted-foreground">{i.lot_nom}{i.bailTermine ? " · bail terminé" : ""}</span>
              <span className="block text-sm">
                <span className="font-semibold text-[var(--destructive-soft-foreground)]">{retard?.enRetard ? retard.texte : "En retard"}</span>
                {` · depuis le ${formaterDate(i.depuis)}`}
                {i.termes > 1 ? ` · ${i.termes} échéances` : ""}
              </span>
              {i.decompte && <span className="block text-sm text-muted-foreground">Repris au décompte de départ du {formaterDate(i.decompte)}</span>}
            </span>
            <span className="flex shrink-0 items-center gap-1 font-semibold"><span className="montant">{eur(i.reste)}</span><ArrowRight size={16} aria-hidden="true" /></span>
          </Link>
        </li>;
      })}</ul>}
    {!erreur && entite && aRattacher.length > 0 && <div className="rounded-lg border p-3" role="status">
      <p className="font-medium">Impayés à rattacher</p>
      <p className="text-sm">Vérifiez la détention de ces lots à la date des échéances, c’est-à-dire qui en était propriétaire à cette date. Ces sommes sont exclues du total de {entite.nom}.</p>
      <ul>{aRattacher.map(i => <li key={i.bail_id} className="text-sm">{i.locataire ?? "Locataire non renseigné"} · {i.lot_nom} · <span className="montant">{eur(i.reste)}</span></li>)}</ul>
    </div>}
  </section>;
}
