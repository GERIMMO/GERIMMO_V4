import { CheckCircle2, CircleDashed, Network } from "lucide-react";
import { presenceReseau, type FichePresenceReseau } from "@/lib/reseau";
import { Carte } from "../ui";
import styles from "./entreprise.module.css";
import { MARQUE } from "@/lib/marque";

/**
 * « Suis-je proposé dans le réseau Gerimmo ? » (décision du dirigeant du 23/10/2026, migration 20261023180000).
 * Le réseau propose l'artisan aux propriétaires dont le bien est dans SA zone, pour SES métiers, dès que Gerimmo a validé
 * son inscription (SIRET vérifié) et que son profil est public. La validation ne rend pas le profil public : sans cette
 * carte, un artisan validé mais privé restait invisible sans que rien ne le lui dise (relecture du 23/10, M3).
 */
export function PresenceReseau({ fiche, exclu }: { fiche: FichePresenceReseau; exclu: boolean }) {
  // `exclu` : liste noire globale (artisan_exclusion_plateforme), même règle que la base (relecture produit du 23/10, M-2).
  const { propose, conditions } = presenceReseau(fiche, exclu);
  return (
    <Carte className={styles.bloc}>
      <div className={styles.titreBloc}><span className={styles.icone}><Network size={19} aria-hidden/></span><div><h2>Suis-je proposé dans le réseau ?</h2><p>{propose ? "Oui : les propriétaires de votre zone vous trouvent pour vos métiers." : "Pas encore : voici ce qui manque."}</p></div></div>
      <ul className="space-y-2" aria-label={`Conditions pour être proposé dans le réseau ${MARQUE.nom}`}>
        {conditions.map((c) => (
          <li key={c.cle} className="flex items-start gap-2 text-[length:var(--pas-corps)]">
            {c.remplie ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-[var(--success)]" aria-hidden/> : <CircleDashed size={18} className="mt-0.5 shrink-0 text-[var(--texte-secondaire)]" aria-hidden/>}
            <span><span className="sr-only">{c.remplie ? "Fait : " : "À faire : "}</span><b className="font-medium">{c.libelle}</b>{!c.remplie && <span className="block text-xs text-[var(--texte-secondaire)]">{c.aide}</span>}</span>
          </li>
        ))}
      </ul>
      <p className={styles.aide}>Le réseau vous propose pour vos métiers dans les codes postaux ou départements que vous couvrez.</p>
      <details className={styles.aide}>
        <summary>En savoir plus</summary>
        <p>Pour les travaux concernés, il faut une garantie décennale valide. Un client ou {MARQUE.nom} peut vous retirer de ses propositions.</p>
      </details>
    </Carte>
  );
}
