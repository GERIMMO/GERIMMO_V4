import { CoquilleOutil } from "@/components/outils/coquille-outil";
import { metadonneesPubliques } from "@/lib/metadonnees-publiques";
import { DATE_VERIFICATION_SITUATIONS_VISALE, DATE_VERIFICATION_VISALE, SOURCE_SERVICE_PUBLIC_VISALE, SOURCE_SITUATIONS_VISALE } from "@/lib/outils/gli-visale";
import { ComparateurGliVisale } from "./comparateur";

export const metadata = metadonneesPubliques({
  titre: "Comparateur GLI / Visale — Outil gratuit Gerimmo",
  description:
    "Votre locataire est-il éligible à la garantie Visale (plafonds 2026 par zone, conditions d'âge et de situation) ? Combien coûte une assurance loyers impayés, avant et après impôt ? Gratuit, sans compte.",
  chemin: "/outils/comparateur-gli-visale",
});

export const revalidate = 3600;

export default function PageComparateurGliVisale() {
  return (
    <CoquilleOutil
      chemin="/outils/comparateur-gli-visale"
      titre="Comparateur GLI / Visale"
      promesse={
        <>
          Visale, la garantie gratuite d&apos;Action Logement, ou une assurance loyers impayés payée par le bailleur ?
          Vérifiez l&apos;éligibilité de votre locataire et chiffrez le coût réel d&apos;une GLI, après impôt.
        </>
      }
      calcul={
        <>
          <p className="outil-formule">Coût brut = loyer charges comprises × 12 × taux de la prime</p>
          <p className="outil-formule">Coût net = brut × (1 − (tranche marginale + 17,2 % de prélèvements sociaux))</p>
          <p>
            La prime se déduit des revenus fonciers au régime réel : c&apos;est ce qui donne le coût net. Au
            micro-foncier, elle ne se déduit pas : le coût net est le coût brut.
          </p>
          <p>
            Visale : le loyer charges comprises est comparé au plafond de la zone (plafond réduit pour un étudiant sans
            revenus). Au-delà de 30 ans, l’outil indique si la situation déclarée correspond à une voie possible. Le visa
            est délivré par Action Logement après examen du logement et du dossier.
          </p>
        </>
      }
      bonASavoir={
        <>
          <p className="rounded-[var(--rayon-bouton)] border border-[var(--or-filet)] bg-[var(--carte)] px-3.5 py-2.5 text-[var(--encre)]">
            Plafonds Visale vérifiés le {DATE_VERIFICATION_VISALE} auprès d&apos;Action Logement. Les plafonds changent
            chaque année : ils sont à revérifier chaque mois de janvier, sur{" "}
            <a href="https://www.visale.fr" target="_blank" rel="noopener noreferrer" className="lien-texte">
              visale.fr
            </a>
            .
          </p>
          <p>Situations après 30 ans vérifiées le {DATE_VERIFICATION_SITUATIONS_VISALE} auprès de{" "}
            <a href={SOURCE_SITUATIONS_VISALE} className="lien-texte">Visale</a> et de{" "}
            <a href={SOURCE_SERVICE_PUBLIC_VISALE} className="lien-texte">Service Public</a>.
          </p>
          <ul>
            <li>
              Visale ne se cumule ni avec une assurance loyers impayés, ni avec une caution personne physique : il faut
              choisir.
            </li>
            <li>
              Les garanties, franchises et conditions de revenus d&apos;une GLI varient d&apos;un assureur à l&apos;autre :
              le taux saisi ici n&apos;est qu&apos;un point de départ, comparez les contrats.
            </li>
            <li>Ce comparateur est une aide à la décision : il ne remplace pas l&apos;étude du dossier par Visale ou par l&apos;assureur.</li>
          </ul>
        </>
      }
    >
      <ComparateurGliVisale />
    </CoquilleOutil>
  );
}
