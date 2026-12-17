"use client";

import { useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SuiviEnregistrement } from "@/lib/contexte-enregistrement";
import { createPortal } from "react-dom";
import { majGrilleEdl, type EtatEdl } from "@/app/actions/edl";
import { PhotoLigneEdl } from "./photo-ligne-edl";
import { formaterDate, formaterDateHeure } from "@/lib/ged";
import {
  actionBrouillon,
  chargerBrouillon,
  construireBrouillon,
  decisionReprise,
  effacerBrouillon,
  empreinteGrille,
  lignesEnAttente,
  sauverBrouillon,
  type BrouillonEdl,
  type SaisieGrille,
} from "@/lib/edl-brouillon";
import { Button } from "@/components/ui/button";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { Modale } from "@/components/ui/modale";
import { ChampFichier } from "@/components/champ-fichier";
import {MAX_DEPOT_DIRECT,MARQUEUR_DEPOT} from "@/lib/depot-direct-commun";
import {messageFichierTropGros} from "@/lib/taille-fichiers";
import {preparerDepotsDirects,ErreurDepotDirect} from "@/lib/depot-direct-client";

import { ETATS_ELEMENT, COULEURS_ETAT_ELEMENT } from "@/lib/etats-elements-edl";
export { ETATS_ELEMENT, COULEURS_ETAT_ELEMENT } from "@/lib/etats-elements-edl";

// Du meilleur au pire : un état de sortie plus haut dans ce rang que l'état
// d'entrée signale un élément dégradé pendant le bail.
const RANG_ETAT: Record<string, number> = { neuf: 0, bon: 1, usage: 2, mauvais: 3, absent: 4 };

type Ligne = {
  id: string;
  categorie: string;
  piece: string | null;
  libelle: string;
  etat: string | null;
  commentaire: string | null;
  // Audit palier 1, P2-01 : la photo de l'élément, quand il y en a une.
  photo_document_id?: string | null;
};

type LigneReference = {
  piece: string | null;
  categorie: string;
  libelle: string;
  etat: string | null;
  commentaire: string | null;
};

export type ReferenceEntree = { date: string | null; lignes: LigneReference[] };

// Même clé d'appariement que le RPC comparatif_edl : pièce + catégorie + libellé.
const cleLigne = (l: { piece: string | null; categorie: string | null; libelle: string }) =>
  `${l.piece ?? ""}|${l.categorie ?? ""}|${l.libelle}`;

// Regroupe les lignes par pièce (ou « Équipements » / « Général » pour les lignes
// sans pièce), en préservant l'ordre d'apparition.
function grouper(lignes: Ligne[]): { titre: string; lignes: Ligne[] }[] {
  const groupes: { titre: string; lignes: Ligne[] }[] = [];
  const index = new Map<string, number>();
  for (const l of lignes) {
    const titre = l.piece ?? (l.categorie === "equipement" ? "Équipements" : "Général");
    if (!index.has(titre)) {
      index.set(titre, groupes.length);
      groupes.push({ titre, lignes: [] });
    }
    groupes[index.get(titre)!].lignes.push(l);
  }
  return groupes;
}

// L'ancre d'une pièce : son rang dans la grille (les titres de pièce sont
// libres, et peuvent se répéter d'un lot à l'autre).
const ancrePiece = (i: number) => `edl-piece-${i}`;

// Une grille de 42 lignes sur six pièces se parcourt sur ~3 000 px : une
// ligne d'ancres en tête mène droit à la cuisine (24/09).
function AncresPieces({ titres }: { titres: string[] }) {
  if (titres.length < 2) return null;
  return (
    <nav aria-label="Aller à une pièce" className="flex flex-wrap items-center gap-x-1 gap-y-1 text-sm">
      {titres.map((t, i) => (
        <span key={ancrePiece(i)} className="inline-flex items-center gap-x-1">
          {i > 0 && <span aria-hidden className="text-muted-foreground">·</span>}
          <a href={`#${ancrePiece(i)}`} className="lien-discret">
            {t}
          </a>
        </span>
      ))}
    </nav>
  );
}

