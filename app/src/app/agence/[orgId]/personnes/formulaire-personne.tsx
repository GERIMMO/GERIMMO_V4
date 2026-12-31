"use client";
import {preparerDepotsDirects} from "@/lib/depot-direct-client";
import {MARQUEUR_DEPOT} from "@/lib/depot-direct-commun";

import Link from "next/link";
import { ChampAdresse } from "@/components/outils/champ-adresse";
import { RepriseLocale, StatutCopieLocale, useCopieFichiers } from "@/components/reprise-locale";
import { cleCopieFichiers, type CopieFichiers } from "@/lib/brouillon-fichiers";
import { validerBrouillonPersonne, type BrouillonPersonne } from "@/lib/brouillons-personne-incident";
import { useActionState, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { UserRoundPlus, ContactRound, MapPin, ClipboardCheck, Files, CheckCircle2, ArrowLeft, ArrowRight, Pencil } from "lucide-react";
import { creerPersonne } from "@/app/actions/personnes";
import { deposerPieceDossier } from "@/app/actions/dossier";
import { demanderPieceLocataire } from "@/app/actions/pieces-demandees";
import { enregistrerFicheAvecJustificatifs, erreurJustificatif, type BilanCreationFiche, type JustificatifPrepare } from "@/lib/creation-fiche-personne";
import { JustificatifsPersonne } from "./justificatifs-personne";
import { Button } from "@/components/ui/button";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ComboboxLot } from "@/components/combobox-lot";
import { IconeTrait } from "@/components/icone-trait";
import { NavigationParcours } from "@/components/navigation-parcours";
import { formaterDate } from "@/lib/ged";
import parcours from "@/components/presentation-parcours.module.css";
import styles from "./creation-personne.module.css";
import { useBaseEspace, useRacineEspace } from "@/components/racine-espace-contexte";
import { useRouter } from "next/navigation";
import { ETAPES_BAIL } from "@/lib/champs-etape-bail";
import { ETAPE_PERSONNES_BAIL, lienRetourBailApresPersonne, type RolePersonneBail, type SuiteBailPersonne } from "@/lib/retour-bail-personne";
import { FormulaireBailLot } from "../parc/[bienId]/lots/[lotId]/formulaire-bail-lot";
import { MARQUE } from "@/lib/marque";
import { LegendeChamps } from "@/components/titre-ecran";

export type LotRattachable = { id: string; libelle: string };
const ROLES = [
  { cle: "locataire", libelle: "Locataire", sous: "Occupe un logement", icone: "maison" },
  { cle: "proprietaire_mandant", libelle: "Propriétaire mandant", sous: "Confie la gestion à l’agence", icone: "cles" },
  { cle: "garant", libelle: "Garant", sous: "Se porte caution d’un locataire", icone: "gens" },
];
const ETAPES = [
  { titre: "Rôle", detail: "Choisir le rôle de la personne", icone: UserRoundPlus },
  { titre: "Identité", detail: "Renseigner les informations personnelles", icone: ContactRound },
  { titre: "Coordonnées", detail: "Indiquer les contacts et l’adresse", icone: MapPin },
  { titre: "Justificatifs", detail: "Déposer les pièces ou préparer une demande (facultatif)", icone: Files },
  { titre: "Récapitulatif", detail: "Relire les informations avant de créer la fiche", icone: ClipboardCheck },
];
const VIDE = { siren:"", nom:"", prenom:"", date_naissance:"", commune_naissance:"", email:"", telephone:"", address_line1:"", postal_code:"", city:"" };
type Champ = keyof typeof VIDE;

type Props = { orgId: string; compteId: string; lots: LotRattachable[]; estBailleurDirect?: boolean; dansParcours?: boolean;
  /** Audit du 01/12/2026 : la suite pour un bail (lib/retour-bail-personne.ts). `retour` : la création vient d'un bail en
   * préparation, la fiche créée y revient d'elle-même ; sinon une suite proposée à la fin. */
  suiteBail?: SuiteBailPersonne | null };
