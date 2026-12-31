import Link from "next/link";
import { eur } from "@/lib/ged";
import { LIBELLE_REPRIS_AU_DECOMPTE } from "@/lib/libelle-decompte-depart";
import type { MontantsLoyer, MontantsLoyerMensuels } from "@/lib/loyers-parc-mois";

export function MontantsDuLoyer({ montants, enDecompte = false, compact = false, hrefDecompte }: {
  montants: MontantsLoyer | MontantsLoyerMensuels;
  enDecompte?: boolean;
  compact?: boolean;
  hrefDecompte?: string;
}) {
  const mensuels = "aEncaisser" in montants ? montants : null;
  const repris = mensuels?.reprisAuDecompte ?? 0;
  return <dl aria-label="Montants des échéances" className={`grid w-full min-w-0 gap-x-4 gap-y-2 text-sm ${compact ? "grid-cols-2" : montants.compense !== 0 || repris > 0 ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"}`}>
    <div><dt className="text-xs text-muted-foreground">Attendu</dt><dd className="montant font-semibold">{eur(montants.attendu)}</dd></div>
    <div><dt className="text-xs text-muted-foreground">Reçu</dt><dd className="montant font-semibold">{eur(montants.recu)}</dd></div>
    {montants.compense !== 0 && <div><dt className="text-xs text-muted-foreground">Compensé</dt><dd className="montant font-semibold">{eur(montants.compense)}</dd></div>}
    <div><dt className="text-xs text-muted-foreground">{mensuels ? "À encaisser" : enDecompte ? "Écart avant décompte" : "Reste dû"}</dt><dd className="montant font-semibold">{eur(mensuels?.aEncaisser ?? montants.resteDu)}</dd></div>
    {repris > 0 && <div className="relative min-h-11" data-repris-au-decompte>
      <dt className="text-xs text-muted-foreground">{hrefDecompte
        ? <Link href={hrefDecompte} className="underline underline-offset-2 after:absolute after:inset-0">{LIBELLE_REPRIS_AU_DECOMPTE}</Link>
        : LIBELLE_REPRIS_AU_DECOMPTE}</dt>
      <dd className="montant font-semibold">{eur(repris)}</dd>
    </div>}
  </dl>;
}
