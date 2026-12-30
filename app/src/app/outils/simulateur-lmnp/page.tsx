import { CoquilleOutil } from "@/components/outils/coquille-outil";
import { metadonneesPubliques } from "@/lib/metadonnees-publiques";
import {
  ANNEES_FISCALES_LMNP,
  DATE_LECTURE_REGLE_MICRO_BIC,
  MICRO_BIC_TOURISME_NON_CLASSE,
  parametreAnnee,
  parametresLmnpAnnee,
  SOURCE_REGLE_MICRO_BIC,
  type ParametresLmnpAnnee,
} from "@/lib/lmnp/parametres";
import { formaterNombre, formaterPourcent } from "@/lib/outils/nombres";
import { SimulateurLmnp } from "./simulateur";
import { MARQUE } from "@/lib/marque";

// Audit Codex du 02/12/2026 (SP-01) : la page ne fixe plus ni seuil ni taux. Elle les lit, année par année, dans le
// référentiel daté du module LMNP privé (lib/lmnp/parametres.ts) ; avant : le seuil des revenus 2025 et le taux social de
// la location nue, sans année.
const PARAMETRES = ANNEES_FISCALES_LMNP.map(parametresLmnpAnnee).filter((p): p is ParametresLmnpAnnee => p !== null);
const euros = (n: number) => `${formaterNombre(n)} €`;
const enListe = (morceaux: string[]) =>
  morceaux.length > 1 ? `${morceaux.slice(0, -1).join(", ")} et ${morceaux.at(-1)}` : (morceaux[0] ?? "");
/** « 83 600 € pour les revenus 2026 et 77 700 € pour les revenus 2025 » */
const SEUILS = enListe(PARAMETRES.map((p) => `${euros(p.seuilMicro.valeur)} pour les revenus ${p.annee}`));
/** Un taux commun à toutes les années proposées, ou le taux de chacune. */
const TAUX_SOCIAUX = [...new Set(PARAMETRES.map((p) => p.prelevementsSociaux.valeur))];
const PRELEVEMENTS =
  TAUX_SOCIAUX.length === 1
    ? `${formaterPourcent(TAUX_SOCIAUX[0])} pour les revenus ${enListe(PARAMETRES.map((p) => String(p.annee)).reverse())}`
    : enListe(PARAMETRES.map((p) => `${formaterPourcent(p.prelevementsSociaux.valeur)} pour les revenus ${p.annee}`));
const ABATTEMENT = PARAMETRES[0]?.abattement.valeur;
const TOURISME_NON_CLASSE = PARAMETRES.map((p) => parametreAnnee(MICRO_BIC_TOURISME_NON_CLASSE, p.annee)?.valeur).find(Boolean);

export const metadata = metadonneesPubliques({
  titre: `Simulateur LMNP : micro-BIC ou régime réel — Outil gratuit ${MARQUE.nom}`,
  description:
    "Location meublée de longue durée : comparez l’impôt au micro-BIC (abattement de 50 %) et au régime réel (charges et amortissements), avec l’amortissement reporté. Gratuit, sans compte.",
  chemin: "/outils/simulateur-lmnp",
});

export const revalidate = 3600;

export default function PageSimulateurLmnp() {
  return (
    <CoquilleOutil
      chemin="/outils/simulateur-lmnp"
      titre="Simulateur LMNP"
      promesse={
        <>
          Loueur en meublé non professionnel, location de longue durée : micro-BIC ou régime réel ? L’impôt de
          l’année, côte à côte, amortissements compris.
        </>
      }
      calcul={
        <>
          <p className="outil-formule">Impôt = base imposable × (tranche marginale + prélèvements sociaux de l’année)</p>
          <p>
            Prélèvements sociaux en location meublée : {PRELEVEMENTS}. Seuil, abattement et taux sont ceux de
            l’année de revenus choisie dans le simulateur.
          </p>
          <p>
            Micro-BIC : base = recettes − abattement forfaitaire
            {ABATTEMENT ? ` de ${formaterPourcent(ABATTEMENT.taux)} (${euros(ABATTEMENT.minimum)} au minimum)` : ""}. Seuil
            de recettes : {SEUILS}.
          </p>
          <div>
            <p className="text-sm">Le seuil du micro-BIC dépend de l’année choisie et des recettes des années précédentes.</p>
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
              <p>
              Le seuil correspond à l’année simulée. Le réel s’applique si les recettes HT des deux années précédentes le dépassent.
              Le micro-BIC peut rester applicable si une seule année dépasse ce seuil, sauf option pour le réel ou situation particulière.
              {" "}<a href={SOURCE_REGLE_MICRO_BIC.url}>Règle du seuil (BOFiP, lu le {DATE_LECTURE_REGLE_MICRO_BIC})</a>.
            </p>
            </details>
          </div>
          <div>
            <p className="text-sm">Au régime réel, les charges et les amortissements réduisent la base imposable.</p>
            <details className="text-sm">
              <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
              <p>
              Régime réel : base = recettes − charges déductibles − amortissements (bâti hors terrain, mobilier, travaux,
              chacun sur sa durée). L’amortissement déduit ne peut pas dépasser le résultat positif ; l’excédent se
              reporte.
            </p>
            </details>
          </div>
        </>
      }
      bonASavoir={
        <ul>
          <li>
            Location meublée de longue durée uniquement. Les meublés de tourisme non classés relèvent d’un autre
            seuil et d’un autre abattement
            {TOURISME_NON_CLASSE
              ? ` (${euros(TOURISME_NON_CLASSE.seuil)} et ${formaterPourcent(TOURISME_NON_CLASSE.taux)})`
              : ""}
            . Les meublés de tourisme classés et les chambres d’hôtes suivent, pour ces années, le seuil et
            l’abattement de la longue durée. Les meublés de tourisme restent hors du périmètre de ce simulateur.
          </li>
          <li>
            Hors périmètre également : le statut de loueur professionnel (LMP), la plus-value à la revente, et les
            autres revenus du foyer. Le résultat est une estimation, pas un conseil fiscal.
          </li>
          <li>
            Un résultat négatif avant amortissement est un déficit, imputable sur les bénéfices de même nature des 10
            années suivantes.
          </li>
        </ul>
      }
    >
      <SimulateurLmnp />
    </CoquilleOutil>
  );
}
