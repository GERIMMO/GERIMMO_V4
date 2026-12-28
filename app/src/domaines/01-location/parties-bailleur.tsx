import type { VueBailleur } from "./bailleur";

export function PartiesBailleur({ vue }: { vue: VueBailleur | null }) {
  if (!vue) return <p role="alert">Dossier indisponible. Rechargez la page.</p>;
  const indivision = vue.qualite === "Indivision (personnes physiques)";
  return (
    <section aria-label="Bailleur" className="mx-auto max-w-3xl space-y-5 rounded-2xl border bg-card p-5 wrap-anywhere sm:p-6">
      <header className="space-y-1">
        <h2 className="text-xl font-semibold">{indivision ? "Bailleurs en indivision" : "Bailleur"}</h2>
        <p className="text-sm text-muted-foreground">{vue.qualite}</p>
      </header>
      {!vue.titulaires.length && <p>Aucun bailleur renseigné.</p>}
      <ul className="divide-y border-y">
        {vue.titulaires.map(({ nom, adresse }, index) => (
          <li key={index} className="space-y-1 py-4">
            <h3 className="font-semibold">{nom || "Nom à compléter"}</h3>
            <p className="text-sm">{vue.societe ? "Siège social" : "Domicile"} · {adresse || "Adresse à compléter"}</p>
          </li>
        ))}
      </ul>
      {vue.representant && (
        <div className="space-y-1">
          <h3 className="font-semibold">Représentant proposé</h3>
          <p>{vue.representant.nom || "Nom à compléter"}</p>
          <p className="text-sm">{vue.representant.adresse || "Adresse à compléter"}</p>
        </div>
      )}
      {vue.blocage ? (
        <p role="alert" className="rounded-xl border border-destructive/40 p-4 text-sm">
          <strong>Signature bloquée. </strong>{vue.blocage}
        </p>
      ) : (
        <p role="status" className="rounded-xl bg-muted p-4 text-sm font-medium">
          {vue.representant ? "Pouvoir de signature vérifié pour ce bail." : "Identité du bailleur vérifiée pour ce bail."}
        </p>
      )}
    </section>
  );
}
