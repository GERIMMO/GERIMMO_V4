import { Fragment } from "react";

// Audit visuel du 15/12 : au téléphone, une adresse e-mail longue se coupait au milieu d'un mot (« jean.dup » / « ont@… »).
// Elle se coupe d'abord après « @ », puis devant chaque point du domaine ; au-delà seulement, n'importe où (la classe
// `[overflow-wrap:anywhere]` du conteneur reste le dernier recours). Le texte lu, copié ou cherché ne change pas.
export function AdresseEmail({ adresse }: { adresse: string }) {
  const arobase = adresse.lastIndexOf("@");
  if (arobase < 0) return <>{adresse}</>;
  const domaine = adresse.slice(arobase + 1).split(/(?=\.)/);
  return (
    <>
      {adresse.slice(0, arobase + 1)}
      <wbr />
      {domaine.map((morceau, i) => (
        <Fragment key={i}>
          {i > 0 && <wbr />}
          {morceau}
        </Fragment>
      ))}
    </>
  );
}