/**
 * CE QUI EST SAISI AVANT L'HYDRATATION NE DOIT PAS DISPARAÎTRE.
 *
 * Relevé le 12/09, en reconstruisant le banc : sans cache, l'hydratation prend
 * assez de temps pour que le geste la précède. L'agent voit la grille, touche
 * un état — le <select> du DOM change, l'état React non, puisque les écouteurs
 * ne sont pas encore attachés et qu'un `change` ne se rejoue pas.
 *
 * LA SUITE ÉTAIT SILENCIEUSE, ET C'EST LE PIRE : la saisie n'entrait dans aucun
 * brouillon (rien n'avait « bougé » du point de vue de React), l'indicateur
 * affichait « Synchronisé » — il disait vrai de son point de vue — et la ligne
 * disparaissait au rendu suivant. Un état des lieux qui perd une ligne en
 * annonçant que tout est enregistré est pire qu'un écran qui plante. C'est
 * exactement la situation du module 19 : un EDL se saisit debout, sur un
 * téléphone, dans une cage d'escalier.
 *
 * ON LIT LE DOM DANS L'INITIALISEUR D'ÉTAT, PAS DANS UN EFFET. Un premier essai
 * le faisait au montage : trop tard, React a déjà remis le contrôle contrôlé à
 * la valeur de sa prop, et l'effet ne relit plus qu'un champ vide. L'initialiseur,
 * lui, s'exécute pendant le premier rendu client — le DOM y porte encore ce que
 * le doigt y a mis, et la valeur rendue COÏNCIDE avec lui, donc aucune
 * divergence d'hydratation.
 *
 * En régime normal le DOM porte exactement l'état serveur : rien n'est repris.
 * Sur une navigation client, les champs de cette grille n'existent pas encore —
 * `id in base` écarte ceux d'un autre écran.
 */
function saisieDejaDansLeDom(
  balise: "select" | "input",
  prefixe: string,
  base: Record<string, string>
): Record<string, string> {
  if (typeof document === "undefined") return base;
  const repris = { ...base };
  document
    .querySelectorAll<HTMLSelectElement | HTMLInputElement>(`${balise}[name^="${prefixe}"]`)
    .forEach((el) => {
      const id = el.name.slice(prefixe.length);
      if (el.value && id in repris) repris[id] = el.value;
    });
  return repris;
}

