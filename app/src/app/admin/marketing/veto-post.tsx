"use client";

import { useState } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import Link from "next/link";
import { DiffusionFacebookMasquee } from "@/components/diffusion-facebook-masquee";
import type { EtatPageFacebook } from "@/lib/diffusion-facebook";
import { deciderPostProgramme, type EtatCampagne } from "./actions";

// LA FENÊTRE DE VETO (06/10/2026). Le post du lendemain, préparé la veille à
// 18 h, attend ici jusqu'à son heure : publier maintenant, modifier, reporter
// (motif) ou refuser (motif). Sans geste, il part à l'heure dite, sauf si la
// validation est obligatoire. Les quatre gestes passent par la fonction SQL
// `decider_publication_marketing`, journalisée.

export type PostProgramme = {
  id: string;
  titre: string;
  chapo: string | null;
  facebook_texte: string | null;
  facebook_image_url: string | null;
  programmee_pour: string;
  valide_le: string | null;
  veille_source_id: string | null;
  slug: string | null;
  /** `publications.origine` : « ia » termine le post par la mention (lib/facebook.ts). */
  origine?: "ia" | "manuel" | null;
  /** Le message que la mission enverra à Facebook (texteFacebook, calculé côté serveur) ; null sans adresse d'article. */
  texte_diffuse?: string | null;
};

const champ = "w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

function Geste({ post, action, libelle, classe, motifRequis, enCours, dejaValide }: { post: PostProgramme; action: "valider" | "publier_maintenant" | "reporter" | "refuser"; libelle: string; classe: string; motifRequis?: boolean; enCours: string; dejaValide?: boolean }) {
  const [etat, soumettre, attente] = useActionState(deciderPostProgramme, {} as EtatCampagne);
  const [ouvert, setOuvert] = useState(false);
  if (motifRequis && !ouvert) {
    return <button type="button" className={classe} onClick={() => setOuvert(true)}>{libelle}</button>;
  }
  return (
    <form data-saisie-confirmee action={soumettre} className={motifRequis ? "flex w-full flex-wrap items-end gap-2" : "inline"}>
      <input type="hidden" name="id" value={post.id} />
      <input type="hidden" name="action" value={action} />
      {motifRequis && (
        <label className="grid min-w-0 basis-full flex-1 gap-1">
          <span className="libelle-champ">Motif ({action === "reporter" ? "report" : "refus"})</span>
          <input name="motif" required minLength={3} maxLength={1000} className={champ} placeholder="Dites pourquoi : le motif reste dans le journal." />
        </label>
      )}
      <button type="submit" className={classe} disabled={attente || dejaValide}>{attente ? enCours : libelle}</button>
      {motifRequis && <button type="button" className="btn-secondaire" onClick={() => setOuvert(false)}>Annuler</button>}
      {etat.erreur && <p role="alert" className="err w-full">{etat.erreur}</p>}
      {etat.succes && <p className="ok w-full">{etat.succes}</p>}
    </form>
  );
}

// Décision du 25/11/2026 : tant que la Page Facebook n'est pas « Relié » (`pageFacebook`), « Publier maintenant » et
// « Valider pour l'heure prévue », qui font paraître le post sur le site PUIS sur Facebook, sont masqués ; un court
// texte dit pourquoi et où vérifier la Page. Relire, modifier, reporter et refuser restent possibles.
export function VetoPost({ post, validationObligatoire, quand, diffusionActive = true, pageFacebook }: { post: PostProgramme; validationObligatoire: boolean; quand: string; diffusionActive?: boolean; pageFacebook: EtatPageFacebook }) {
  // Lot D1 : l'aperçu est le message diffusé (lien de l'article et, pour un article d'origine « ia », la mention
  // compris). Sans adresse d'article, aucun lien ne peut être montré : le texte préparé seul, comme avant.
  const texte = post.texte_diffuse ?? (post.facebook_texte?.trim() || `${post.titre}\n\n${post.chapo ?? ""}`);
  const diffusionMasquee = pageFacebook !== "relie";
  return (
    <article className="@container loc-carte border-l-4 border-l-[var(--warning)]">
      <div className="grid gap-5 @[650px]:grid-cols-[minmax(0,18rem)_1fr]">
        <div className="min-w-0">
          {post.facebook_image_url ? (
            // eslint-disable-next-line @next/next/no-img-element -- aperçu d'un visuel public déjà hébergé, pas d'optimisation attendue
            <img src={post.facebook_image_url} alt={post.titre} className="aspect-[3/2] w-full rounded-xl object-cover" loading="lazy" />
          ) : (
            <div className="grid aspect-[3/2] w-full place-items-center rounded-xl bg-[var(--creme)] text-sm text-[var(--texte-secondaire)]">Visuel à créer</div>
          )}
        </div>
        <div className="min-w-0">
          <p className="libelle-champ">{post.veille_source_id ? "Publication de veille" : "Publication éditoriale"} · parution {quand}</p>
          <h3 className="mt-1 font-heading text-lg text-[var(--encre)]">{post.titre}</h3>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[var(--corps)]">{texte}</p>
          {diffusionMasquee ? (
            <DiffusionFacebookMasquee etat={pageFacebook} className="mt-3 text-xs leading-snug text-[var(--texte-secondaire)]" />
          ) : (
            <p className="mt-3 text-xs text-[var(--texte-secondaire)]">
              {!diffusionActive
                ? "Diffusion automatique en pause. La publication reste disponible pour votre relecture."
                : post.valide_le
                ? "Validé : diffusion prévue à l’heure indiquée, sous réserve des contrôles du service."
                : validationObligatoire
                  ? "Validation obligatoire : rien ne part sans « Valider » ou « Publier maintenant »."
                  : "Diffusion automatique prévue à l’heure indiquée, sous réserve des contrôles du service. Un report ou un refus l’empêche."}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {!diffusionMasquee && <Geste post={post} action="publier_maintenant" libelle="Publier maintenant" classe="btn-or" enCours="Publication…" />}
            {!diffusionMasquee && validationObligatoire && !post.valide_le && <Geste post={post} action="valider" libelle="Valider pour l’heure prévue" classe="btn-secondaire" enCours="Validation…" />}
            <Link href={`/admin/publications/${post.id}`} className="btn-secondaire">Modifier</Link>
            <Geste post={post} action="reporter" libelle="Reporter" classe="btn-secondaire" motifRequis enCours="Report…" />
            <Geste post={post} action="refuser" libelle="Refuser" classe="btn-secondaire text-[var(--destructive)]" motifRequis enCours="Refus…" />
          </div>
        </div>
      </div>
    </article>
  );
}
