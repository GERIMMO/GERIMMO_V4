"use client";

import { useRef } from "react";
import { useFilMessages } from "@/lib/use-fil-messages";
import styles from "@/components/fil-messages.module.css";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { AIDE_BOUTON_EN_ATTENTE, useHydrate } from "@/lib/use-hydrate";
import { envoyerMessageLocataire, type EtatMessage } from "@/app/actions/messages";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Label } from "@/components/ui/label";
import { LectureImpossible } from "../panne-lecture";
import type { InterlocuteurLocataire } from "@/lib/interlocuteur-locataire";

export type MessageFil = {
  id: string;
  auteur: "locataire" | "gerant";
  texte: string;
  cree_le: string;
};

// Plus d'« attestation d'assurance » ici (audit du 27/09) : la suggestion
// poussait à l'envoyer par message, alors qu'elle se DÉPOSE dans « Mes
// documents » — là où elle lève l'alerte et se contrôle.
export const SUGGESTIONS = [
  "Pouvez-vous me détailler ma provision de charges ?",
  "Pouvez-vous me rappeler ? Voici mes disponibilités :",
  "J’aurai quelques jours de retard sur le loyer de ce mois — je vous tiens au courant.",
];

// Fil de messages avec le gestionnaire (maquette v10) : bulles, suggestions
// qui pré-remplissent, envoi qui recharge le fil.
export function FilMessages({
  orgId,
  messages,
  nomContact,
  lectureSeule = false,
  lectureEnEchec = false,
  interlocuteur,
}: {
  orgId: string;
  messages: MessageFil[];
  nomContact: string | null;
  /** Lot 47 : « gestionnaire » dans un espace d'agence, « bailleur » chez un propriétaire. */
  interlocuteur: InterlocuteurLocataire;
  // Bail terminé : l'historique reste lisible, l'envoi est fermé
  lectureSeule?: boolean;
  // La lecture du fil a échoué : un fil vide dirait qu'on ne s'est jamais écrit
  lectureEnEchec?: boolean;
}) {
  const [etat, action] = useActionState<EtatMessage, FormData>(
    envoyerMessageLocataire.bind(null, orgId),
    {}
  );
  const champ = useRef<HTMLTextAreaElement>(null);
  const { cadre, historique } = useFilMessages(messages.at(-1)?.id, etat.succes ? etat : null, orgId);
  const pret = useHydrate();

  const quand = (ts: string) =>
    new Date(ts).toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Europe/Paris",
    });

  return (
    <div ref={cadre} data-fil-messages-mobile className={`loc-carte ${styles.cadreMobile}`}>
      <h2 className="titre-carte text-base font-medium">{lectureSeule ? "Vos messages avec" : "Écrire à"} votre {interlocuteur}{nomContact ? ` (${nomContact})` : ""}</h2>
      {lectureEnEchec ? (
        <div className="mt-2">
          <LectureImpossible quoi="votre fil de messages" />
        </div>
      ) : messages.length === 0 ? (
        <p className="mt-2 text-sm text-muted-foreground">
          {lectureSeule ? "Aucun message dans ce fil." : "Les échanges avec votre contact s’afficheront ici."}
        </p>
      ) : (
        <div {...historique} className={`mt-3 space-y-2.5 ${styles.historique}`} role="region" aria-label="Historique des messages" tabIndex={0}>
          {messages.map((m) => (
            <div
              key={m.id}
              className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed ${
                m.auteur === "locataire"
                  ? "ml-auto rounded-br-sm bg-[var(--encre)] text-[var(--sur-encre)]"
                  : "rounded-bl-sm bg-[var(--ardoise)]"
              }`}
            >
              <p
                className={`mb-0.5 text-xs ${
                  m.auteur === "locataire"
                    ? "text-[var(--sur-encre)]/60"
                    : "text-muted-foreground"
                }`}
              >
                {m.auteur === "locataire" ? "Vous" : nomContact ?? `Votre ${interlocuteur}`} · {quand(m.cree_le)}
              </p>
              {m.texte}
            </div>
          ))}
        </div>
      )}

      {lectureSeule ? (
        <p className="mt-4 text-xs text-muted-foreground">
          Le fil reste consultable. Pour joindre votre {interlocuteur}, utilisez les coordonnées affichées sur cette page.
        </p>
      ) : (
      <>
      <form data-saisie-confirmee action={action} className={`mt-3 ${styles.redaction}`}>
        <Label htmlFor="msg-texte">Votre message</Label>
        {/* Non contrôlé, re-monté à chaque nouveau message : le champ se vide
            quand l'envoi aboutit, sans état React. En erreur, la saisie est
            reposée via etat.valeurs (audit vie du bail 09/09). */}
        <textarea
          id="msg-texte"
          name="texte"
          required
          ref={champ}
          key={messages.length}
          defaultValue={etat.valeurs?.texte}
          rows={3}
          maxLength={4000}
          className="mt-1 w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm"
          placeholder="Votre question ou votre message…"
        />
        {etat.erreur && (
          <p className="err mt-2 !mb-0" role="alert">
            {etat.erreur}
          </p>
        )}
        <div className="mt-2 flex items-center gap-3">
          <BoutonEnvoi enCoursTexte="Envoi…" size="sm">
            Envoyer le message
          </BoutonEnvoi>
          {etat.succes && (
            <span className="text-sm text-success-soft-foreground">{etat.succes}</span>
          )}
        </div>
        <details className={`mt-2 ${styles.aide}`}>
          <summary id="idees-message" className="min-h-11 cursor-pointer py-3 text-sm text-muted-foreground">Idées de message</summary>
          <div className="mb-2 flex flex-wrap gap-2" role="group" aria-labelledby="idees-message">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                type="button"
                disabled={!pret}
                title={pret ? undefined : AIDE_BOUTON_EN_ATTENTE}
                // La phrase entière, qui est celle insérée (24/09) : coupée à 42
                // caractères, elle ne se lisait qu'au survol du title, donc
                // jamais au doigt. La pastille passe à la ligne au besoin.
                // Au doigt, 44 px de haut (20/11) : la pastille en faisait une trentaine.
                className="filtre text-left pointer-coarse:min-h-11 hover:!bg-[var(--ardoise)]"
                onClick={() => {
                  if (champ.current) {
                    champ.current.value = s;
                    champ.current.focus();
                  }
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </details>
        {/* Fil vide : la phrase d'accueil, en haut de carte, fait déjà
            cette promesse — ne pas la répéter sous le bouton (24/09). */}
        {messages.length > 0 && (
          <p className="mt-2.5 text-xs text-muted-foreground">
            Tout le fil est conservé ici pendant la location, puis deux ans après
            sa fin (page Confidentialité).
          </p>
        )}
      </form>
      </>
      )}
    </div>
  );
}
