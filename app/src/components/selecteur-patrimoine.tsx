import Link from "next/link";

/**
 * Le choix du patrimoine (SCI, nom propre), en pastilles dans le bandeau de page : l'actif en bleu nuit, les autres en
 * blanc (maquette validée le 30/12/2026). Des liens ordinaires, pour conserver la protection des formulaires modifiés.
 */
export function SelecteurPatrimoine({ orgId, nom, organisations, indisponible = false }: {
  orgId: string; nom: string; indisponible?: boolean; organisations: { id: string; nom: string }[];
}) {
  const choix = [...new Map([{ id: orgId, nom }, ...organisations].map(o => [o.id, o])).values()];
  // Le contexte n'occupe une ligne que lorsqu'il permet de changer de patrimoine.
  if (choix.length === 1 && !indisponible) return null;
  return <div className="patrimoine-contexte">
    {choix.length > 1
      ? <nav aria-label="Changer de patrimoine">{choix.map(o => <Link key={o.id} href={`/espace/${o.id}`} className="patrimoine-pastille" aria-current={o.id === orgId ? "true" : undefined}>{o.nom}</Link>)}</nav>
      : <strong className="patrimoine-pastille" aria-current="true">{nom}</strong>}
    {indisponible && <Link className="patrimoine-indisponible" href="/espaces">Autres patrimoines indisponibles · Réessayer</Link>}
  </div>;
}
