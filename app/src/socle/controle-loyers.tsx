import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { eur, formaterDate } from "@/lib/ged";
import { lireControlesSci } from "./controle-sci";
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

export async function ControleSci({ orgId, base }: { orgId: string; base: string }) {
  const releve = await lireControlesSci(orgId).catch(() => null);
  if (!releve || releve.totaux.some(t => !t.nom?.trim())) {
    return (
      <div role="alert">
        <p>Le contrôle des loyers par SCI est indisponible pour le moment.</p>
        <a className="inline-flex min-h-11 items-center underline underline-offset-4"
          href={`${base}/comptabilite?vue=controle`}>Réessayer</a>
      </div>
    );
  }
  const alertes = new Set(releve.aVerifier.map(a => a.motif));
  return (
    <section className="space-y-4" aria-labelledby="titre-sci">
      <h2 className="font-heading text-2xl" id="titre-sci">Loyers par SCI</h2>
      {!releve.totaux.length && !alertes.size && <p>Aucun loyer rattaché à une SCI pour le moment.</p>}
      {alertes.size > 0 && (
        <div role="alert" className="space-y-1">
          <p>Certains loyers sont écartés du calcul. Les totaux sont incomplets.</p>
          {alertes.has("détention") && <p>Vérifiez qui détenait chaque logement à la date du loyer et dans quelle proportion.</p>}
          {alertes.has("exercice") && <p>Vérifiez les dates des exercices. Chaque mouvement doit appartenir à un seul exercice.</p>}
        </div>
      )}
      {releve.totaux.length > 0 && (
        <p className="max-w-prose text-sm text-muted-foreground">
          Les loyers et les annulations sont classés à la date de leur prise en compte dans le journal.
          Sans exercice enregistré, les montants sont regroupés par année civile.
        </p>
      )}
      {releve.totaux.map(t => (
        <article key={t.sciId + "/" + t.debut}>
          <Card>
            <CardHeader>
              <h3 className="font-heading text-lg font-semibold [overflow-wrap:anywhere]">{t.nom}</h3>
              <p>{t.exerciceId ? `Exercice du ${formaterDate(t.debut)} au ${formaterDate(t.fin)}` : `Année civile ${t.debut.slice(0, 4)}`}</p>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3 sm:grid-cols-3">
                <Montant titre="Loyers reçus" valeur={t.recettesCentimes} />
                <Montant titre="Annulations" valeur={t.annulationsCentimes} />
                <Montant titre="Solde" valeur={t.soldeCentimes} />
              </dl>
            </CardContent>
          </Card>
        </article>
      ))}
    </section>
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
