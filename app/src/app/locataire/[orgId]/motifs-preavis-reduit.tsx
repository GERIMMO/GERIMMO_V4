import { MOTIFS_PREAVIS_REDUIT } from "@/lib/rappels-droit-locataire";

/**
 * Les cas où le préavis d'un logement loué vide est d'un mois (audit « droit visible » du 01/12/2026, défaut 4) : la
 * même liste dans la FAQ, dans « Mon logement » et dans la carte « Annoncer votre départ » (lib/rappels-droit-locataire).
 * Sans état ni effet : utilisable depuis une page serveur comme depuis la carte du congé.
 *
 * `noteZoneTendue` : ce que l'écran sait de la zone du logement (« c'est le cas du vôtre », « en cours de vérification
 * par votre bailleur »), ajouté entre parenthèses au premier cas. Rien n'est ajouté quand l'écran ne le sait pas.
 */
export function MotifsPreavisReduit({ noteZoneTendue = null, className = "" }: { noteZoneTendue?: string | null; className?: string }) {
  return (
    <ul className={`list-disc space-y-1 pl-5 ${className}`}>
      {MOTIFS_PREAVIS_REDUIT.map((motif, i) => (
        <li key={motif}>
          {motif}
          {i === 0 && noteZoneTendue ? ` (${noteZoneTendue})` : ""}
        </li>
      ))}
    </ul>
  );
}
