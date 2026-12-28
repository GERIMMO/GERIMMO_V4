import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { eur } from "@/lib/ged";
import { lireControlesLivre } from "./controle-livre";

type Exercice = Awaited<ReturnType<typeof lireControlesLivre>>["exercices"][number];

const conseils: Record<Exercice["anomalies"][number]["motif"], string> = {
  absente: "Il manque la répartition d’un paiement.",
  invalide: "Vérifiez les montants répartis entre loyer et charges.",
  "inverse différent": "Une annulation ne reprend pas la répartition du paiement initial.",
  "montant différent": "Le détail d’un paiement ne correspond pas au montant du journal.",
  "part à préciser": "Une partie du paiement reste à répartir entre loyer et charges.",
};

function Montant({ titre, valeur }: { titre: string; valeur: number | null }) {
  return (
    <div className="flex flex-wrap justify-between gap-2 sm:block">
      <dt className="text-muted-foreground">{titre}</dt>
      <dd className="font-semibold tabular-nums sm:mt-1 sm:text-lg">
        {valeur === null ? "À vérifier" : eur(valeur / 100)}
      </dd>
    </div>
  );
}

function BilanLot({ nom, bilan }: { nom: string; bilan: Exercice }) {
  // Deux erreurs de sens opposé peuvent donner un écart total nul.
  const alertes = [...new Set(bilan.anomalies.map(a => conseils[a.motif]))];
  return (
    <article>
      <Card>
        <CardHeader>
          <h4 className="font-heading text-lg font-semibold [overflow-wrap:anywhere]">{nom}</h4>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-3 sm:grid-cols-3">
            <Montant titre="Dans le journal" valeur={bilan.journalCentimes} />
            <Montant titre="Loyer et charges répartis" valeur={bilan.repartiCentimes} />
            <Montant titre="Écart" valeur={bilan.ecartCentimes} />
          </dl>
          {alertes.length > 0 && (
            <ul className="list-disc space-y-1 border-t pt-3 pl-5">
              {alertes.map(texte => <li key={texte}>{texte}</li>)}
            </ul>
          )}
        </CardContent>
      </Card>
    </article>
  );
}

export async function ControleLoyers({ orgId, base, lots }: {
  orgId: string; base: string; lots: { id: string; nom: string }[];
}) {
  const livre = await lireControlesLivre(orgId).catch(() => null);
  const noms = new Map(lots.map(lot => [lot.id, lot.nom]));
  // Ne jamais afficher une référence interne ni masquer un logement manquant.
  if (!livre || livre.exercices.some(e => !noms.get(e.lotId))) {
    return (
      <div role="alert">
        <p>Le contrôle des loyers est indisponible pour le moment.</p>
        <a className="inline-flex min-h-11 items-center underline underline-offset-4"
          href={`${base}/comptabilite?vue=controle`}>Réessayer</a>
      </div>
    );
  }
  const incomplet = livre.ecartsJournal.length > 0 || livre.sansPiece.length > 0;
  const annees = [...new Set(livre.exercices.map(e => e.annee))].sort((a, b) => b - a);
  return (
    <section className="space-y-5" aria-labelledby="titre-controle">
      <div className="space-y-2">
        <h2 id="titre-controle" className="font-heading text-2xl">Contrôle des loyers</h2>
        <p className="max-w-prose text-sm text-muted-foreground">
          Seuls les loyers reliés au journal depuis la mise en place du contrôle figurent ici.
          Chaque paiement ou annulation est classé selon la date de sa pièce.
        </p>
      </div>
      {incomplet && (
        <p role="alert" className="font-medium">
          Certaines écritures n’ont pas pu être reliées à leur justificatif. Vérifiez le journal avant d’utiliser ces totaux incomplets.
        </p>
      )}
      {!annees.length && !incomplet && <p>Aucun loyer à contrôler pour le moment.</p>}
      {annees.map(annee => (
        <section key={annee} aria-label={`Année ${annee}`} className="space-y-3">
          <h3 className="font-heading text-xl">{annee}</h3>
          {livre.exercices.filter(e => e.annee === annee).map(e => (
            <BilanLot key={e.lotId} nom={noms.get(e.lotId)!} bilan={e} />
          ))}
        </section>
      ))}
    </section>
  );
}
