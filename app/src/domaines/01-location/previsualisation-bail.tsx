import type { ApercuBail } from "./modele-bail";

// Les marges du modèle imprimé laissent trop peu de place aux cinq
// colonnes de l'inventaire sur téléphone. Adapter seulement la consultation.
const styleApercu = `<style>
  @media screen {
    body { overflow-wrap: anywhere; }
    td.d { white-space: normal; }
  }
  @media screen and (max-width: 640px) {
    body { padding: 1rem 0.75rem; }
    th { letter-spacing: normal; }
    th, td { padding-right: 0.25rem; }
    th.d + th, td.d + td { padding-left: 0.25rem; }
    .signatures { flex-wrap: wrap; }
  }
</style>`;

export function CadreProjet({ titre, html }: { titre: string; html: string }) {
  return <iframe title={titre} sandbox="" referrerPolicy="no-referrer"
    className="h-[70dvh] w-full border-t bg-white" srcDoc={html.replace("</head>", styleApercu + "</head>")} />;
}

export function PrevisualisationBail({ apercu }: { apercu: ApercuBail | null }) {
  if (!apercu) return <p role="status">Sélectionnez un brouillon à prévisualiser.</p>;
  if ("erreur" in apercu) return <p role="alert">{apercu.erreur}</p>;
  const { titre, html, aCompleter } = apercu;
  return (
    <section aria-label="Prévisualisation du contrat" className="mx-auto max-w-4xl space-y-4 wrap-anywhere">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">{titre}</h2>
        <span className="rounded-full bg-muted px-3 py-1 text-sm">Brouillon · sans signature</span>
      </header>
      {aCompleter.length ? (
        <div role="alert" className="space-y-2 rounded-xl border border-destructive/40 p-4">
          <h3 className="font-semibold">À compléter avant la signature</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {aCompleter.map(nom => <li key={nom}>{nom}</li>)}
          </ul>
        </div>
      ) : (
        <p role="status" className="text-sm text-muted-foreground">
          Relisez le projet. Les justificatifs et les pouvoirs seront vérifiés avant tout envoi.
        </p>
      )}
      <details className="overflow-hidden rounded-xl border bg-card">
        <summary className="cursor-pointer px-4 py-3 font-medium focus-visible:outline-offset-[-3px]">
          Prévisualiser le contrat
        </summary>
        {/* Document autonome. Aucun script, envoi ni accès à la fenêtre parente. */}
        <CadreProjet titre={"Projet de contrat · " + titre} html={html} />
      </details>
    </section>
  );
}
