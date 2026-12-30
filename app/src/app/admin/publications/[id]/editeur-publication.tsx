"use client";

import { useEffect, useState } from "react";
import { useActionStateProtegee as useActionState } from "@/lib/use-action-state-protegee";
import { useFormStatus } from "react-dom";
import { ExternalLink } from "lucide-react";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { DiffusionFacebookMasquee } from "@/components/diffusion-facebook-masquee";
import type { EtatPageFacebook } from "@/lib/diffusion-facebook";
import { Spinner } from "@/components/ui/spinner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  enregistrerPublication,
  publierPublication,
  refuserPublication,
  retirerPublication,
  publierPublicationFacebook,
  resoudreDiffusionFacebook,
  type EtatPublication,
} from "@/app/actions/publications";
import { MARQUE } from "@/lib/marque";
import { adresseDuSite, ORIGINE_DEFINITIVE_SITE } from "@/lib/site";

type Props = {
  id: string;
  titre: string;
  slug: string | null;
  chapo: string | null;
  corps: string | null;
  seoDescription: string | null;
  statut: string;
  sources: string[];
  facebookTexte: string | null;
  facebookImageUrl: string | null;
  tentativeFacebook: string | null;
  facebookPostId: string | null;
  facebookPublieLe: string | null;
  facebookErreur: string | null;
  /**
   * La Page Facebook de Gerimmo, lue comme sur « Marketing et contenus » (santeFacebook) : reliée et lisible,
   * reliée mais illisible (« À vérifier »), ou pas reliée (« À relier »). Défaut E198 (et E101), puis décision du
   * 25/11/2026 : hors « Relié », la diffusion est masquée (texte de la publication et « Publier sur Facebook »), un
   * court texte dit pourquoi et renvoie à « Vos canaux de diffusion ».
   */
  facebook: EtatPageFacebook;
};

const A_COMPLETER = /\[\[à compléter\s*:?\s*([^\]]*)\]\]/g;

function listerTrous(corps: string): string[] {
  return [...corps.matchAll(A_COMPLETER)].map((m) => m[1].trim());
}

const ID_FORMULAIRE = "formulaire-article";
// Un bouton désactivé doit en avoir l'air : les classes communes ne le
// disent pas encore (proposition de règle partagée, 24/09).
const DESACTIVE = "disabled:pointer-events-none disabled:opacity-50";

// Les boutons communs de la console (24/09) : `.btn-or` pour l'action
// principale, `.btn-secondaire` pour les autres. Deux habillages différents
// côte à côte (« Voir dans le journal » en .btn-or 13 px, « Enregistrer » en
// bouton plat de 32 px) faisaient deux styles pour des gestes voisins.
function Soumettre({
  classe,
  disabled,
  children,
}: {
  classe: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={`${classe} w-full justify-center ${DESACTIVE}`} disabled={pending || disabled}>
      {pending && <Spinner />}
      {children}
    </button>
  );
}