export function FormulairePersonne(props: Props) {
  const cle = cleCopieFichiers("personne", props.compteId, props.orgId);
  return <RepriseLocale cle={cle} valider={validerBrouillonPersonne}>{copie => <FormulairePersonneSaisie {...props} cleLocale={cle} copie={copie} />}</RepriseLocale>;
}
function FormulairePersonneSaisie({ orgId, lots, estBailleurDirect = false, dansParcours = false, suiteBail = null, cleLocale, copie }: Props & { cleLocale: string; copie: CopieFichiers<BrouillonPersonne> | null }) {
  // Décision D27 : chez le propriétaire direct, les liens de cet espace vivent sous /espace/<id>.
  const base = useBaseEspace(orgId);
  const racine = useRacineEspace();
  const router = useRouter();
  const retourBail = suiteBail?.type === "retour" ? suiteBail : null;
  const initial = copie?.donnees;
  const { enregistrer, differer, statut } = useCopieFichiers(cleLocale, copie);
  const [pieces, setPieces] = useState<JustificatifPrepare[]>(initial?.pieces ?? []);
  const formulaire = useRef<HTMLFormElement>(null);
  const navigation = useRef<HTMLDivElement>(null);
  const titre = useRef<HTMLHeadingElement>(null);
  // Venu d'un bail, le rôle attendu est déjà connu : la saisie commence à l'identité (une copie reprise garde le sien).
  const [role, setRole] = useState<string | null>(initial?.role ?? retourBail?.role ?? null);
  const [etape, setEtape] = useState(initial?.etape ?? (retourBail ? 1 : 0));
  const [morale, setMorale] = useState(initial?.morale ?? false);
  const [qualiteSociete, setQualiteSociete] = useState<BrouillonPersonne["qualiteSociete"]>(initial?.qualiteSociete ?? "SCI");
  const [valeurs, setValeurs] = useState({ ...VIDE, ...initial?.valeurs, siren: initial?.valeurs.siren ?? "" });
  const [emailCorrect, setEmailCorrect] = useState(Boolean(initial?.valeurs.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(initial.valeurs.email)));
  const [lotId, setLotId] = useState(initial?.lotId ?? "");
  const [lotResume, setLotResume] = useState("");
  // Décision D31 (PR178-A-03) : la clé de la demande de création, tirée une fois et conservée avec la copie. Un renvoi
  // après une réponse perdue la réutilise : le serveur retrouve la fiche déjà créée au lieu d'en créer une seconde.
  // Une copie d'avant cette décision, déjà marquée « création incertaine », n'a pas de clé : rien ne prouve qu'un
  // renvoi ne créerait pas de doublon, elle garde l'ancienne protection (bouton fermé, fiche à vérifier dans la liste).
  const [creationId] = useState<string | undefined>(() => initial?.creationId ?? (initial?.bilan.creationIncertaine ? undefined : crypto.randomUUID()));
  const contenu = useMemo(() => ({ role: role as BrouillonPersonne["role"], morale, qualiteSociete, etape, valeurs, pieces, lotId, creationId }), [role, morale, qualiteSociete, etape, valeurs, pieces, lotId, creationId]);
  const [etat, formAction, enCours] = useActionState<BilanCreationFiche, FormData>(
    async (precedent, data) => {
      const bilan = await enregistrerFicheAvecJustificatifs(orgId, data, pieces, precedent, {
        preparer: async (data,pieceId)=>{data.set(MARQUEUR_DEPOT,JSON.stringify({id:`doc-fichier-${pieceId}`,nom:"fichier"}));await preparerDepotsDirects(data);},
        creer: creerPersonne, deposer: deposerPieceDossier, demander: demanderPieceLocataire,
        memoriser: bilan => enregistrer({ ...contenu, bilan }),
      });
      await enregistrer(bilan.terminee ? null : { ...contenu, bilan });
      return bilan;
    }, initial?.bilan ?? {}
  );
  const snapshot = useMemo<BrouillonPersonne>(() => ({ ...contenu, bilan: etat }), [contenu, etat]);
  // Audit du 13/10 (PR178-A-04) : écrire à chaque frappe réécrivait tous les fichiers joints (1,2 Go d'écritures pour
  // 40 frappes avec trois pièces de 9 Mo). La copie est écrite une fois la frappe terminée (`differer`) ; les envois écrivent tout de suite.
  useEffect(() => { if (role && !enCours && !etat.terminee) differer(snapshot); }, [role, enCours, etat.terminee, snapshot, differer]);
  // Audit du 01/12/2026 : la fiche créée depuis un bail y revient d'elle-même, à l'étape d'origine, la personne proposée
  // (rien n'est rattaché au bail sans sa confirmation). Un avertissement (pièce, invitation) retient l'écran pour être lu.
  const pourBail: RolePersonneBail | null = role === "locataire" || role === "garant" ? role : null;
  const creeeTerminee = etat.terminee ? etat.personneCreee ?? null : null;
  const retourApresCreation = creeeTerminee && retourBail
    ? lienRetourBailApresPersonne(orgId, retourBail.bailId, retourBail.etape, pourBail ? { id: creeeTerminee.id, role: pourBail } : null, racine) : null;
  const aLire = Boolean(etat.avertissement) || pieces.some(p => Boolean(etat.pieces?.[p.id]?.avertissement));
  useEffect(() => { if (retourApresCreation && !aLire) router.replace(retourApresCreation); }, [retourApresCreation, aLire, router]);
  // Sans clé, une création incertaine ne peut pas être renvoyée sans risque de doublon (copie d'avant la décision D31).
  const envoiBloque = Boolean(etat.creationIncertaine) && !creationId;
  const estProprio = role === "proprietaire_mandant";
  const personneMorale = estProprio && morale;
  const roles = ROLES.map(r=>estBailleurDirect && r.cle === "proprietaire_mandant" ? {...r,libelle:"Propriétaire ou SCI",sous:"Détient les biens, seul ou à plusieurs"} : r);

  function afficher(numero: number) {
    flushSync(() => setEtape(numero));
    titre.current?.focus({preventScroll:true});
    navigation.current?.scrollIntoView({block:"start"});
  }
  function valider(numero: number) {
    if (numero === 3 && pieces.some(p => !etat.pieces?.[p.id]?.succes && erreurJustificatif(p))) {
      afficher(3); return false;
    }
    const invalide = formulaire.current?.querySelector<HTMLInputElement>(`[data-etape-personne="${numero}"] :is(input,select,textarea):enabled:invalid`);
    if (!invalide) return true;
    afficher(numero); invalide.focus(); invalide.reportValidity(); return false;
  }
  function changer(numero: number) {
    if (enCours || (etat.personneCreee && numero < 3)) return;
    if (numero > 0 && !role) { afficher(0); return; }
    for (let i=1; i<numero; i++) if (!valider(i)) return;
    if (numero === 4) {
      const lotId = new FormData(formulaire.current!).get("lot_id");
      setLotResume(lots.find(l => l.id === lotId)?.libelle ?? "Aucun lot sélectionné");
    }
    afficher(numero);
  }
  function soumettre(event: FormEvent<HTMLFormElement>) {
    if (etape < 4) { event.preventDefault(); changer(etape+1); return; }
    if (envoiBloque || !role || !valider(1) || !valider(2) || !valider(3)) { event.preventDefault(); return; }
  }
  // Décision du 20/11/2026 : la naissance d'un locataire est facultative (locataire déjà en place, bail signé ailleurs).
  const naissanceFacultative = role === "locataire";
  const nomsIdentite: Champ[] = personneMorale ? ["nom"] : naissanceFacultative ? ["nom","prenom"] : ["nom","prenom","date_naissance","commune_naissance"];
  const emailValide = valeurs.email.trim() !== "" && emailCorrect;
  const restants = [role ? 0 : 1, nomsIdentite.filter(n => !valeurs[n].trim()).length, ["address_line1","postal_code","city"].filter(n => !valeurs[n as Champ].trim()).length + (emailValide ? 0 : 1)];
  const Icone = ETAPES[etape].icone;
  function champ(nom: Champ, libelle: string, options: {type?: string; facultatif?: boolean; max?: number; autoComplete?: string; large?: boolean; aide?: string} = {}) {
    return <div className={`${styles.champ} ${options.large ? styles.large : ""}`}>
      <Label htmlFor={`p-${nom}`}>{libelle}{options.facultatif ? " (facultatif)" : " *"}</Label>
      <Input id={`p-${nom}`} name={nom} type={options.type ?? "text"} required={!options.facultatif} maxLength={options.max ?? 120} autoComplete={options.autoComplete}
        value={valeurs[nom]} onChange={e => {
          const valeur = e.currentTarget.value;
          const valide = e.currentTarget.validity.valid;
          setValeurs(v => ({...v,[nom]:valeur}));
          if (nom === "email") setEmailCorrect(valide);
        }} />
      {options.aide && <p>{options.aide}</p>}
    </div>;
  }
  if (etat.terminee && etat.personneCreee) {
    const href = `${base}/personnes/${etat.personneCreee.id}`;
    const proposee = pourBail ? { id: etat.personneCreee.id, role: pourBail } : null;
    // Sans contexte, une suite seulement proposée : le bail en préparation sans locataire, ou le premier bail du logement.
    const versBrouillon = !retourApresCreation && proposee && suiteBail?.type === "brouillon" ? suiteBail : null;
    const versLot = !retourApresCreation && proposee?.role === "locataire" && suiteBail?.type === "lot" ? suiteBail : null;
    const suiteProposee = Boolean(retourApresCreation || versBrouillon || versLot);
    return <section className={`${parcours.cadre} ${styles.creationReussie}`} aria-label="Fiche créée">
      <CheckCircle2 size={38} aria-hidden="true" /><h2>La fiche est créée</h2><p>{[valeurs.prenom,valeurs.nom].filter(Boolean).join(" ")}</p>
      {etat.avertissement && <p role="status" className="text-warning-soft-foreground">{etat.avertissement}</p>}
      {etat.succes && etat.succes!=="Fiche créée." && <p role="status">{etat.succes}</p>}
      {pieces.length>0 && <ul>{pieces.map(p=><li key={p.id}><strong>{p.titre}</strong><span>{etat.pieces?.[p.id]?.succes}</span>{etat.pieces?.[p.id]?.avertissement && <span className="text-warning-soft-foreground">{etat.pieces[p.id].avertissement}</span>}</li>)}</ul>}
      {retourApresCreation && <p role="status" data-retour-bail-auto>{aLire ? "Lisez ces informations, puis revenez au bail : la fiche y sera proposée." : "Retour au bail, la fiche proposée…"}</p>}
      {versLot && <p data-suite-lot>Vous préparez le bail de « {versLot.lot} » ? Le parcours s’ouvre avec cette fiche proposée comme locataire.</p>}
      <div className="flex flex-wrap gap-3">
        {retourApresCreation && <Link className="btn-or" href={retourApresCreation}>Revenir au bail{retourBail?.lot ? ` (${retourBail.lot})` : ""}</Link>}
        {versBrouillon && proposee && <Link className="btn-or" href={lienRetourBailApresPersonne(orgId, versBrouillon.bailId, ETAPE_PERSONNES_BAIL, proposee, racine)}>Utiliser cette fiche dans le bail en préparation{versBrouillon.lot ? ` (${versBrouillon.lot})` : ""}</Link>}
        {versLot && proposee && <FormulaireBailLot orgId={orgId} bienId={versLot.bienId} lotId={versLot.lotId} personneProposee={proposee} libelle="Préparer son bail" />}
        <Link className={suiteProposee ? "btn-secondaire" : "btn-or"} href={`${href}#pieces`}>Ouvrir la fiche</Link>{pieces.some(p=>p.mode==="demande") && <Link className="btn-secondaire" href={`${href}#acces-locataire`}>Inviter la personne</Link>}
      </div>
    </section>;
  }
  return <div ref={navigation} className={`assistant-location ${parcours.presentation} ${parcours.parcoursLot}`}>
    <StatutCopieLocale statut={statut} />
    {retourBail && <p className="mb-4 rounded-xl border border-border bg-card p-4 text-sm" data-retour-bail>
      Fiche pour le bail en préparation{retourBail.lot ? ` (${retourBail.lot})` : ""} : une fois créée, vous revenez à l’étape « {ETAPES_BAIL[retourBail.etape - 1]?.titre ?? "Personnes"} » du bail, la fiche proposée.{" "}
      <Link className="underline underline-offset-2" href={lienRetourBailApresPersonne(orgId, retourBail.bailId, retourBail.etape, null, racine)}>Revenir au bail sans créer de fiche</Link>
    </p>}
    {etat.creationIncertaine && (creationId
      ? <div>
        <p className="text-sm">L’enregistrement a été interrompu. Relancez l’envoi pour retrouver la fiche ou reprendre la saisie.</p>
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer py-3 font-semibold">En savoir plus</summary>
          <p role="alert" className="mb-4 rounded-xl bg-warning-soft p-4 text-sm">Un enregistrement a été interrompu. Vous pouvez relancer l’envoi : si la fiche a bien été créée, elle sera retrouvée et ne sera pas créée une seconde fois. Votre saisie et vos documents restent disponibles ici. <Link className="underline" href={`${base}/personnes`}>Voir les fiches</Link></p>
        </details>
      </div>
      : <p role="alert" className="mb-4 rounded-xl bg-warning-soft p-4 text-sm">Un enregistrement a été interrompu. Vérifiez la fiche dans la liste avant de recommencer. Votre saisie et vos documents restent disponibles ici. <Link className="underline" href={`${base}/personnes`}>Voir les fiches</Link></p>)}
    <NavigationParcours titre="Création d’une fiche" label="Étapes de la création d’une fiche" etape={etape} changer={changer} accessibles={role ? 5 : 1}
      etapes={ETAPES.map((e,i) => ({...e,...(i<3 ? {statut:restants[i] ? "incomplet" as const : "complet" as const, restant:restants[i]} : i===3 ? {statutLibelle: pieces.length ? `${pieces.length} préparé${pieces.length>1 ? "s" : ""}` : "Facultatif"} : {})}))} />
    {etat.succes && <p role="status" className="mb-4 text-sm text-success-soft-foreground">{etat.succes}</p>}
    {etat.avertissement && <p role="status" className="mb-4 text-sm text-warning-soft-foreground">{etat.avertissement}</p>}
    <form data-protection-saisie="locale" ref={formulaire} action={formAction} noValidate onSubmit={soumettre} onReset={e=>e.preventDefault()} className={`assistant-carte ${parcours.cadre} ${styles.formulaire}`}>
      <input type="hidden" name="role" value={role ?? ""} />
      {creationId && <input type="hidden" name="creation_id" value={creationId} />}
      {personneMorale && <input type="hidden" name="morale" value="on" />}
      {dansParcours && <input type="hidden" name="rester_dans_parcours" value="1" />}
      <header className={parcours.entete}><span className={parcours.icone}><Icone size={23} aria-hidden="true" /></span><div>{/* Le numéro d’étape ne se lit qu’une fois : « Étape 1 sur 5 », dans la navigation (lot D du visuel, 17/12). */}<h2 ref={titre} tabIndex={-1} data-titre-reprise>{ETAPES[etape].titre}</h2><p>{ETAPES[etape].detail}.</p></div>{role && <div className={parcours.resumeLot}><strong>{roles.find(r=>r.cle===role)?.libelle}</strong><p>{personneMorale ? valeurs.nom : [valeurs.prenom,valeurs.nom].filter(Boolean).join(" ")}</p></div>}</header>
      <div className={parcours.corps}>
        {(etape===1 || etape===2) && <LegendeChamps />}
        <div hidden={etape!==0}>
          <div className={styles.roles}>{roles.map(r=><button key={r.cle} type="button" disabled={enCours || Boolean(etat.personneCreee)} aria-pressed={role===r.cle} className={styles.role} onClick={()=>{setRole(r.cle); afficher(1);}}><span aria-hidden="true"><IconeTrait nom={r.icone} className="size-5" /></span><span><b>{r.libelle}</b><small>{r.sous}</small></span></button>)}</div>
          <p className={styles.note}>Une seule fiche par personne : les informations seront reprises lorsque vous la sélectionnerez dans un bail.</p>
        </div>
        {/* Ces panneaux restent montés pour conserver la saisie en revenant en arrière. */}
        <fieldset data-etape-personne="1" hidden={etape!==1} disabled={enCours || Boolean(etat.personneCreee)} className="min-w-0 space-y-5">
          <legend className="sr-only">Identité</legend>
          {estProprio && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={morale} onChange={e=>setMorale(e.target.checked)} />Personne morale (SCI, société…)</label>}
          {personneMorale && <label className="block space-y-1 text-sm">Type de société<select name="qualite" value={qualiteSociete} onChange={e => setQualiteSociete(e.target.value as BrouillonPersonne["qualiteSociete"])} className="min-h-11 w-full rounded-lg border border-border bg-background px-3"><option value="SCI">SCI</option><option value="SCI familiale">SCI familiale</option><option value="Personne morale">Autre société</option></select></label>}
          {personneMorale && estBailleurDirect && qualiteSociete !== "Personne morale" && <p className={styles.note}>Avant la signature électronique d’un bail de cette SCI, désignez son représentant légal ou une personne habilitée dans l’étape « Personnes » du bail.</p>}
          <div className={styles.grille}>
            {personneMorale && champ("siren", "SIREN", { facultatif:true, max:16, aide:"Les neuf chiffres qui identifient la société." })}
            {champ("nom",personneMorale ? "Raison sociale" : "Nom",{autoComplete:personneMorale ? "organization" : "family-name",large:personneMorale})}
            <fieldset hidden={personneMorale} disabled={personneMorale} className="contents">{champ("prenom","Prénom",{autoComplete:"given-name"})}{champ("date_naissance","Date de naissance",{type:"date",autoComplete:"bday",facultatif:naissanceFacultative})}{champ("commune_naissance","Commune de naissance",{facultatif:naissanceFacultative,aide:naissanceFacultative ? `Facultatif pour un locataire déjà en place. Si vous rédigez son contrat avec ${MARQUE.nom}, sa date et sa commune de naissance vous seront demandées.` : undefined})}</fieldset>
          </div>
        </fieldset>
        <fieldset data-etape-personne="2" hidden={etape!==2} disabled={enCours || Boolean(etat.personneCreee)} className="min-w-0 space-y-5">
          <legend className="sr-only">Coordonnées</legend>
          <div className={styles.grille}>
            {champ("email","Adresse e-mail",{type:"email",max:200,autoComplete:"email",aide:"Une adresse e-mail correspond à une seule fiche dans votre espace."})}
            {champ("telephone","Téléphone",{type:"tel",max:40,autoComplete:"tel",facultatif:true})}
            <div className={styles.large}><ChampAdresse id="p-address_line1" name="address_line1" required libelle="Adresse *" valeur={valeurs.address_line1} onChange={adresse => setValeurs(v => ({...v,address_line1:adresse}))} onChoix={adresse => setValeurs(v => ({...v,address_line1:adresse.name,postal_code:adresse.postcode,city:adresse.city}))} /></div>
            {champ("postal_code","Code postal",{max:12,autoComplete:"postal-code"})}
            {champ("city","Ville",{autoComplete:"address-level2"})}
          </div>
          <fieldset hidden={!estProprio} disabled={!estProprio} className={styles.champ}>
            <Label htmlFor="p-lot">{estBailleurDirect ? "Rattacher à un lot" : "Rattacher à un lot de l’agence"} (facultatif)</Label><ComboboxLot lots={lots} id="p-lot" name="lot_id" valeurInitiale={lotId} onChoix={setLotId} />
            <p>Le propriétaire devient détenteur du lot à 100 %. Les quotes-parts se règlent dans la fiche du lot.</p>
          </fieldset>
        </fieldset>
        <div hidden={etape!==3} data-etape-personne="3">
          <JustificatifsPersonne pieces={pieces} changer={setPieces} resultats={etat.pieces} enCours={enCours} peutDemander={!estProprio} />
        </div>
        <div hidden={etape!==4} className="space-y-5">
          <div className={styles.recap}>
            <section><header><h3>Identité</h3><button type="button" onClick={()=>changer(1)}><Pencil size={13} aria-hidden="true" />Modifier</button></header><dl>
              <div><dt>Rôle</dt><dd>{roles.find(r=>r.cle===role)?.libelle}</dd></div><div><dt>{personneMorale ? "Raison sociale" : "Nom et prénom"}</dt><dd>{personneMorale ? valeurs.nom : [valeurs.prenom,valeurs.nom].filter(Boolean).join(" ")}</dd></div>
              {personneMorale && <div><dt>Type de société</dt><dd>{qualiteSociete}{valeurs.siren && ` · SIREN ${valeurs.siren}`}</dd></div>}
              {!personneMorale && <div><dt>Naissance</dt><dd>{naissanceFacultative && !valeurs.date_naissance && !valeurs.commune_naissance.trim() ? "Non renseignée (facultatif)" : <>{valeurs.date_naissance ? formaterDate(valeurs.date_naissance) : "À compléter"} · {valeurs.commune_naissance}</>}</dd></div>}
            </dl></section>
            <section><header><h3>Coordonnées</h3><button type="button" onClick={()=>changer(2)}><Pencil size={13} aria-hidden="true" />Modifier</button></header><dl>
              <div><dt>E-mail</dt><dd>{valeurs.email}</dd></div><div><dt>Téléphone</dt><dd>{valeurs.telephone || "Non renseigné · Facultatif"}</dd></div><div><dt>Adresse</dt><dd>{valeurs.address_line1}<br />{valeurs.postal_code} {valeurs.city}</dd></div>
              {estProprio && <div><dt>Lot à rattacher</dt><dd>{lotResume}</dd></div>}
            </dl></section>
          </div>
          <section className={styles.resumeDocuments}>
            <header><h3>Justificatifs</h3><button type="button" disabled={enCours} onClick={()=>changer(3)}><Pencil size={13} aria-hidden="true" />Modifier</button></header>
            {pieces.length ? <ul>{pieces.map(p => <li key={p.id}><span><strong>{p.titre}</strong>{p.mode==="depot" && <small>{p.fichier?.name}</small>}</span><span className={styles.documentBadge} data-etat={etat.pieces?.[p.id]?.succes ? "recu" : p.mode}>{etat.pieces?.[p.id]?.succes ? "Enregistré" : p.mode==="depot" ? "À déposer" : "Demande à préparer"}</span></li>)}</ul> : <p>Aucun document pour le moment. Le dossier pourra être complété depuis la fiche.</p>}
            {pieces.some(p=>p.mode==="demande") && <p>Après création, invitez la personne à {MARQUE.nom} pour qu’elle retrouve les demandes dans son espace.</p>}
          </section>
          {!estProprio && <p className={parcours.creationNote}>{retourBail ? "Une fois la fiche créée, vous revenez au bail : elle y est proposée, à confirmer d’un clic." : role==="locataire" ? "Vous pourrez choisir cette personne comme locataire lors de la création du bail." : "Vous pourrez choisir ce garant dans le bail du locataire qu’il cautionne."}</p>}
        </div>
        {(etat.personneCreee ?? etat.ficheExistante) && <p className="mt-4 text-sm"><Link className="underline underline-offset-4" href={`${base}/personnes/${(etat.personneCreee ?? etat.ficheExistante)!.id}#pieces`}>Ouvrir la fiche déjà créée</Link></p>}
        {etat.erreur && <p role="alert" className="mt-4 text-sm text-destructive">{etat.erreur}</p>}
      </div>
      <div className={`assistant-pied ${parcours.pied}`}>
        {etape>0 && (!etat.personneCreee || etape>3) ? <Button type="button" variant="outline" disabled={enCours} onClick={()=>changer(etape-1)}><ArrowLeft size={16} aria-hidden="true" />Précédent</Button> : <span />}
        {etape>0 && (etape<4 ? <Button type="button" disabled={enCours} onClick={()=>changer(etape+1)}>Suivant<ArrowRight size={16} aria-hidden="true" /></Button> : <BoutonEnvoi disabled={envoiBloque} enCoursTexte="Enregistrement du dossier…">{etat.personneCreee ? "Reprendre les justificatifs" : "Créer la fiche"}</BoutonEnvoi>)}
      </div>
    </form>
  </div>;
}
