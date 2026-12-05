import { Users } from "lucide-react";
import { formaterDate } from "@/lib/ged";
import { formaterQuotePart } from "@/lib/quote-part";
import { LectureImpossible } from "./panne-lecture";

/**
 * « Votre colocation » (audit des écrans du 05/12/2026, L-01, point 9 du plan). En bail unique de colocation, le
 * locataire lisait « Il reste 600,00 € à régler » sans savoir avec qui il partage le bail, ni la part de chacun, ni que
 * ce reste est celui de tout le logement. Le propriétaire le lit sur la fiche du bail (« Bail unique : un seul appel de
 * loyer, jamais fractionné ») ; le locataire le lit ici, depuis ma_colocation_locataire (migration 20261205170000).
 *
 * La solidarité se dit sous condition : Gerimmo n'enregistre pas la clause du bail (un bail repris d'ailleurs peut ne
 * pas la contenir). Le bail d'époux ou de partenaires de PACS n'est pas une colocation : la base ne le rend pas.
 */
export type MembreColocation = {
  bail_id: string;
  person_id: string;
  nom: string | null;
  moi: boolean;
  principal: boolean;
  quote_part: number | string | null;
  date_depart: string | null;
};

export type Colocation = { bailId: string; membres: MembreColocation[]; presents: number };

/** Les membres d'un bail ; null hors colocation (aucune ligne pour ce bail). */
export function colocationDuBail(lignes: MembreColocation[] | null | undefined, bailId: string | null | undefined, aujourdHui: string): Colocation | null {
  if (!bailId) return null;
  const membres = (lignes ?? []).filter(m => m.bail_id === bailId);
  if (membres.length < 2) return null;
  return { bailId, membres, presents: membres.filter(m => !m.date_depart || m.date_depart >= aujourdHui).length };
}

/**
 * Le bail de colocation parmi les baux en cours du locataire, quel que soit leur ordre : il peut en avoir un autre à
 * son seul nom (contre-vérification de Codex du 05/12).
 */
export function colocationDesBaux(lignes: MembreColocation[] | null | undefined, bailIds: (string | null | undefined)[], aujourdHui: string): Colocation | null {
  for (const id of bailIds) {
    const colocation = colocationDuBail(lignes, id, aujourdHui);
    if (colocation) return colocation;
  }
  return null;
}

/**
 * Un montant n'est « commun à la colocation » que si toutes les échéances qui le composent sont celles du bail de
 * colocation. Une dette d'un bail personnel n'est pas celle des colocataires (contre-vérification de Codex du 05/12 :
 * 730 € d'un bail personnel étaient dits communs, alors que le bail de colocation était soldé).
 */
export function montantCommun(colocation: Colocation | null, echeances: { bail_id?: string | null }[]): boolean {
  return colocation !== null && echeances.length > 0 && echeances.every(e => e.bail_id === colocation.bailId);
}

/** Sous un montant à régler : il est celui de tout le logement. */
export const MONTANT_COMMUN_COLOCATION = "Montant commun à toute la colocation";

export function VotreColocation({ colocation, erreur, aujourdHui, qui }: {
  colocation: Colocation | null;
  /** La lecture a échoué sur un bail de colocation : on le dit, on ne cache pas le bloc. */
  erreur: boolean;
  aujourdHui: string;
  qui: string;
}) {
  if (!colocation && !erreur) return null;
  const titre = <h2 id="votre-colocation" className="titre-rubrique text-base font-semibold"><Users size={20} aria-hidden="true" />Votre colocation</h2>;
  if (!colocation) return <section className="loc-carte" aria-labelledby="votre-colocation">{titre}<LectureImpossible quoi="la liste de vos colocataires" /></section>;
  const { membres, presents } = colocation;
  const avecParts = membres.some(m => m.quote_part !== null && m.quote_part !== "");
  return (
    <section className="loc-carte" aria-labelledby="votre-colocation">
      {titre}
      <p className="mt-1 text-sm">Vous êtes {presents} colocataire{presents > 1 ? "s" : ""} sur un seul bail.</p>
      <ul className="mt-3 divide-y divide-border">
        {membres.map(m => {
          const parti = m.date_depart && m.date_depart < aujourdHui;
          return (
            <li key={m.person_id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 py-2.5">
              <span className="min-w-0">
                <b className="font-medium">{m.nom ?? "Colocataire"}</b>
                {m.moi && <span className="text-muted-foreground"> (vous)</span>}
                <span className="block text-xs text-muted-foreground">
                  {m.principal ? "Locataire principal (référent)" : "Colocataire"}
                  {m.date_depart && (parti ? ` · parti le ${formaterDate(m.date_depart)}` : ` · départ prévu le ${formaterDate(m.date_depart)}`)}
                </span>
              </span>
              {m.quote_part !== null && m.quote_part !== "" && <span className="shrink-0 text-sm">Part : {formaterQuotePart(m.quote_part)}</span>}
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm text-muted-foreground">
        Le loyer est appelé une seule fois pour tout le logement : le montant à régler est commun à la colocation.
        {avecParts ? ` Les parts, indiquées par votre ${qui}, servent à la répartition entre vous.` : ""}
        {" "}Si votre bail contient une clause de solidarité, chacun de vous peut être appelé à régler la totalité.
      </p>
    </section>
  );
}
