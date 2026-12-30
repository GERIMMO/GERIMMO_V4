import Link from "next/link";
import type { ChantierExterne } from "@/lib/artisan-prive";
import { libelleEtatPrive } from "./clients/elements";
import { creneauTexte } from "./libelles";
import { Etiquette } from "./ui";

/**
 * Un chantier d'un client externe, rangé dans l'agenda au même endroit qu'une mission (audit Codex du 02/12/2026,
 * LA-03) : même cadre, même ordre de lecture (pour qui, quand, quoi, où), la carte entière est le lien. Pour qui :
 * « Client externe » et son nom, là où une mission porte la marque de l'agence.
 */
export function CarteChantierExterne({ chantier, client, debut = null, fin = null, aFaire }: {
  chantier: ChantierExterne;
  client: string | null;
  debut?: string | null;
  fin?: string | null;
  /** Ce que le chantier attend de l'artisan, en toutes lettres. */
  aFaire?: string;
}) {
  return (
    <Link
      href={`/artisan/chantiers/${chantier.id}`}
      data-chantier-externe={chantier.id}
      className="artisan-mission block rounded-[var(--rayon-carte)] border border-[var(--filet)] bg-[var(--carte)] p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="min-w-0 break-words text-[length:var(--pas-corps)] font-medium text-[var(--encre)]">
          Client externe{client ? ` · ${client}` : ""}
        </span>
        <Etiquette ton={chantier.statut === "accepte" ? "alerte" : chantier.statut === "en_cours" ? "attente" : "encre"}>
          {libelleEtatPrive(chantier.statut)}
        </Etiquette>
      </div>
      <p className={`mt-3 text-[length:var(--pas-sous-titre)] font-medium ${debut ? "text-[var(--encre)]" : "text-[var(--texte-secondaire)]"}`}>
        {creneauTexte(debut, fin)}
      </p>
      <p className="mt-1 text-base font-medium break-words text-[var(--corps)]">{chantier.titre}</p>
      {chantier.adresse && <p className="mt-1 text-[length:var(--pas-corps)] break-words text-[var(--texte-secondaire)]">{chantier.adresse}</p>}
      {aFaire && (
        <p className="mt-2.5 flex items-center gap-1.5 text-[length:var(--pas-corps)] font-medium text-[var(--or-texte)]">
          <svg viewBox="0 0 24 24" aria-hidden className="size-4 shrink-0 fill-none stroke-current stroke-2">
            <path d="M5 12h13M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          {aFaire}
        </p>
      )}
    </Link>
  );
}
