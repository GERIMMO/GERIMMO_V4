import { CoquilleOutil } from "@/components/outils/coquille-outil";
import { metadonneesPubliques } from "@/lib/metadonnees-publiques";
import { CalculateurRentabilite } from "./calculateur-rentabilite";
import { MARQUE } from "@/lib/marque";

export const metadata = metadonneesPubliques({
  titre: `Calcul de rentabilité locative — Outil gratuit ${MARQUE.nom}`,
  description:
    "Rentabilité brute et nette de charges d’un investissement locatif (taxe foncière, assurance, gestion, vacance), et cash-flow mensuel avec votre crédit. Gratuit, sans compte.",
  chemin: "/outils/rentabilite-locative",
});

export const revalidate = 3600;

export default function PageRentabiliteLocative() {
  return (
    <CoquilleOutil
      chemin="/outils/rentabilite-locative"
      titre="Rentabilité locative"
      promesse="Ce que rapporte vraiment un investissement locatif : rentabilité brute, rentabilité nette de charges et, si vous empruntez, la trésorerie de chaque mois (le « cash-flow »)."
      calcul={
        <>
          <p className="outil-formule">Rentabilité brute = loyer annuel hors charges ÷ prix total</p>
          <p className="outil-formule">Rentabilité nette = (loyer annuel − charges − vacance) ÷ prix total</p>
          <p>
            Le prix total comprend le prix d’achat, les frais d’acquisition et les travaux.
          </p>
          <p>
            La rentabilité nette tient compte des charges non récupérables, de la taxe foncière, de l’assurance, de la gestion et des périodes sans locataire.
          </p>
          <p>
            Trésorerie mensuelle = revenu net annuel ÷ 12 − mensualité. La mensualité se calcule par la formule
            d’annuité (hors assurance emprunteur), ou se saisit directement.
          </p>
        </>
      }
      bonASavoir={
        <ul>
          <li>Les montants sont annuels, sauf le loyer et la mensualité.</li>
          <li>
            La trésorerie est calculée avant impôt ; ajoutez l’assurance emprunteur à la mensualité si vous la payez à
            part.
          </li>
          <li>La fiscalité dépend du régime (location nue ou meublée, micro ou réel) : elle n’est pas comptée ici.</li>
        </ul>
      }
    >
      <CalculateurRentabilite />
    </CoquilleOutil>
  );
}