export function EditeurPublication(p: Props) {
  const exempleVisuel = `${adresseDuSite() ?? ORIGINE_DEFINITIVE_SITE}/marketing/visuel.png`;
  const [corps, setCorps] = useState(p.corps ?? "");
  const [chapo, setChapo] = useState(p.chapo ?? "");
  const [modificationsNonEnregistrees, setModificationsNonEnregistrees] = useState(false);
  const [etat, action, enregistrement] = useActionState<EtatPublication, FormData>(
    async (e, fd) => {
      const resultat = await enregistrerPublication(p.id, e, fd);
      if (resultat.succes) setModificationsNonEnregistrees(false);
      return resultat;
    },
    {}
  );
  const [etatParution, actionParution] = useActionState<EtatPublication, FormData>(
    async () => publierPublication(p.id),
    {}
  );
  const [etatRefus, actionRefus] = useActionState<EtatPublication, FormData>(
    async (e, fd) => refuserPublication(p.id, e, fd),
    {}
  );
  const [etatRetrait, actionRetrait] = useActionState<EtatPublication, FormData>(
    async () => retirerPublication(p.id),
    {}
  );
  const [etatFacebook, actionFacebook] = useActionState<EtatPublication, FormData>(
    async (_, fd) => p.tentativeFacebook ? resoudreDiffusionFacebook(p.id,p.tentativeFacebook,fd) : publierPublicationFacebook(p.id),
    {}
  );

  const trous = listerTrous(`${corps} ${chapo}`);
  const controles = [
    ...(corps.trim().length < 200 ? ["Le corps doit contenir au moins 200 caractères."] : []),
    ...(!chapo.trim() ? ["Ajoutez un chapô : c’est le résumé visible dans le journal."] : []),
    ...(modificationsNonEnregistrees ? ["Enregistrez vos modifications avant la parution."] : []),
  ];
  const pret = trous.length === 0 && controles.length === 0;
  const paru = p.statut === "publiee";

  // Quitter l'éditeur avec des modifications non enregistrées demande
  // confirmation (24/09) : elles étaient perdues sans avertissement.
  useEffect(() => {
    if (!modificationsNonEnregistrees) return;
    const retenir = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", retenir);
    return () => window.removeEventListener("beforeunload", retenir);
  }, [modificationsNonEnregistrees]);

  // Le bouton d'enregistrement vit dans la colonne d'actions, qui reste
  // visible au défilement sur bureau (24/09). Sur téléphone, les actions passent
  // en tête et le bouton reste aussi au pied du formulaire.
  // 25/09 (audit C17) : « Enregistrer » est le geste principal et laisse un
  // article paru EN LIGNE. « Passer en brouillon » et « Retirer du journal »
  // sont secondaires et demandent une confirmation.
  const [confirmation, setConfirmation] = useState<"brouillon" | "retrait" | null>(null);
  const boutonEnregistrer = (
    <button
      type="submit"
      form={ID_FORMULAIRE}
      className={`btn-or w-full justify-center ${DESACTIVE}`}
      disabled={enregistrement}
    >
      {enregistrement && <Spinner />}
      {enregistrement ? "Enregistrement…" : "Enregistrer"}
    </button>
  );
  const retourEnregistrement = (
    <>
      {paru && <p className="text-[length:var(--pas-mention)] leading-snug text-[var(--texte-secondaire)]">L’article reste en ligne ; la version enregistrée remplace la précédente dans le journal.</p>}
      {etat.succes && <p role="status" className="text-[length:var(--pas-mention)] text-[var(--success)]">{etat.succes}</p>}
      {etat.erreur && <p role="alert" className="text-[length:var(--pas-mention)] text-[var(--destructive)]">{etat.erreur}</p>}
    </>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_280px] lg:items-start">
      {/* ------------------------------------------------ Colonne d'écriture */}
      <form data-saisie-confirmee
        id={ID_FORMULAIRE}
        action={action}
        onChange={() => setModificationsNonEnregistrees(true)}
        onReset={(event) => event.preventDefault()}
        className="space-y-4"
      >
        <div className="space-y-1.5">
          <Label htmlFor="titre" className="libelle-champ">Titre</Label>
          <Input id="titre" name="titre" defaultValue={etat.valeurs?.titre ?? p.titre} required />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="chapo" className="libelle-champ">
            Chapô — ce qu’on lit avant de cliquer
          </Label>
          <textarea
            id="chapo"
            name="chapo"
            rows={3}
            value={chapo}
            onChange={(event) => setChapo(event.target.value)}
            className="w-full rounded-[10px] border border-[var(--filet)] bg-[var(--ivoire)] p-2.5 text-base leading-relaxed sm:text-sm"
          />
        </div>

        {/* Reprise du lot L4 (26/11/2026) : sous `lg`, la colonne de contrôle passe avant le formulaire ; quand le haut du
            formulaire arrivait en bas de l'écran, la barre collante (bas de page, plus bas) remontait jusqu'au haut du
            formulaire et couvrait « Titre ». Un élément collant ne sort pas de son bloc parent : la barre vit donc dans
            ce bloc, qui commence après « Titre » et « Chapô » ; elle ne peut plus passer au-dessus d'eux, et reste
            visible pendant la saisie du corps (audit C18). */}
        <div data-bloc-barre-collante className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="corps" className="libelle-champ">Corps de l’article (markdown)</Label>
            {/* La hauteur suit le texte (24/09) : 26 lignes fixes laissaient
                580 px de blanc sous cinq lignes écrites. */}
            <textarea
              id="corps"
              name="corps"
              value={corps}
              onChange={(e) => setCorps(e.target.value)}
              className="min-h-56 w-full rounded-[10px] border border-[var(--filet)] bg-[var(--ivoire)] p-3 font-mono text-base leading-relaxed [field-sizing:content] sm:text-[length:var(--pas-mention)]"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="slug" className="libelle-champ">Adresse</Label>
              <Input
                id="slug"
                name="slug"
                defaultValue={p.slug ?? ""}
                placeholder="déduite du titre si vide"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="seo_description" className="libelle-champ">
                Description pour les moteurs
              </Label>
              <Input
                id="seo_description"
                name="seo_description"
                defaultValue={p.seoDescription ?? ""}
                maxLength={160}
              />
            </div>
          </div>

          {p.facebook === "relie" ? (
            <section className="space-y-4 rounded-xl border border-[var(--filet)] bg-[var(--filet-leger)] p-4 shadow-[var(--ombre-portee)]">
              <div>
                <p className="libelle-champ">Diffusion Facebook</p>
                {/* E198 : la phrase affirmait toujours une « Page Facebook connectée », même « À relier » dans Marketing. */}
                <p className="mt-1 text-[length:var(--pas-mention)] text-[var(--texte-secondaire)]">{MARQUE.nom} ajoute automatiquement le lien de l’article. La diffusion utilise la Page Facebook reliée à {MARQUE.nom}.</p>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="facebook_texte" className="libelle-champ">Texte de la publication</Label>
                <textarea id="facebook_texte" name="facebook_texte" rows={5} defaultValue={p.facebookTexte ?? ""}
                  placeholder={`Texte préparé au nom de ${MARQUE.nom}`}
                  className="w-full rounded-[10px] border border-[var(--filet)] bg-[var(--ivoire)] p-3 text-base leading-relaxed sm:text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="facebook_image_url" className="libelle-champ">Adresse de l’image à publier</Label>
                <Input id="facebook_image_url" name="facebook_image_url" type="url" defaultValue={p.facebookImageUrl ?? ""}
                  placeholder={exempleVisuel} />
              </div>
            </section>
          ) : (
            // Décision du 25/11/2026 : Page « À vérifier » ou « À relier », la diffusion est masquée, pas grisée. Le texte
            // préparé pour Facebook repart tel quel à l'enregistrement (enregistrerPublication relit le champ : absent, il
            // serait effacé) ; l'image reste modifiable, car c'est aussi l'illustration de l'article dans le journal.
            <section className="space-y-4 rounded-xl border border-[var(--filet)] bg-[var(--filet-leger)] p-4 shadow-[var(--ombre-portee)]">
              <div className="space-y-1.5">
                <Label htmlFor="facebook_image_url" className="libelle-champ">Adresse de l’illustration de l’article</Label>
                <Input id="facebook_image_url" name="facebook_image_url" type="url" defaultValue={p.facebookImageUrl ?? ""}
                  placeholder={exempleVisuel} />
              </div>
              <input type="hidden" name="facebook_texte" value={p.facebookTexte ?? ""} />
              <DiffusionFacebookMasquee etat={p.facebook} className="text-[length:var(--pas-mention)] leading-snug text-[var(--texte-secondaire)]" />
            </section>
          )}

          {/* Au téléphone, le bouton reste collé en bas de l'écran (audit C18) :
              il arrivait à 2 000 px sous le formulaire. Le marqueur réserve
              sa hauteur au défilement du focus (globals.css) : sans lui, Tab
              laissait « Titre », « Adresse » et « Chapeau » sous la barre
              (audit du 13/10, DES-B-08). */}
          <div data-barre-collante className="sticky bottom-[calc(72px+env(safe-area-inset-bottom,0px))] z-10 space-y-2 rounded-xl border border-[var(--filet)] bg-[var(--ivoire)] p-3 shadow-[var(--ombre-portee)] sm:max-w-xs lg:hidden">
            {boutonEnregistrer}
            {retourEnregistrement}
          </div>
        </div>
      </form>

      {/* ------------------------------------------------- Colonne de contrôle */}
      {/* Sous `lg`, l'état et les actions passent en tête (24/09) : il
          fallait défiler 1 600 px pour savoir que l'article était paru. Sur
          bureau, la colonne reste collée sous le bandeau. */}
      <aside className="order-first space-y-4 lg:sticky lg:top-24 lg:order-none lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto">
        {/* Ce qui reste à fournir : le vrai travail de l'article */}
        <div
          className={`rounded-[var(--rayon-bouton)] border p-3.5 shadow-[var(--ombre-1)] ${
            !pret
              ? "border-[var(--warning)] bg-[var(--warning-soft)]"
              : "border-[var(--filet)] bg-[var(--ivoire)]"
          }`}
        >
          <p className="libelle-champ">
            {paru ? "Article en ligne" : trous.length > 0 ? "Faits à fournir" : pret ? "Prêt à paraître" : "Avant la parution"}
          </p>
          {trous.length === 0 ? (
            <p className="mt-1.5 text-[length:var(--pas-mention)] leading-relaxed text-[var(--texte-secondaire)]">
              {paru ? "La version enregistrée est visible dans le journal." : pret ? "Aucun passage à compléter ne subsiste. Le texte enregistré peut paraître après votre relecture." : "Complétez les contrôles ci-dessous avant de faire paraître l’article."}
            </p>
          ) : (
            <>
              <ul className="mt-2 space-y-2">
                {trous.map((t, i) => (
                  <li
                    key={i}
                    className="text-[length:var(--pas-mention)] leading-snug text-[var(--warning-soft-foreground)]"
                  >
                    {t || "(passage à compléter)"}
                  </li>
                ))}
              </ul>
              <p className="mt-2.5 text-xs leading-snug text-[var(--warning-soft-foreground)]">
                Remplacez chaque passage par le fait vérifié, source à l’appui.
                Tant qu’il en reste un, la parution est refusée — le journal
                n’affirme rien qu’on n’ait vérifié.
              </p>
            </>
          )}
          {controles.length > 0 && (
            <ul className="mt-2 space-y-2 text-[length:var(--pas-mention)] text-[var(--warning-soft-foreground)]">
              {controles.map((controle) => <li key={controle}>{controle}</li>)}
            </ul>
          )}
        </div>

        {/* Parution */}
        <div className="hidden space-y-2 lg:block">
          {boutonEnregistrer}
          {retourEnregistrement}
        </div>
        {!paru ? (
          <form data-saisie-confirmee action={actionParution} className="space-y-2">
            <Soumettre classe="btn-or" disabled={!pret}>
              Faire paraître
            </Soumettre>
            {etatParution.erreur && (
              <p className="text-[length:var(--pas-mention)] leading-snug text-[var(--destructive)]">
                {etatParution.erreur}
              </p>
            )}
          </form>
        ) : (
          <div className="space-y-2">
            {/* Le journal public s'ouvre dans un nouvel onglet (24/09) :
                l'éditeur reste ouvert, et la saisie en cours avec lui. */}
            {p.slug && (
              <a
                href={`/journal/${p.slug}`}
                target="_blank"
                rel="noopener"
                className="btn-secondaire w-full justify-center"
              >
                Voir dans le journal <ExternalLink className="size-4" aria-hidden />
                <span className="sr-only">(nouvel onglet)</span>
              </a>
            )}
            {confirmation === null && (
              <div className="flex flex-col gap-2">
                <button type="button" className="btn-secondaire w-full justify-center" onClick={() => setConfirmation("brouillon")}>Passer en brouillon</button>
                <button type="button" className="btn-secondaire btn-retirer w-full justify-center" onClick={() => setConfirmation("retrait")}>Retirer du journal</button>
              </div>
            )}
            {confirmation === "brouillon" && (
              <div role="group" aria-label="Confirmer le passage en brouillon" className="space-y-2 rounded-xl border border-[var(--warning)] bg-[var(--warning-soft)] p-3 text-[length:var(--pas-mention)] text-[var(--warning-soft-foreground)]">
                <p>L’article quitte le journal et redevient un brouillon, avec vos modifications en cours. Vous pourrez le faire paraître à nouveau.</p>
                <button type="submit" form={ID_FORMULAIRE} name="passer_en_brouillon" value="oui" className={`btn-or w-full justify-center ${DESACTIVE}`} disabled={enregistrement} onClick={() => setConfirmation(null)}>Confirmer le passage en brouillon</button>
                <button type="button" className="btn-secondaire w-full justify-center" onClick={() => setConfirmation(null)}>Annuler</button>
              </div>
            )}
            {confirmation === "retrait" && (
              <form data-saisie-confirmee action={actionRetrait} className="space-y-2 rounded-xl border border-[var(--warning)] bg-[var(--warning-soft)] p-3 text-[length:var(--pas-mention)] text-[var(--warning-soft-foreground)]">
                <p>L’article est retiré du journal public et conservé ici, dans « Retirés ». Les modifications non enregistrées ne sont pas gardées.</p>
                <Soumettre classe="btn-or">Confirmer le retrait</Soumettre>
                <button type="button" className="btn-secondaire w-full justify-center" onClick={() => setConfirmation(null)}>Annuler</button>
              </form>
            )}
            {etatRetrait.succes && (
              <p className="text-[length:var(--pas-mention)] text-[var(--success)]">{etatRetrait.succes}</p>
            )}
          </div>
        )}

        {!paru && etatRetrait.succes && (
          <p role="status" className="text-[length:var(--pas-mention)] text-[var(--success)]">{etatRetrait.succes}</p>
        )}

        {paru && (
          <div className="rounded-xl border border-[var(--filet)] bg-[var(--ivoire)] p-3.5 shadow-[var(--ombre-portee)]">
            <p className="libelle-champ">Facebook</p>
            {p.facebookPostId ? (
              <p className="mt-1.5 text-[length:var(--pas-mention)] text-[var(--success)]">Publié par {MARQUE.nom}{p.facebookPublieLe ? ` le ${new Date(p.facebookPublieLe).toLocaleDateString("fr-FR")}` : ""}.</p>
            ) : p.facebook !== "relie" && !p.tentativeFacebook ? (
              // E198 : sans Page reliée et lisible, « Publier sur Facebook » consignait un envoi puis échouait.
              // Une tentative incertaine reste, elle, vérifiable ci-dessous quelle que soit la connexion : ce n'est
              // pas une diffusion, mais le constat d'un envoi déjà engagé.
              <DiffusionFacebookMasquee etat={p.facebook} className="mt-1.5 text-[length:var(--pas-mention)] leading-snug text-[var(--texte-secondaire)]" />
            ) : (
              <form data-saisie-confirmee action={actionFacebook} className="mt-2 space-y-2">
                {p.tentativeFacebook && <>
                  <p>Vérifiez le post sur la Page {MARQUE.nom}. Une tentative incertaine suspend la diffusion.</p>
                  <label><input type="checkbox" name="absence" /> J’ai vérifié la Page et constaté l’absence du post.</label>
                  <label>Éléments vérifiés en cas d’absence<Input name="constat" maxLength={300} /></label>
                </>}
                <Soumettre classe="btn-secondaire">{p.tentativeFacebook ? "Vérifier et consigner le résultat" : "Publier sur Facebook"}</Soumettre>
                <p className="text-xs text-[var(--texte-secondaire)]">Enregistrez d’abord le texte et le visuel si vous les modifiez.</p>
              </form>
            )}
            {(etatFacebook.succes || etatFacebook.erreur || p.facebookErreur) && (
              <p role={etatFacebook.erreur || p.facebookErreur ? "alert" : "status"}
                className={`mt-2 text-[length:var(--pas-mention)] ${etatFacebook.erreur || p.facebookErreur ? "text-[var(--destructive)]" : "text-[var(--success)]"}`}>
                {etatFacebook.succes || etatFacebook.erreur || p.facebookErreur}
              </p>
            )}
          </div>
        )}
        {etatRetrait.erreur && (
          <p role="alert" className="text-[length:var(--pas-mention)] text-[var(--destructive)]">{etatRetrait.erreur}</p>
        )}

        {/* Sources : d'où vient la règle */}
        {p.sources.length > 0 && (
          <div className="rounded-xl border border-[var(--filet)] bg-[var(--ivoire)] p-3.5">
            <p className="libelle-champ">Appuyé sur</p>
            <ul className="mt-1.5 space-y-1">
              {p.sources.map((s) => (
                <li key={s} className="text-[length:var(--pas-mention)] text-[var(--texte-secondaire)]">
                  {s === "contenu-editorial-gerimmo" ? `Conseils pratiques de ${MARQUE.nom}` : s.startsWith("audience:") ? `Public concerné : ${s.slice(9)}` : s.replace(/^wiki\//, "").replace(/\.md$/, "")}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Écarter */}
        {!paru && (
          <details className="rounded-xl border border-[var(--filet)] bg-[var(--ivoire)] p-3.5">
            <summary className="libelle-champ cursor-pointer">Écarter ce sujet</summary>
            <form data-saisie-confirmee action={actionRefus} className="mt-2.5 space-y-2">
              <Input name="motif" placeholder="Pourquoi ?" aria-label="Motif du refus" required />
              <BoutonEnvoi variant="outline" size="sm" className="w-full justify-center">
                Écarter
              </BoutonEnvoi>
              {etatRefus.erreur && (
                <p className="text-[length:var(--pas-mention)] text-[var(--destructive)]">{etatRefus.erreur}</p>
              )}
            </form>
          </details>
        )}
      </aside>
    </div>
  );
}