export function GrilleEdl({
  orgId,
  zoneSignatureId,
  bailId,
  edlId,
  compteId,
  lignes,
  signe,
  reference,
}: {
  orgId: string;
  zoneSignatureId?: string;
  bailId: string;
  edlId: string;
  // D15 (14/10) : le brouillon local est rattaché à ce compte ; un autre compte du même appareil ne le relit pas.
  compteId: string;
  lignes: Ligne[];
  signe: boolean;
  // EDL d'entrée signé du même bail (saisie de sortie uniquement) : chaque
  // ligne rappelle l'état et l'observation d'entrée (maquette v3).
  reference?: ReferenceEntree | null;
}) {
  const [zoneSignature, setZoneSignature] = useState<HTMLElement | null>(null);
  useEffect(() => {
    // Le point d’insertion fait partie des panneaux serveur : attendre leur montage.
    if (zoneSignatureId) queueMicrotask(() => setZoneSignature(document.getElementById(zoneSignatureId)));
  }, [zoneSignatureId]);
  const notifierEnregistrement = useContext(SuiviEnregistrement);
  const actionMaj = majGrilleEdl.bind(null, orgId, bailId, edlId);
  const [etatMaj, setEtatMaj] = useState<EtatEdl>({});
  const [enCoursMaj, setEnCoursMaj] = useState(false);
  const verrouEnvoi = useRef(false);
  // La grille est pilotée (recette 21/08) : c'est ce qui permet de remplir une
  // section d'un coup, de surligner les lignes sans état, et de savoir avant
  // de signer combien il en manque.
  const [etats, setEtats] = useState<Record<string, string>>(() =>
    saisieDejaDansLeDom(
      "select",
      "etat_",
      Object.fromEntries(lignes.map((l) => [l.id, l.etat ?? ""]))
    )
  );
  // Commentaires contrôlés eux aussi (recette 22/08) : React réinitialise les
  // champs libres d'un formulaire après son action — la grille semblait se
  // vider à chaque « Enregistrer » alors que la base était bien à jour.
  const [commentaires, setCommentaires] = useState<Record<string, string>>(() =>
    saisieDejaDansLeDom(
      "input",
      "commentaire_",
      Object.fromEntries(lignes.map((l) => [l.id, l.commentaire ?? ""]))
    )
  );
  const [pieceActive, setPieceActive] = useState(0);
  const [confirmeSignature, setConfirmeSignature] = useState(false);
  const boutonSigner = useRef<HTMLButtonElement>(null);
  // Audit gestion du 29/09 : la signature se fige sur PREUVE — l'EDL signé
  // par les parties, ou le constat d'un commissaire de justice. La modale est
  // rendue hors du formulaire (portail) : la pièce voyage par l'état.
  const [modePreuve, setModePreuve] = useState<"pdf_signe" | "constat_commissaire">("pdf_signe");
  const [preuve, setPreuve] = useState<File | null>(null);
  const manquantes = lignes.filter((l) => !etats[l.id]).length;
  // Une grille SANS ligne n'a rien à signer, et la base le refuse déjà
  // (`signer_edl` : « Grille vide : générez la grille avant de signer »).
  // L'écran, lui, comptait 0 ligne manquante et proposait de signer — il
  // promettait ce que la base refuse (relevé du 11/09).
  const grilleVide = lignes.length === 0;

  // ── Brouillon local (module 19 — l'EDL se saisit debout, réseau incertain) ──
  const formulaire = useRef<HTMLFormElement>(null);
  // La dernière version SYNCHRONISÉE : ce qui est en base au chargement, puis
  // ce qui vient d'être soumis avec succès. L'écart saisie ↔ référence nourrit
  // l'indicateur permanent (RM-19.1.6, bloquant).
  const [synchronise, setSynchronise] = useState<SaisieGrille>(() => ({
    etats: Object.fromEntries(lignes.map((l) => [l.id, l.etat ?? ""])),
    commentaires: Object.fromEntries(lignes.map((l) => [l.id, l.commentaire ?? ""])),
  }));
  // navigator.onLine est un magasin externe ; côté serveur on suppose en ligne.
  const enLigne = useSyncExternalStore(
    (notifier) => {
      window.addEventListener("online", notifier);
      window.addEventListener("offline", notifier);
      return () => {
        window.removeEventListener("online", notifier);
        window.removeEventListener("offline", notifier);
      };
    },
    () => navigator.onLine,
    () => true
  );
  const [conflit, setConflit] = useState<BrouillonEdl | null>(null);
  const empreinte = empreinteGrille(lignes);
  const attente = signe ? 0 : lignesEnAttente({ etats, commentaires }, synchronise);

  // Reprise du brouillon au montage : silencieuse si le serveur n'a pas bougé
  // depuis (le brouillon est strictement plus récent) ; signalée sinon — un
  // EDL ouvert ailleurs se signale, ne se verrouille pas (RM-19.1.9).
  useEffect(() => {
    // Un état des lieux signé est figé : un brouillon resté sur l'appareil n'a plus de ligne à envoyer (D15). Sinon, le
    // brouillon du compte, ou à défaut l'ancien brouillon de cet état des lieux, saisi avant la mise à jour et repris ici (D15).
    const b = signe ? null : chargerBrouillon(compteId, edlId);
    const reprise = decisionReprise({
      signe,
      brouillon: b,
      empreinteServeur: empreinteGrille(lignes),
      saisie: { etats, commentaires },
      synchronise,
    });
    if (reprise.action === "effacer") {
      // D15 : un brouillon qui ne diffère plus de la version synchronisée ne protège plus rien, il est effacé (sans quoi la
      // déconnexion le garderait et en avertirait à tort).
      effacerBrouillon(compteId, edlId);
      return;
    }
    if (reprise.action === "aucune") return;
    // Restauration APRÈS l'hydratation : le HTML serveur ne connaît pas le
    // brouillon de l'appareil, le report d'un rendu est structurel ici.
    queueMicrotask(() => {
      if (reprise.action === "restaurer") {
        setEtats((prev) => ({ ...prev, ...reprise.etats }));
        setCommentaires((prev) => ({ ...prev, ...reprise.commentaires }));
      } else {
        setConflit(reprise.brouillon);
      }
    });
    // Volontairement au seul montage : la grille contrôlée reprend la main ensuite.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // RM-19.1.1 : chaque saisie part sur l'appareil, sans action de l'agent.
  // D15 : le brouillon annonce combien de lignes il garde sans les avoir envoyées (`enAttente`), et disparaît dès qu'il n'y en a
  // plus (saisie remise à l'identique de la version synchronisée) : la déconnexion n'efface que ce qui ne protège rien.
  const brouillonEcrit = useRef(false);
  useEffect(() => {
    const action = actionBrouillon({ signe, attente, dejaEcrit: brouillonEcrit.current });
    if (action === "effacer") {
      effacerBrouillon(compteId, edlId);
      brouillonEcrit.current = false;
      return;
    }
    if (action === "rien") return;
    const minuteur = setTimeout(() => {
      sauverBrouillon(
        compteId,
        edlId,
        construireBrouillon({ saisie: { etats, commentaires }, empreinteServeur: empreinte, attente, maintenant: new Date() })
      );
      brouillonEcrit.current = true;
    }, 400);
    return () => clearTimeout(minuteur);
  }, [signe, compteId, edlId, etats, commentaires, empreinte, attente]);

  // RM-19.1.7 : fermer l'onglet avec des lignes non synchronisées se confirme.
  useEffect(() => {
    if (signe || attente === 0) return;
    const garde = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", garde);
    return () => window.removeEventListener("beforeunload", garde);
  }, [signe, attente]);

  // RM-19.1.2 : la synchronisation repart d'elle-même au RETOUR du réseau
  // (front montant de enLigne, jamais au premier rendu).
  const enLignePrecedent = useRef(true);
  useEffect(() => {
    const revenu = !enLignePrecedent.current && enLigne;
    enLignePrecedent.current = enLigne;
    if (signe || !revenu) return;
    if (lignesEnAttente({ etats, commentaires }, synchronise) > 0) {
      formulaire.current?.requestSubmit();
    }
  }, [signe, enLigne, etats, commentaires, synchronise]);

  const refParCle = new Map<string, LigneReference>(
    (reference?.lignes ?? []).map((l) => [cleLigne(l), l])
  );
  const referenceDe = (l: Ligne) => refParCle.get(cleLigne(l)) ?? null;
  const estDegrade = (l: Ligne) => {
    const r = referenceDe(l);
    const etat = etats[l.id];
    return Boolean(
      r?.etat && etat && (RANG_ETAT[etat] ?? 0) > (RANG_ETAT[r.etat] ?? 0)
    );
  };
  const degradees = reference ? lignes.filter(estDegrade).length : 0;

  if (signe) {
    const groupesSignes = grouper(lignes);
    return (
      <div className="space-y-3">
        <AncresPieces titres={groupesSignes.map((g) => g.titre)} />
        {groupesSignes.map((g, i) => (
          <div key={g.titre} id={ancrePiece(i)} className="scroll-mt-20 space-y-1">
            {/* Le nom de la pièce est le repère de la grille : un titre, pas
                un sur-titre gris de 11 px plus pâle que ses lignes (24/09). */}
            <h3 className="text-[15px] font-semibold text-foreground">{g.titre}</h3>
            {g.lignes.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border py-1.5 text-sm">
                <span className="min-w-0 flex-1 sm:w-40 sm:flex-none sm:truncate">{l.libelle}</span>
                <span className={(l.etat && COULEURS_ETAT_ELEMENT[l.etat]) || "puce puce-grise"}>
                  {l.etat ? ETATS_ELEMENT[l.etat] ?? l.etat : "—"}
                </span>
                {/* L'observation se consulte sur place à la sortie : en étroit,
                    elle passe en pleine largeur au lieu d'être tronquée */}
                {l.commentaire && (
                  <span className="w-full text-muted-foreground sm:w-auto sm:min-w-0 sm:flex-1 sm:truncate">{l.commentaire}</span>
                )}
                <PhotoLigneEdl orgId={orgId} bailId={bailId} edlId={edlId} ligne={l} modifiable={false} />
              </div>
            ))}
          </div>
        ))}
        <p className="pt-3 text-sm text-success-soft-foreground">
          État des lieux signé et figé — plus aucune modification possible.
        </p>
      </div>
    );
  }

  // Reprendre tel quel l'état et l'observation d'entrée sur une ligne
  const reprendreEntree = (l: Ligne) => {
    const r = referenceDe(l);
    if (!r?.etat) return;
    setEtats((prev) => ({ ...prev, [l.id]: r.etat! }));
    setCommentaires((prev) => ({ ...prev, [l.id]: r.commentaire ?? "" }));
  };
  const groupes = grouper(lignes);

  return (
    <div className="space-y-4">
      {reference && (
        <p className="text-sm text-muted-foreground">
          Comparé à l&apos;entrée
          {reference.date ? ` du ${formaterDate(reference.date)}` : ""} : pour chaque
          élément, l&apos;état d&apos;entrée est rappelé avec son observation — la sortie
          se juge par rapport à lui.
        </p>
      )}
      {conflit && (
        <div className="space-y-2 border border-warning-soft bg-warning-soft/40 p-3 text-sm">
          <p>
            Cet état des lieux a été modifié depuis un autre appareil après votre
            dernière saisie ici (brouillon local du{" "}
            {formaterDateHeure(conflit.enregistreLe)}). Un état des lieux ne se saisit
            pas à deux : choisissez la version qui fait foi.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setEtats((prev) => ({ ...prev, ...conflit.etats }));
                setCommentaires((prev) => ({ ...prev, ...conflit.commentaires }));
                setConflit(null);
              }}
            >
              Reprendre ma saisie locale
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                effacerBrouillon(compteId, edlId);
                setConflit(null);
              }}
            >
              Garder la version synchronisée
            </Button>
          </div>
        </div>
      )}
      <form data-etape-enregistrement data-protection-saisie="locale"
        ref={formulaire}
        onSubmit={async (event) => {
          event.preventDefault();
          if (!navigator.onLine || verrouEnvoi.current) { notifierEnregistrement?.(false); return; }
          const submitter = (event.nativeEvent as SubmitEvent).submitter;
          const donnees = new FormData(event.currentTarget);
          if (submitter instanceof HTMLButtonElement && submitter.name)
            donnees.set(submitter.name, submitter.value);
          if (donnees.get("signer") === "1") {
            donnees.set("mode_signature", modePreuve);
            if (preuve) {
              const erreur = preuve.size>MAX_DEPOT_DIRECT?messageFichierTropGros(preuve.name,preuve.size,MAX_DEPOT_DIRECT):null;
              if (erreur) { setEtatMaj({ erreur }); return; }
              donnees.set("preuve_signature", preuve);
              donnees.set(MARQUEUR_DEPOT,JSON.stringify({id:"preuve-edl",nom:"preuve_signature"}));
            }
          }
          const soumis = { etats: { ...etats }, commentaires: { ...commentaires } };
          verrouEnvoi.current = true;
          setEnCoursMaj(true);
          setEtatMaj({});
          try {
            // La promesse de l'action confirme l'écriture indépendamment du
            // rendu de revalidation : celui-ci peut rester suspendu en Next 16.
            await preparerDepotsDirects(donnees);
            const retour = await actionMaj({}, donnees);
            setEtatMaj(retour);
            notifierEnregistrement?.(Boolean(retour.succes));
            if (retour.succes) {
              setSynchronise(soumis);
              setConflit(null);
              effacerBrouillon(compteId, edlId);
              // Après signature, relire le dossier figé avant toute autre action.
              if (donnees.get("signer") === "1") window.location.reload();
            }
          } catch (erreur) {
            notifierEnregistrement?.(false);
            setEtatMaj({ erreur: erreur instanceof ErreurDepotDirect?erreur.message: "La confirmation de sauvegarde n’a pas pu être reçue. Votre saisie reste sur cet appareil ; rouvrez le dossier pour vérifier ce qui a été enregistré." });
          } finally {
            verrouEnvoi.current = false;
            setEnCoursMaj(false);
          }
        }}
        className="space-y-3"
      >
        <fieldset disabled={enCoursMaj} className="space-y-3 min-w-0">
        {zoneSignatureId ? <nav aria-label="Pièces de l’état des lieux" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {groupes.map((g,i) => {
            const remplis = g.lignes.filter(l => Boolean(etats[l.id])).length;
            return <button type="button" key={g.titre} aria-current={pieceActive===i?"step":undefined} onClick={() => setPieceActive(i)} className={`rounded-xl border p-3 text-left text-sm ${pieceActive===i?"border-[var(--or)] bg-[var(--ivoire)]":"border-[var(--filet)]"}`}>
              <span className="flex items-center justify-between gap-2 font-semibold">{g.titre}{remplis===g.lignes.length&&<span className="text-success" aria-label="Pièce renseignée">✓</span>}</span>
              <span className="mt-1 block text-xs text-muted-foreground">{remplis}/{g.lignes.length} éléments</span>
              <span className="mt-2 block h-1 overflow-hidden rounded-full bg-muted" aria-hidden="true"><span className="block h-full bg-[var(--or)]" style={{width:`${100*remplis/g.lignes.length}%`}}/></span>
            </button>;
          })}
        </nav> : <AncresPieces titres={groupes.map(g => g.titre)} />}
        {groupes.map((g, i) => {
          const reprenables = reference
            ? g.lignes.filter((l) => referenceDe(l)?.etat)
            : [];
          return (
          <div key={g.titre} id={ancrePiece(i)} hidden={Boolean(zoneSignatureId) && i !== pieceActive} className="scroll-mt-20 space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              {/* Le nom de la pièce est le repère de la grille : un titre, pas
                  un sur-titre gris de 11 px plus pâle que ses lignes (24/09). */}
              <h3 className="text-[15px] font-semibold text-foreground">{g.titre}</h3>
              <span className="flex flex-wrap items-center gap-3">
                {/* Maquette v3 : toute la section conforme à l'entrée d'un geste */}
                {reprenables.length > 0 && (
                  <button
                    type="button"
                    className="lien-discret"
                    onClick={() => {
                      for (const l of reprenables) reprendreEntree(l);
                    }}
                  >
                    Toute la section : conforme à l&apos;entrée
                  </button>
                )}
                {/* Toute la section d'un coup, puis on ajuste ligne à ligne. Ce
                    que fait le contrôle se lit à l'écran, plus seulement dans
                    son aria-label : « Toute la section… » passait pour un
                    libellé tronqué (24/09). Même amorce que « Toute la
                    section : conforme à l'entrée ». */}
                <label className="flex items-center gap-1.5">
                <span className="mono-discret">Toute la section :</span>
                <select
                  value=""
                  aria-label={`Appliquer un état à toute la section ${g.titre}`}
                  onChange={(e) => {
                    const valeur = e.target.value;
                    if (!valeur) return;
                    setEtats((prev) => {
                      const suivant = { ...prev };
                      for (const l of g.lignes) suivant[l.id] = valeur;
                      return suivant;
                    });
                  }}
                  className="h-7 rounded-lg border border-input bg-transparent px-1.5 text-xs text-muted-foreground"
                >
                  <option value="">Choisir l’état</option>
                  {Object.entries(ETATS_ELEMENT).map(([v, lib]) => (
                    <option key={v} value={v}>
                      {lib}
                    </option>
                  ))}
                </select>
                </label>
              </span>
            </div>
            {g.lignes.map((l) => {
              const r = reference ? referenceDe(l) : null;
              // UNE LIGNE PAR ÉLÉMENT DÈS sm (24/09), comme la vue signée :
              // libellé | état | commentaire. Chaque élément en occupait deux
              // dans une colonne à moitié vide (~79 px), et la grille faisait
              // 3 300 px. Le rappel de l'entrée (sortie comparée) passe dessous
              // sur bureau, AVANT la saisie sur téléphone.
              return (
                <div
                  key={l.id}
                  className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border py-2 ${
                    etats[l.id] ? "" : "border-l-2 border-l-destructive pl-2"
                  }`}
                >
                  <span
                    className="basis-full text-sm font-medium sm:w-40 sm:flex-none sm:basis-auto sm:truncate"
                    title={l.libelle}
                  >
                    {l.libelle}
                  </span>
                  {(reference || estDegrade(l)) && (
                    <div className="flex basis-full flex-wrap items-center gap-2 sm:order-last">
                    {estDegrade(l) && (
                      <span className="puce puce-rouge">Dégradé depuis l&apos;entrée</span>
                    )}
                  {reference && (
                    <div className="edl-rappel">
                      {r?.etat ? (
                        <>
                          <span className={COULEURS_ETAT_ELEMENT[r.etat] ?? "puce puce-grise"}>
                            {ETATS_ELEMENT[r.etat] ?? r.etat}
                          </span>{" "}
                          <span className={r.commentaire ? "" : "italic"}>
                            {r.commentaire || "Aucune observation à l'entrée"}
                          </span>
                        </>
                      ) : (
                        <span className="italic">
                          Élément absent de l&apos;entrée (grille modifiée) — non comparable.
                        </span>
                      )}
                    </div>
                  )}
                    </div>
                  )}
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                    <select
                      name={`etat_${l.id}`}
                      aria-label={`État — ${l.libelle}`}
                      value={etats[l.id] ?? ""}
                      onChange={(e) =>
                        setEtats((prev) => ({ ...prev, [l.id]: e.target.value }))
                      }
                      className="h-8 w-28 rounded-lg border border-input bg-transparent px-2 text-sm"
                    >
                      <option value="">Choisir l’état</option>
                      {Object.entries(ETATS_ELEMENT).map(([v, lib]) => (
                        <option key={v} value={v}>
                          {lib}
                        </option>
                      ))}
                    </select>
                    <Input
                      name={`commentaire_${l.id}`}
                      aria-label={`Observation — ${l.libelle}`}
                      value={commentaires[l.id] ?? ""}
                      onChange={(e) =>
                        setCommentaires((prev) => ({ ...prev, [l.id]: e.target.value }))
                      }
                      placeholder={reference ? "Observation de sortie" : "Commentaire"}
                      className="h-8 min-w-40 flex-1 text-sm"
                    />
                    {r?.etat && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        title="Reprendre l'état et l'observation d'entrée"
                        onClick={() => reprendreEntree(l)}
                      >
                        Reprendre l&apos;entrée
                      </Button>
                    )}
                  </div>
                  <PhotoLigneEdl orgId={orgId} bailId={bailId} edlId={edlId} ligne={l} modifiable />
                </div>
              );
            })}
          </div>
          );
        })}
        {zoneSignatureId && groupes.length > 1 && <div className="flex flex-wrap items-center justify-between gap-3 py-3">
          <Button type="button" variant="outline" disabled={pieceActive===0} onClick={() => setPieceActive(i => i-1)}>Pièce précédente</Button>
          <span className="text-xs text-muted-foreground">Pièce {pieceActive+1} / {groupes.length}</span>
          <Button type="button" variant="outline" disabled={pieceActive===groupes.length-1} onClick={() => setPieceActive(i => i+1)}>Pièce suivante</Button>
        </div>}
        {/* La grille se remplit debout, téléphone en main : la barre
            Enregistrer/avancement reste collée en bas de l'écran, À TOUTES LES
            LARGEURS (24/09) — sur bureau, l'action principale et l'état de
            synchronisation (permanent, RM-19.1.6) n'apparaissaient qu'au bas
            d'une page de 3 300 px.
            Sur téléphone, elle se pose AU-DESSUS de la barre de navigation
            basse (64 px, fixe, z-30 ; même seuil de 640 px que la coquille) :
            collée à bottom: 0, son bas passait dessous. Et elle tient en deux
            lignes — avancement + synchronisation, puis les deux boutons — au
            lieu de quatre à cinq qui mangeaient un quart de l'écran. */}
        <div className="sticky bottom-0 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border bg-card py-2.5 sm:py-3 [@media(max-width:640px)]:bottom-[calc(64px_+_env(safe-area-inset-bottom,0px))]">
          {/* Compteur d'avancement (maquette v3) : où on en est avant de signer.
              En étroit, la jauge prend la place que lui laissent le compteur
              et la synchronisation, pour tenir sur la première ligne. */}
          <span className="barre min-w-10 flex-1 sm:w-[120px] sm:flex-none" style={{ height: 7 }}>
            <i
              style={{
                width: `${lignes.length ? Math.round(((lignes.length - manquantes) / lignes.length) * 100) : 0}%`,
                background: manquantes === 0 ? "var(--success)" : "var(--or)",
              }}
            />
          </span>
          <span className="mono-discret">
            {lignes.length - manquantes}/{lignes.length}
            <span className="hidden sm:inline">
              {" "}renseignée{lignes.length - manquantes > 1 ? "s" : ""}
            </span>
            {/* En étroit, le nombre de lignes sans état tient dans le
                compteur ; la phrase complète reste pour le bureau. */}
            {!grilleVide && manquantes > 0 && (
              <span className="sm:hidden"> · {manquantes} sans état</span>
            )}
            {degradees > 0
              ? ` · ${degradees} dégradé${degradees > 1 ? "s" : ""}`
              : ""}
          </span>
          <span className="order-2 flex basis-full flex-wrap items-center gap-2 sm:order-none sm:basis-auto">
            <BoutonEnvoi enCours={enCoursMaj} enCoursTexte="Enregistrement…" size="sm" variant="outline">
              Enregistrer la grille
            </BoutonEnvoi>
            {/* Un seul geste : la signature enregistre la grille puis la fige.
                En sortie comparée, une confirmation annonce d'abord ce que les
                écarts déclencheront (maquette v3). */}
            {/* La signature passe toujours par la modale : elle demande la
                preuve (EDL signé ou constat) avant de figer la grille. */}
            {zoneSignatureId ? zoneSignature && createPortal(<div className="space-y-4">
              <div className="rounded-xl border bg-muted/30 p-4"><h3 className="text-lg">Votre état des lieux</h3>
                <p className="mt-2 text-sm">{lignes.length - manquantes}/{lignes.length} éléments renseignés · {groupes.length} pièces ou rubriques</p>
                <p className="mt-1 text-sm text-muted-foreground">{grilleVide ? "La grille doit être générée avant de continuer." : manquantes ? `${manquantes} éléments restent à examiner dans l’étape Les pièces.` : "Tous les éléments de la grille sont renseignés."}</p>
                <p className="mt-1 text-sm">{!enLigne ? "Hors connexion — attendez le retour du réseau." : attente ? "La saisie de la grille sera enregistrée avec la preuve de signature." : "Grille synchronisée."}</p>
              </div>
            <Button
              type="button"
              size="sm"
              disabled={enCoursMaj || manquantes > 0 || grilleVide}
              onClick={() => setConfirmeSignature(true)}
            >
              {enCoursMaj ? "…" : "Enregistrer et signer"}
            </Button>

              {etatMaj.erreur && <p role="alert" className="text-sm text-destructive">{etatMaj.erreur}</p>}
            </div>, zoneSignature) : <>
            <Button
              type="button"
              size="sm"
              disabled={enCoursMaj || manquantes > 0 || grilleVide}
              onClick={() => setConfirmeSignature(true)}
            >
              {enCoursMaj ? "…" : "Enregistrer et signer"}
            </Button>
            </>}
            <button type="submit" name="signer" value="1" ref={boutonSigner} hidden />

          </span>
          {/* Indicateur permanent de synchronisation (RM-19.1.6, bloquant) :
              l'agent sait toujours si sa saisie a quitté l'appareil */}
          <span
            className="mono-discret flex items-center gap-1.5"
            role="status"
            aria-live="polite"
          >
            <i
              aria-hidden="true"
              className="inline-block size-2 rounded-full"
              style={{
                background: !enLigne
                  ? "var(--destructive)"
                  : attente > 0
                    ? "var(--or)"
                    : "var(--success)",
              }}
            />
            {!enLigne
              ? "Hors ligne — saisie gardée sur l'appareil"
              : attente > 0
                ? `${attente} ligne${attente > 1 ? "s" : ""} à synchroniser`
                : "Synchronisé"}
          </span>
          {grilleVide ? (
            <span className="order-3 text-sm text-warning-soft-foreground sm:order-none">
              Grille vide : il n&apos;y a rien à signer — générez-la d&apos;abord.
            </span>
          ) : (
            manquantes > 0 && (
              <span className="hidden text-sm text-warning-soft-foreground sm:inline">
                {manquantes} ligne{manquantes > 1 ? "s" : ""} sans état (en rouge) —
                la signature attendra.
              </span>
            )
          )}
          {etatMaj.succes && (
            <span className="order-3 text-sm text-success-soft-foreground sm:order-none">{etatMaj.succes}</span>
          )}
          {etatMaj.erreur && (
            <span className="order-3 text-sm text-destructive sm:order-none">{etatMaj.erreur}</span>
          )}
        </div>
        {confirmeSignature && (
          <Modale
            titre={reference ? "Signer l'état des lieux de sortie" : "Signer l'état des lieux"}
            surtitre={reference ? "Sortie de bail" : "Preuve de signature"}
            fermer={() => setConfirmeSignature(false)}
            pied={
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setConfirmeSignature(false)}>
                  Annuler
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={!preuve}
                  onClick={() => {
                    setConfirmeSignature(false);
                    boutonSigner.current?.click();
                  }}
                >
                  Figer avec cette preuve
                </Button>
              </div>
            }
          >
            {reference && (
              <p className="text-sm">
                {degradees > 0
                  ? `${degradees} élément${degradees > 1 ? "s" : ""} dégradé${degradees > 1 ? "s" : ""} par rapport à l'entrée : ils alimenteront le décompte de restitution du dépôt de garantie — retenues à justifier, vétusté déduite.`
                  : "Aucun élément dégradé par rapport à l'entrée : sauf sommes restant dues, le dépôt de garantie devra être restitué en totalité."}
              </p>
            )}
            <p className="text-sm">
              L&apos;état des lieux est établi contradictoirement par les parties
              (ou, à défaut, par un commissaire de justice). Déposez la preuve de
              cette signature : c&apos;est elle qui fige la grille.
            </p>
            <fieldset className="space-y-1.5 text-sm">
              <legend className="font-medium">Preuve de signature</legend>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="mode_signature_choix"
                  value="pdf_signe"
                  checked={modePreuve === "pdf_signe"}
                  onChange={() => setModePreuve("pdf_signe")}
                  className="size-4"
                />
                État des lieux signé par le bailleur (ou son mandataire) et le locataire
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="mode_signature_choix"
                  value="constat_commissaire"
                  checked={modePreuve === "constat_commissaire"}
                  onChange={() => setModePreuve("constat_commissaire")}
                  className="size-4"
                />
                Constat de commissaire de justice
              </label>
            </fieldset>
            {/* Lot D du visuel (17/12) : le champ de fichier en français, comme ailleurs.
                Sans nom : le fichier part par `preuve_signature`, ajouté à l'envoi
                (dépôt direct), pas une seconde fois avec le formulaire. */}
            <div className="block space-y-1 text-sm">
              <label htmlFor="edl-document-signe" className="font-medium">Document signé (PDF, JPEG ou PNG)</label>
              <ChampFichier
                id="edl-document-signe"
                name=""
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={(e) => setPreuve(e.target.files?.[0] ?? null)}
              />
            </div>
            {/* Cette fenêtre annonçait la suite sans jamais l'offrir : l'agent
                repassait par « ← Bail » puis défilait jusqu'à la carte
                (relevé du 11/09). */}
            {reference && (
              <p className="text-sm text-muted-foreground">
                Une fois signé, cet écran proposera de démarrer la restitution du
                dépôt de garantie.
              </p>
            )}
          </Modale>
        )}
        </fieldset>
      </form>
    </div>
  );
}
