export type AlertePiece = {
  artisan_id: string;
  entreprise: string;
  nature: string;
  expiration: string;
  seuil: 60 | 30 | 7 | 0;
};

export const PAR_PAGE = 20;

// Le seuil décrit l’alerte enregistrée. La date reste lisible même si
// l’administrateur consulte la file plusieurs jours après la notification.
export function AlertesAttestations({ alertes, page, libelles }: {
  alertes: AlertePiece[] | null;
  page: number;
  libelles: Record<string,string>;
}) {
  const lien = (numero: number) => "?attestations="+numero+"#attestations";
  return <section id="attestations" aria-labelledby="titre-attestations"
    className="grid min-w-0 gap-3 rounded-xl border bg-white p-4">
    <h2 id="titre-attestations" className="text-lg font-semibold">Échéances des justificatifs</h2>
    {!alertes ? <p role="alert">Alertes indisponibles. Rechargez la page pour réessayer.</p> :
      !alertes.length ? <p>{page > 1 ? "Fin des alertes." : "Aucune échéance signalée."}</p> :
        <ul className="grid min-w-0 divide-y">
          {alertes.slice(0,PAR_PAGE).map(a => <li key={a.artisan_id+"/"+a.nature}
            className="grid min-w-0 gap-1 py-2 [overflow-wrap:anywhere]">
            <a className="flex min-h-11 items-center font-medium underline"
              href={"/admin/clients/artisans/"+a.artisan_id}>{a.entreprise}</a>
            <span>{libelles[a.nature] ?? "Justificatif"} · échéance du {a.expiration.split("-").reverse().join("/")}</span>
            <strong>{a.seuil === 0 ? "Échéance atteinte" : "Alerte à "+a.seuil+" jours"}</strong>
          </li>)}
        </ul>}
    {(page > 1 || (alertes && alertes.length > PAR_PAGE)) &&
      <nav className="flex flex-wrap gap-3" aria-label="Pagination des alertes">
        {page > 1 && <a className="min-h-11 py-2 underline" href={lien(page-1)}>Alertes précédentes</a>}
        {alertes && alertes.length > PAR_PAGE &&
          <a className="min-h-11 py-2 underline" href={lien(page+1)}>Alertes suivantes</a>}
      </nav>}
  </section>;
}
