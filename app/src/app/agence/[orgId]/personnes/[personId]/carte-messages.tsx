"use client";

import { useId } from "react";
import { useFilMessages } from "@/lib/use-fil-messages";
import styles from "@/components/fil-messages.module.css";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { repondreMessagePersonne, type EtatMessage } from "@/app/actions/messages";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Label } from "@/components/ui/label";

export type MessagePersonne = {
  id: string;
  auteur: "locataire" | "gerant";
  texte: string;
  cree_le: string;
};

// Fil de messages avec le locataire, sur sa fiche (espace locataire v10).
// Ouvrir la fiche marque ses messages comme lus ; la réponse part dans son
// espace et s'affiche en badge non lu chez lui.
export function CarteMessages({
  orgId,
  personId,
  prenom,
  messages,
}: {
  orgId: string;
  personId: string;
  prenom: string | null;
  messages: MessagePersonne[];
}) {
  const [etat, action] = useActionState<EtatMessage, FormData>(
    repondreMessagePersonne.bind(null, orgId, personId),
    {}
  );
  const idTexte = useId();
  const { historique } = useFilMessages(messages.at(-1)?.id, etat.succes ? etat : null);
  const quand = (ts: string) =>
    new Date(ts).toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Paris",
    });

  return (
    <div className="space-y-3">
      {/* Un fait (24/09) : la description de la carte dit déjà où part le
          message — l'état vide le redisait, au masculin pour tout le monde. */}
      {messages.length === 0 ? (
        <p className="text-sm text-muted-foreground">Aucun échange pour l’instant.</p>
      ) : (
        <div {...historique} className={`space-y-2 ${styles.historique}`} role="region" aria-label="Historique des messages" tabIndex={0}>
          {messages.map((m) => (
            <div
              key={m.id}
              className={`max-w-[85%] rounded-xl px-3 py-2 text-sm leading-relaxed ${
                m.auteur === "gerant"
                  ? "ml-auto rounded-br-sm bg-[var(--encre)] text-[var(--sur-encre)]"
                  : "rounded-bl-sm bg-[var(--ardoise)]"
              }`}
            >
              <p
                className={`mb-0.5 text-xs ${
                  m.auteur === "gerant" ? "text-[var(--sur-encre)]/60" : "text-muted-foreground"
                }`}
              >
                {m.auteur === "gerant" ? "Vous" : (prenom ?? "Locataire")} · {quand(m.cree_le)}
              </p>
              {m.texte}
            </div>
          ))}
        </div>
      )}
      <form data-saisie-confirmee action={action} className={`flex flex-wrap items-end gap-2 ${styles.redaction}`}>
        {/* Ligne compacte (saisie + bouton) : le libellé est pour la seule
            synthèse vocale — le placeholder disparaît à la première frappe. */}
        <Label htmlFor={idTexte} className="sr-only">
          Votre message
        </Label>
        {/* En erreur, la saisie est reposée via etat.valeurs (audit 09/09) */}
        <textarea
          id={idTexte}
          name="texte"
          required
          defaultValue={etat.valeurs?.texte}
          rows={2}
          maxLength={4000}
          // « Écrire » tant qu'il n'y a rien à quoi répondre (24/09). Au
          // téléphone, la saisie prend toute la ligne, le bouton passe dessous.
          placeholder={`${messages.length > 0 ? "Répondre" : "Écrire"}${prenom ? ` à ${prenom}` : ""}…`}
          className="min-w-52 flex-1 basis-full rounded-md border border-input bg-transparent px-3 py-2 text-sm sm:basis-auto"
        />
        <BoutonEnvoi size="sm" variant="outline" enCoursTexte="Envoi…">
          Envoyer
        </BoutonEnvoi>
        {etat.succes && (
          <p className="w-full text-sm text-success-soft-foreground">{etat.succes}</p>
        )}
        {etat.erreur && <p className="w-full text-sm text-destructive">{etat.erreur}</p>}
      </form>
    </div>
  );
}
