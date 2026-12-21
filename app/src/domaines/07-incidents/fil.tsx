import type { Suivi } from "./suivi";

export function FilIncident({ suivi }: { suivi: Suivi }) {
  return <section aria-label="Suivi de l’incident" className="mx-auto max-w-lg space-y-4 p-4">
    <h1 className="text-xl font-semibold">Suivi de l’incident</h1>
    <p role="status" className="rounded-lg bg-muted p-3 font-medium">{suivi.situation}</p>
    <ol className="grid gap-3 border-l pl-5">
      {suivi.etapes.map((texte, i) => <li key={i} className="list-decimal pl-1">{texte}</li>)}
    </ol>
  </section>;
}
