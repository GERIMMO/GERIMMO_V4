"use client";
import { natureLotDuBien, TYPES_LOT } from "@/lib/type-lot";
import { useActionStateSuivi } from "@/lib/suivi-enregistrement";

import Link from "next/link";
import { useRouter, unstable_rethrow } from "next/navigation";
import { champsBrouillonBien, sauverBrouillonBien, effacerBrouillonBien, type BrouillonBien } from "@/lib/brouillon-bien";
import { valeursDuFormulaire } from "@/lib/formulaires";
import { lireSuggestionsAdresse, urlRechercheAdresse, type SuggestionAdresse } from "@/lib/geocodage-adresses";

import styles from "@/components/presentation-parcours.module.css";
import { ArrowLeft, ArrowRight, Info, UserRoundCheck } from "lucide-react";
import { CadreParcours } from "@/components/parcours-location";
import { ETAPES_LOT } from "@/lib/parcours-lot";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { creerBien, modifierBien, type EtatParc } from "@/app/actions/parc";
import { TYPES_BIEN, TYPES_NON_DECOUPABLES } from "@/lib/parc";
import { BoutonEnvoi } from "@/components/ui/bouton-envoi";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LabelBail as Label } from "@/components/pastille-bail";
import { createClient } from "@/lib/supabase/client";
import { communeEvidente, nomCommuneNormalise, type CommuneReseau } from "@/lib/reseau";
import { AlerteSurfaceLogement } from "@/components/alerte-surface-logement";
import { MARQUE } from "@/lib/marque";
import { LegendeChamps } from "@/components/titre-ecran";
import { lireDecimal } from "@/lib/saisie-montant";
import { verifierAnneeConstruction, verifierSurface } from "@/lib/validation-fiches";

const CHAMPS_ADRESSE = ["address_line1", "postal_code", "city"] as const;
type ChampAdresse = (typeof CHAMPS_ADRESSE)[number];
type ControleBien = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const CHAMPS_REQUIS: Record<string, string> = {
  nom: "Le nom du bien est obligatoire.",
  reference_bien: "La référence du bien est obligatoire.",
  type: "Choisissez le type du bien.",
  annee_construction: "L’année de construction est obligatoire.",
  parties_communes: "Indiquez les parties communes ou saisissez « Néant ».",
  acces_tic: "Indiquez l’accès à internet, au téléphone et à la TV ou saisissez « Néant ».",
  nom_lot: "Le nom du lot est obligatoire.",
  surface_m2: "La surface habitable est obligatoire.",
  pieces: "Le nombre de pièces est obligatoire.",
};

function estChampAdresse(nom: string | undefined): nom is ChampAdresse {
  return nom === "address_line1" || nom === "postal_code" || nom === "city";
}

function verifierChampAdresse(champ: ChampAdresse, valeur: string): string | undefined {
  if (champ === "postal_code" && !/^\d{5}$/.test(valeur.trim())) return "Saisissez un code postal à cinq chiffres.";
  if (valeur.trim()) return undefined;
  return champ === "address_line1" ? "Saisissez l’adresse du bien." : "Saisissez la ville du bien.";
}

function verifierControleBien(controle: ControleBien): string | undefined {
  const nom = controle.dataset.validation ?? controle.name;
  const valeur = controle.value.trim();
  const validite = controle.validity;
  if (estChampAdresse(nom)) return verifierChampAdresse(nom, valeur);
  if (validite.badInput || validite.stepMismatch) {
    return nom === "annee_construction" ? "Saisissez une année de construction entière." : "Saisissez un nombre entier de pièces.";
  }
  if ((controle.required && !valeur) || validite.valueMissing) {
    return CHAMPS_REQUIS[nom] ?? "Ce champ est obligatoire.";
  }
  if (nom === "annee_construction") {
    const annee = lireDecimal(valeur);
    if ("erreur" in annee || !Number.isInteger(annee.valeur)) return "Saisissez une année de construction entière.";
    return verifierAnneeConstruction(annee.valeur, new Date().getFullYear()) ?? undefined;
  }
  if (nom === "pieces" && validite.rangeUnderflow) return "Le nombre de pièces doit être au moins égal à 1.";
  if (nom === "surface_m2") {
    if (!valeur && !controle.required) return undefined;
    if (/^-\d+(?:[.,]\d+)?$/.test(valeur)) return "La surface doit être positive.";
    const surface = lireDecimal(valeur);
    if ("erreur" in surface) return "Saisissez une surface en m², par exemple 42,5.";
    if (surface.valeur <= 0) return "La surface doit être positive.";
    return verifierSurface(surface.valeur, "La surface habitable") ?? undefined;
  }
  if (validite.tooLong && "maxLength" in controle) return `Saisissez au plus ${controle.maxLength} caractères.`;
  return validite.valid ? undefined : "Vérifiez la valeur de ce champ.";
}

function ErreurChampBien({ champ, erreur }: { champ: string; erreur?: string }) {
  return erreur && <p id={`${champ}-erreur`} role="alert" className="text-sm text-destructive">{erreur}</p>;
}

export type BienFormulaire = {
  id: string;
  nom: string;
  type: string;
  address_line1: string;
  address_line2: string | null;
  postal_code: string;
  city: string;
  annee_construction: number | null;
  copropriete: boolean;
  /** NULL = zone non vérifiée (audit 29/09) : jamais « non » par défaut. */
  zone_tendue: boolean | null;
  /** Commune INSEE confirmée (réseau d'artisans). */
  commune_insee?: string | null;
  parties_communes: string | null;
  acces_tic: string | null;
};

// Création (avec surface/pièces du lot unique) ou édition d'un bien existant.
export function FormulaireBien({
  orgId,
  bien,
  guide = false,
  libelleEnregistrer = "Enregistrer",
  champsVisibles,
  proprietaireAutomatique = false,
  cleCreation,
  cleBrouillon,
  brouillonInitial,
}: {
  orgId: string;
  bien?: BienFormulaire;
  guide?: boolean;
  libelleEnregistrer?: string;
  /** Réservé à la complétion du bail ; les valeurs masquées restent soumises. */
  champsVisibles?: string[];
  proprietaireAutomatique?: boolean;
  cleCreation?: string;
  cleBrouillon?: string;
  brouillonInitial?: BrouillonBien;
}) {
  const masquer = (champ: string) => Boolean(bien) && champsVisibles !== undefined && !champsVisibles.includes(champ);
  const router = useRouter();
  const [etapeCreation, setEtapeCreation] = useState<number>(brouillonInitial?.etape ?? 0);
  const [etatBrouillon, setEtatBrouillon] = useState<"attente" | "sauve" | "indisponible">(brouillonInitial ? "sauve" : "attente");
  const modifie = useRef(false);
  const confirme = useRef(false);
  const sauvegardeCourante = useRef<() => void>(() => {});
  const [creationId] = useState(cleCreation);
  const formulaire = useRef<HTMLFormElement>(null);
  const [restants, setRestants] = useState([7, 3]);
  function actualiserReperes() {
    requestAnimationFrame(() => {
      const formulaireActif = formulaire.current;
      if (!formulaireActif) return;
      setRestants([0, 1].map(etape => Array.from(formulaireActif.querySelectorAll<ControleBien>(
        `[data-etape-creation="${etape}"] :is(input, select, textarea)[required]`
      )).filter(champ => verifierControleBien(champ)).length));
    });
  }
  const groupeBien = useRef<HTMLDivElement>(null);
  const guideActif = guide && !bien;
  function changerEtape(i: number) {
    if (i === 1) {
      if (!verifierSaisie(groupeBien.current)) return;
      const nomBien = String(new FormData(formulaire.current ?? undefined).get("nom") ?? "").trim();
      setLotUnique(lot => lot.nom === undefined ? {...lot, nom: nomBien} : lot);
    }
    setEtapeCreation(i);
    if (guideActif) actualiserReperes();
    requestAnimationFrame(() => {
      document.getElementById("assistant-titre")?.focus({preventScroll:true});
      document.getElementById("assistant-lot-navigation")?.scrollIntoView({block:"start"});
    });
  }
  const actionLiee = bien
    ? modifierBien.bind(null, orgId, bien.id)
    : creerBien.bind(null, orgId);
  const [etat, action] = useActionStateSuivi<EtatParc, FormData>(async (precedent, contenu) => {
    if (bien) return actionLiee(precedent, contenu);
    try {
      if (cleBrouillon) { contenu.set("confirmation_creation", "1"); sauvegardeCourante.current(); }
      const resultat = await actionLiee(precedent, contenu);
      if (guideActif && estChampAdresse(resultat.champErreur)) setEtapeCreation(0);
      if (resultat.creationConfirmeeHref && cleBrouillon && creationId) {
        confirme.current = true;
        effacerBrouillonBien(cleBrouillon, creationId);
        router.push(resultat.creationConfirmeeHref);
      }
      return resultat;
    } catch (erreur) {
      // Une redirection réussie appartient à Next. Une réponse réseau perdue,
      // elle, laisse le formulaire et sa clé prêts pour la même demande.
      unstable_rethrow(erreur);
      return { erreur: "La réponse n’est pas arrivée. Vos saisies sont conservées. Réessayez : cette demande ne créera pas un deuxième bien.", valeurs: valeursDuFormulaire(contenu) };
    }
  }, {});
  const erreurRef = useRef<HTMLParagraphElement>(null);
  const champErreurAdresse = estChampAdresse(etat.champErreur) && !masquer(etat.champErreur) ? etat.champErreur : undefined;
  useEffect(() => {
    if (!etat.erreur) return;
    if (champErreurAdresse) {
      const focus = requestAnimationFrame(() => {
        const input = formulaire.current?.elements.namedItem(champErreurAdresse);
        if (!(input instanceof HTMLInputElement)) return;
        input.focus({ preventScroll: true });
        input.scrollIntoView({ block: "center" });
      });
      return () => cancelAnimationFrame(focus);
    }
    erreurRef.current?.focus({ preventScroll: true });
    erreurRef.current?.scrollIntoView({ block: "center" });
  }, [etat, champErreurAdresse]);

  // Identifiants tirés de useId() — jamais une chaîne en dur : la page peut
  // rendre deux fois le même formulaire, et des id identiques décrocheraient
  // les libellés de leurs champs.
  const idType = useId();
  const idAdresse = useId();
  const idCodePostal = useId();
  const idVille = useId();
  const idComplement = useId();
  const idLot = useId();

  // Autocomplétion d'adresse via la Base Adresse Nationale (retour recette S2) :
  // la sélection remplit la voie, le code postal et la ville
  const [adresse, setAdresse] = useState(bien?.address_line1 ?? brouillonInitial?.champs.address_line1 ?? "");
  const [codePostal, setCodePostal] = useState(bien?.postal_code ?? brouillonInitial?.champs.postal_code ?? "");
  const [ville, setVille] = useState(bien?.city ?? brouillonInitial?.champs.city ?? "");
  const [erreursSaisie, setErreursSaisie] = useState<Record<string, string>>({});
  const adresseSaisie = { address_line1: adresse, postal_code: codePostal, city: ville };
  const adresseInchangee = bien && CHAMPS_ADRESSE.every(champ => adresseSaisie[champ].trim() === (bien[champ] ?? "").trim());
  const adresseEnvoyee = CHAMPS_ADRESSE.every(champ => etat.valeurs?.[champ] === adresseSaisie[champ]);
  const [suggestions, setSuggestions] = useState<SuggestionAdresse[]>([]);
  const minuterieRecherche = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requeteAdresse = useRef<AbortController | null>(null);

  function verifierSaisie(conteneur: HTMLElement | null) {
    const champs = conteneur?.querySelectorAll<ControleBien>("input, select, textarea");
    const erreurs: Record<string, string> = {};
    let premierInvalide: ControleBien | undefined;
    for (const champ of champs ?? []) {
      if (!champ.willValidate || masquer(champ.name) || (adresseInchangee && estChampAdresse(champ.name))) continue;
      const erreur = verifierControleBien(champ);
      if (!erreur) continue;
      erreurs[champ.id] = erreur;
      premierInvalide ??= champ;
    }
    setErreursSaisie(erreurs);
    if (!premierInvalide) return true;
    const champ = premierInvalide;
    if (guideActif) setEtapeCreation(groupeBien.current?.contains(champ) ? 0 : 1);
    requestAnimationFrame(() => champ.focus());
    return false;
  }

  function erreurAdresse(champ: ChampAdresse, id: string) {
    return erreursSaisie[id] ?? (adresseEnvoyee && champErreurAdresse === champ ? etat.erreur : undefined);
  }

  function attributsErreur(id: string, aide?: string) {
    const erreur = erreursSaisie[id];
    return { "aria-invalid": Boolean(erreur), "aria-describedby": [erreur && `${id}-erreur`, aide].filter(Boolean).join(" ") || undefined };
  }

  function effacerErreurs(ids: string[]) {
    setErreursSaisie(erreurs => {
      if (!ids.some(id => erreurs[id])) return erreurs;
      const suivantes = { ...erreurs };
      for (const id of ids) delete suivantes[id];
      return suivantes;
    });
  }

  const erreurVoie = erreurAdresse("address_line1", idAdresse);
  const erreurCodePostal = erreurAdresse("postal_code", idCodePostal);
  const erreurVille = erreurAdresse("city", idVille);

  // Audit gestion du 29/09 : la commune du bien (réseau d'artisans) se choisit
  // dès la saisie, parmi les communes desservies par le code postal. Une seule
  // commune possible, ou une seule qui porte le nom saisi : elle est proposée
  // d'office. La base vérifie la cohérence (reseau_controler_commune_bien).
  const [communes, setCommunes] = useState<CommuneReseau[]>([]);
  const [commune, setCommune] = useState<string>(bien?.commune_insee ?? brouillonInitial?.champs.commune_insee ?? "");
  useEffect(() => {
    const cp = codePostal.trim();
    if (!/^\d{5}$/.test(cp)) return;
    let abandon = false;
    createClient()
      .from("reseau_communes")
      .select("code,nom,codes_postaux,departement")
      .contains("codes_postaux", [cp])
      .order("nom")
      .then(({ data }) => {
        if (abandon) return;
        setCommunes((data ?? []) as CommuneReseau[]);
      });
    return () => {
      abandon = true;
    };
  }, [codePostal]);
  const communesDuCodePostal = communes.filter(c => c.codes_postaux.includes(codePostal.trim()));
  const villeNormalisee = nomCommuneNormalise(ville);
  const communesCompatibles = communesDuCodePostal.filter(c => nomCommuneNormalise(c.nom) === villeNormalisee);
  const communeProposee = communeEvidente(communesCompatibles, ville);
  const communeRetenue = communesCompatibles.some((c) => c.code === commune)
    ? commune
    : communeProposee?.code ?? "";

  function annulerRechercheAdresse() {
    if (minuterieRecherche.current) clearTimeout(minuterieRecherche.current);
    requeteAdresse.current?.abort();
  }

  useEffect(() => annulerRechercheAdresse, []);

  const rechercherAdresse = (saisie: string) => {
    setAdresse(saisie);
    annulerRechercheAdresse();
    setSuggestions([]);
    if (saisie.trim().length < 4) return;
    minuterieRecherche.current = setTimeout(async () => {
      const controleur = new AbortController();
      requeteAdresse.current = controleur;
      try {
        const reponse = await fetch(urlRechercheAdresse(saisie), { signal: controleur.signal });
        if (!reponse.ok) return;
        const propositions = lireSuggestionsAdresse(await reponse.json());
        if (!controleur.signal.aborted) setSuggestions(propositions.filter(p =>
          /^\d{5}$/.test(p.postcode) && p.city && (p.type === "housenumber" || p.type === "street" || p.type === "locality")
        ));
      } catch {
        // La saisie complète reste possible et sera vérifiée par le serveur.
      }
    }, 300);
  };

  const choisirAdresse = (s: SuggestionAdresse) => {
    setAdresse(s.name);
    setCodePostal(s.postcode);
    setVille(s.city);
    setCommune("");
    effacerErreurs([idAdresse, idCodePostal, idVille]);
    annulerRechercheAdresse();
    setSuggestions([]);
    const champ = formulaire.current?.elements.namedItem("address_line1");
    if (champ instanceof HTMLInputElement) champ.focus({ preventScroll: true });
    if (guideActif) actualiserReperes();
  };

  // Questionnaire progressif : le type choisi commande la suite. Un appartement
  // ou un parking EST l'unité locative (un seul lot, pas de question) ; un
  // immeuble est multi-lots par nature ; les autres types peuvent l'être.
  const [type, setType] = useState(bien?.type ?? (brouillonInitial?.type && Object.hasOwn(TYPES_BIEN, brouillonInitial.type) ? brouillonInitial.type : "appartement"));
  const nonDecoupable = (TYPES_NON_DECOUPABLES as readonly string[]).includes(type);
  const [divise, setDivise] = useState(brouillonInitial?.divise ?? false);
  const multiLots = !nonDecoupable && (type === "immeuble" || divise);

  const [lots, setLots] = useState<{ nom: string; surface: string; pieces: string; type_lot?: string }[]>(brouillonInitial?.lots ?? [
    { nom: "", surface: "", pieces: "" },
  ]);
  const majLot = (i: number, champ: "nom" | "surface" | "pieces" | "type_lot", valeur: string) =>
    setLots((l) => l.map((x, j) => (j === i ? { ...x, [champ]: valeur } : x)));
  const [lotUnique, setLotUnique] = useState<{nom?: string; surface: string; pieces: string; type_lot?: string}>(brouillonInitial?.lotUnique ?? {surface: "", pieces: ""});
  const majLotUnique = (champ: "nom" | "surface" | "pieces" | "type_lot", valeur: string) =>
    setLotUnique(lot => ({ ...lot, [champ]: valeur }));
  const typeLotUnique = lotUnique.type_lot ?? natureLotDuBien(type);
  const ajouterLot = () => { modifie.current = true; setLots((l) => [...l, { nom: "", surface: "", pieces: "" }]); if (guideActif) actualiserReperes(); };

  function effacerErreursLots() {
    effacerErreurs([`${idLot}-unique-nom`, "lot-surface", "lot-pieces", ...lots.flatMap((_, i) => [`${idLot}-nom-${i}`, `${idLot}-surface-${i}`, `${idLot}-pieces-${i}`])]);
  }

  function retirerLot(i: number) {
    modifie.current = true;
    setLots(l => l.filter((_, j) => j !== i));
    effacerErreursLots();
    if (guideActif) actualiserReperes();
  }

  // Les deux saisies restent en mémoire si l’utilisateur change de type ou de découpage.
  const changerType = (nouveau: string) => {
    setType(nouveau);
    setDivise(false);
    effacerErreursLots();
    if (guideActif) actualiserReperes();
  };

  // La saisie React et les champs non contrôlés sont relus après chaque rendu.
  // pagehide garde aussi la toute dernière frappe lors de la fermeture.
  useEffect(() => {
    sauvegardeCourante.current = () => {
      if (!cleBrouillon || !creationId || !modifie.current || confirme.current || !formulaire.current) return;
      const ok = sauverBrouillonBien(cleBrouillon, {
        version: 1, enregistreLe: Date.now(), creationId, etape: etapeCreation === 1 ? 1 : 0,
        type, divise, lots, lotUnique, champs: champsBrouillonBien(new FormData(formulaire.current)),
      });
      setEtatBrouillon(ok ? "sauve" : "indisponible");
    };
    const frame = requestAnimationFrame(() => sauvegardeCourante.current());
    return () => cancelAnimationFrame(frame);
  }, [cleBrouillon, creationId, etapeCreation, type, divise, lots, lotUnique, adresse, codePostal, ville, commune]);
  useEffect(() => {
    const sauver = () => sauvegardeCourante.current();
    window.addEventListener("pagehide", sauver);
    return () => window.removeEventListener("pagehide", sauver);
  }, []);
  function saisieModifiee(event: FormEvent<HTMLFormElement>) {
    if (event.target instanceof HTMLElement && event.target.id) effacerErreurs([event.target.id]);
    modifie.current = true;
    requestAnimationFrame(() => sauvegardeCourante.current());
    if (guideActif) actualiserReperes();
  }

  const contenu = (
    <form data-saisie-confirmee data-protection-saisie={!bien ? "locale" : undefined} ref={formulaire} data-champs-cibles={bien && champsVisibles !== undefined || undefined}
      onReset={event => event.preventDefault()}
      onInputCapture={saisieModifiee}
      onChangeCapture={saisieModifiee}
      action={action} className={`saisie-bien space-y-6 ${guideActif ? styles.creation : ""}`} noValidate
      onSubmit={(e) => {
        // Entrée depuis la première étape fait avancer, sans créer prématurément.
        if (guideActif && etapeCreation === 0) { e.preventDefault(); changerEtape(1); return; }
        if (!verifierSaisie(e.currentTarget)) e.preventDefault();
      }}>
      {cleBrouillon && <p role="status" className={`rounded-lg border px-3 py-2 text-xs ${etatBrouillon === "indisponible" ? "border-warning/40 text-warning-foreground" : "border-primary/15 bg-primary/5 text-muted-foreground"}`}>
        {etatBrouillon === "indisponible" ? "La sauvegarde sur cet appareil est indisponible. Gardez cet onglet ouvert jusqu’à l’enregistrement." : etatBrouillon === "sauve" ? "Brouillon conservé sur cet appareil. Reprise disponible pendant 7 jours. Le lot sera enregistré avec le bouton de création." : "Votre saisie sera conservée sur cet appareil pendant 7 jours, pour ce compte."}
      </p>}
      {!bien && <input type="hidden" name="creation_id" value={creationId ?? ""} />}
      {etat.erreur && !champErreurAdresse && <p ref={erreurRef} role="alert" tabIndex={-1} className="scroll-mt-24 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{etat.erreur}</p>}
      {etat.repriseHref && <Link href={etat.repriseHref} className="btn-secondaire">Ouvrir le dossier déjà enregistré</Link>}
      {etat.doublonBien && <label className="flex items-center gap-2 text-sm"><input key={etat.doublonBien} type="checkbox" name="distinct_de" value={etat.doublonBien} />Je confirme qu’il s’agit d’un autre bien à gérer séparément.</label>}
      {guideActif && <input type="hidden" name="parcours" value="1" />}<LegendeChamps />
      <div data-bien-groupes data-etape-creation="0" ref={groupeBien} hidden={guideActif && etapeCreation !== 0} className="space-y-6">
      <div hidden={["nom", "type", "address_line1", "address_line2", "postal_code", "city", "commune_insee"].every(masquer)} data-bien-section="adresse" className="space-y-6">
      <div className="saisie-repere"><span>1</span><div><h2>Adresse et localisation</h2><p>Identifiez le bien et sa commune.</p></div></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div hidden={masquer("nom")} className="space-y-2">
          <Label htmlFor="bien-nom">{guideActif ? "Nom du bien *" : "Référence interne *"}</Label>
          {/* defaultValue={etat.valeurs?.…} : en erreur, le reset React retombe
              sur la saisie (recette 22/08 — mécanique commune, lib/formulaires.ts) */}
          <Input
            id="bien-nom"
            name="nom"
            data-validation={guideActif ? "nom" : "reference_bien"}
            required
            maxLength={120}
            {...attributsErreur("bien-nom")}
            defaultValue={etat.valeurs?.nom ?? brouillonInitial?.champs.nom ?? bien?.nom}
            placeholder="ex. 12 rue des Lilas"
          />
          <ErreurChampBien champ="bien-nom" erreur={erreursSaisie["bien-nom"]} />
        </div>
        <div hidden={masquer("type")} className="space-y-2">
          <Label htmlFor={idType}>Type{!bien && " *"}</Label>
          {bien ? (
            // Le type conditionne les diagnostics attendus : figé après création
            <Input id={idType} disabled value={TYPES_BIEN[bien.type] ?? bien.type} />
          ) : (
            <select
              id={idType}
              name="type"
              required
              {...attributsErreur(idType)}
              value={type}
              onChange={(e) => changerType(e.target.value)}
              className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm"
            >
              {Object.entries(TYPES_BIEN).map(([valeur, libelle]) => (
                <option key={valeur} value={valeur}>
                  {libelle}
                </option>
              ))}
            </select>
          )}
          <ErreurChampBien champ={idType} erreur={erreursSaisie[idType]} />
        </div>
      </div>

      <div hidden={masquer("address_line1")} className="relative space-y-2" onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        annulerRechercheAdresse();
        setSuggestions([]);
      }}>
        <Label htmlFor={idAdresse} champ="bien.address_line1" renseigne={adresse.trim() !== ""}>Adresse *</Label>
        <Input
          id={idAdresse}
          name="address_line1"
          required
          maxLength={200}
          value={adresse}
          aria-invalid={Boolean(erreurVoie)}
          aria-describedby={erreurVoie ? `${idAdresse}-erreur ${idAdresse}-aide` : `${idAdresse}-aide`}
          onChange={(e) => rechercherAdresse(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== "Escape") return;
            annulerRechercheAdresse();
            setSuggestions([]);
          }}
          // Lot E du visuel (15/12) : l'ancien exemple (« Adresse libre ou proposée — les suggestions… ») était coupé au téléphone.
          placeholder="Numéro et nom de la rue"
          autoComplete="off"
        />
        {suggestions.length > 0 && (
          <ul aria-label="Adresses proposées" className="absolute z-10 w-full rounded-md border border-border bg-background shadow-md">
            {suggestions.map((s) => (
              <li key={`${s.label}-${s.citycode ?? ""}`}>
                <button
                  type="button"
                  onClick={() => choisirAdresse(s)}
                  onMouseDown={(e) => e.preventDefault()}
                  className="w-full px-3 py-1.5 text-left text-sm hover:bg-accent"
                >
                  {s.label}
                </button>
              </li>
            ))}
          </ul>
        )}
        {erreurVoie && <p id={`${idAdresse}-erreur`} role="alert" className="text-sm text-destructive">{erreurVoie}</p>}
        <p id={`${idAdresse}-aide`} className="text-sm text-muted-foreground">Choisissez une suggestion IGN ou saisissez l’adresse complète pour la faire vérifier par la Base Adresse Nationale.</p>
      </div>
      <div hidden={masquer("address_line2")} className="space-y-2">
        <Label htmlFor={idComplement}>Complément d’adresse{guideActif && <span className="text-xs font-normal text-muted-foreground"> (facultatif)</span>}</Label>
        <Input
          id={idComplement}
          name="address_line2"
          maxLength={200}
          defaultValue={etat.valeurs?.address_line2 ?? brouillonInitial?.champs.address_line2 ?? bien?.address_line2 ?? ""}
          placeholder="Complément (facultatif)"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div hidden={masquer("postal_code")} className="space-y-2">
          <Label htmlFor={idCodePostal} champ="bien.postal_code" renseigne={codePostal.trim() !== ""}>Code postal *</Label>
          {/* inputMode et non type=number : un code postal garde son zéro initial
              (01000). Un bien est en France : cinq chiffres (audit du 13/10, PROP-02). */}
          <Input
            id={idCodePostal}
            name="postal_code"
            required
            maxLength={5}
            pattern="[0-9]{5}"
            inputMode="numeric"
            autoComplete="postal-code"
            value={codePostal}
            aria-invalid={Boolean(erreurCodePostal)}
            aria-describedby={erreurCodePostal ? `${idCodePostal}-erreur` : undefined}
            onInput={(e) => {
              setCodePostal(e.currentTarget.value);
              setCommune("");
            }}
          />
          {erreurCodePostal && <p id={`${idCodePostal}-erreur`} role="alert" className="text-sm text-destructive">{erreurCodePostal}</p>}
        </div>
        <div hidden={masquer("city")} className="space-y-2">
          <Label htmlFor={idVille} champ="bien.city" renseigne={ville.trim() !== ""}>Ville *</Label>
          <Input
            id={idVille}
            name="city"
            required
            maxLength={120}
            value={ville}
            aria-invalid={Boolean(erreurVille)}
            aria-describedby={erreurVille ? `${idVille}-erreur` : undefined}
            onChange={(e) => {
              setVille(e.target.value);
              setCommune("");
            }}
          />
          {erreurVille && <p id={`${idVille}-erreur`} role="alert" className="text-sm text-destructive">{erreurVille}</p>}
        </div>
      </div>
      {communesDuCodePostal.length > 0 && (
        <div hidden={masquer("commune_insee")} className="space-y-2">
          <Label htmlFor="bien-commune">Commune (réseau d’artisans){guideActif && <span className="text-xs font-normal text-muted-foreground"> (facultatif)</span>}</Label>
          <select
            id="bien-commune"
            name="commune_insee"
            value={communeRetenue}
            onChange={(e) => setCommune(e.target.value)}
            className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm"
          >
            <option value="">À confirmer plus tard</option>
            {communesDuCodePostal.map((c) => (
              <option key={c.code} value={c.code}>
                {c.nom} ({c.departement})
              </option>
            ))}
          </select>
          <p className="text-sm text-muted-foreground">
            Un code postal peut desservir plusieurs communes : choisissez celle
            de l’adresse. Elle permet de vérifier les métiers disponibles pour ce bien, selon les zones ouvertes par {MARQUE.nom}.
          </p>
        </div>
      )}

      </div>
      <div hidden={["annee_construction", "copropriete", "zone_tendue", "parties_communes", "acces_tic"].every(masquer)} data-bien-section="batiment" className="space-y-6">
      <div className="saisie-repere">{!guideActif && <span>2</span>}<div><h2>Caractéristiques du bâtiment</h2><p>Ces informations servent à préparer le dossier et ses documents.</p></div></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div hidden={masquer("annee_construction")} className="space-y-2">
          <Label htmlFor="bien-annee" champ="bien.annee_construction" renseigne={String(etat.valeurs?.annee_construction ?? brouillonInitial?.champs.annee_construction ?? bien?.annee_construction ?? "").trim() !== ""}>Année de construction *</Label>
          <Input
            id="bien-annee"
            name="annee_construction"
            type="number"
            min={1600}
            max={2100}
            required
            {...attributsErreur("bien-annee", "bien-annee-aide")}
            defaultValue={etat.valeurs?.annee_construction ?? brouillonInitial?.champs.annee_construction ?? bien?.annee_construction ?? ""}
          />
          <ErreurChampBien champ="bien-annee" erreur={erreursSaisie["bien-annee"]} />
          <p id="bien-annee-aide" className="text-sm text-muted-foreground">
            Elle déduit les diagnostics attendus (plomb avant 1949, amiante
            avant 1997…).
          </p>
        </div>
        <div hidden={masquer("copropriete")} className="flex items-center gap-2 pt-6">
          <input
            id="bien-copro"
            name="copropriete"
            type="checkbox"
            defaultChecked={etat.valeurs ? etat.valeurs.copropriete === "on" : brouillonInitial ? brouillonInitial.champs.copropriete === "on" : bien?.copropriete}
            className="size-4"
          />
          <Label htmlFor="bien-copro" className="min-h-11">En copropriété</Label>
        </div>
        {/* Audit gestion du 29/09 : trois réponses, dont « non vérifiée » —
            une case décochée valait « hors zone tendue » pour un bien que
            personne n'avait qualifié. */}
        <div hidden={masquer("zone_tendue")} className="space-y-1">
          <p className="text-sm font-medium">Zone tendue</p>
          {bien && bien.postal_code === codePostal.trim() && nomCommuneNormalise(bien.city) === nomCommuneNormalise(ville) && (
            <p className="text-sm">{bien.zone_tendue == null ? "À vérifier" : bien.zone_tendue ? "Oui" : "Non"}</p>
          )}
          <p className="text-sm text-muted-foreground">
            La zone est déterminée à partir de la commune lors de l’enregistrement.
          </p>
        </div>
      </div>

      {(
        // Repris tels quels dans la désignation du bail (parties communes et
        // accès aux technologies de l'information — art. 3 loi 89-462).
        // Le formulaire les demande dès la création pour éviter un bail incomplet.
        <div className="grid gap-4 sm:grid-cols-2">
          <div hidden={masquer("parties_communes")} className="space-y-2">
            <Label htmlFor="bien-parties-communes" champ="bien.parties_communes" renseigne={String(etat.valeurs?.parties_communes ?? brouillonInitial?.champs.parties_communes ?? bien?.parties_communes ?? "").trim() !== ""}>Parties communes *</Label>
            <Input
              id="bien-parties-communes"
              name="parties_communes"
              maxLength={300}
              required
              {...attributsErreur("bien-parties-communes")}
              defaultValue={etat.valeurs?.parties_communes ?? brouillonInitial?.champs.parties_communes ?? bien?.parties_communes ?? ""}
              // Une maison ou un parking n'en a pas (audit du 27/09) : la
              // clause du bail accepte « Néant », on le dit.
              placeholder="Hall, ascenseur… ou « Néant » (maison)"
            />
            <ErreurChampBien champ="bien-parties-communes" erreur={erreursSaisie["bien-parties-communes"]} />
          </div>
          <div hidden={masquer("acces_tic")} className="space-y-2">
            {/* « TIC » seul était du jargon (audit du 27/09). */}
            <Label htmlFor="bien-acces-tic" champ="bien.acces_tic" renseigne={String(etat.valeurs?.acces_tic ?? brouillonInitial?.champs.acces_tic ?? bien?.acces_tic ?? "").trim() !== ""}>Accès internet, téléphone, TV *</Label>
            <Input
              id="bien-acces-tic"
              name="acces_tic"
              maxLength={200}
              required
              {...attributsErreur("bien-acces-tic")}
              defaultValue={etat.valeurs?.acces_tic ?? brouillonInitial?.champs.acces_tic ?? bien?.acces_tic ?? ""}
              placeholder="Fibre optique, TNT… ou « Néant »"
            />
            <ErreurChampBien champ="bien-acces-tic" erreur={erreursSaisie["bien-acces-tic"]} />
          </div>
        </div>
      )}

      </div>
      </div>
      <div data-etape-creation="1" hidden={guideActif && etapeCreation !== 1}>
      {!bien && (
        <div data-lots-section className="space-y-6 border-t border-border pt-6">
          <div className="saisie-repere">
            <span>{guideActif ? 2 : 3}</span>
            <div>
              <h2>{multiLots ? "Les lots à gérer" : "Le lot à louer"}</h2>
              <p>Créez un lot par location indépendante, y compris pour une cave ou un parking loué séparément.</p>
              <p>Si la cave ou le parking est loué avec le logement, ajoutez-le dans « Locaux privatifs » sur la fiche du logement.</p>
            </div>
          </div>
          {/* Types divisibles hors immeuble : la question précède la suite */}
          {!nonDecoupable && type !== "immeuble" && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={divise}
                onChange={(e) => {
                  setDivise(e.target.checked);
                  effacerErreursLots();
                  if (guideActif) actualiserReperes();
                }}
                className="size-4"
              />
              Ce bien est divisé en plusieurs lots louables séparément
            </label>
          )}

          {multiLots ? (
            <div className="space-y-3">
              <div>
                <p className="text-sm font-medium">
                  {type === "immeuble" ? "Lots de l’immeuble" : "Lots du bien"}
                </p>
                <p className="text-sm text-muted-foreground">
                  Un bail porte toujours sur un lot. Une clé de répartition sera à
                  définir ensuite pour ventiler les charges communes.
                </p>
              </div>
              {lots.map((lot, i) => {
                const nature = lot.type_lot ?? natureLotDuBien(type);
                return (
                <div key={i} className={guideActif ? styles.lotLigne : "flex flex-wrap items-end gap-2"}>
                  <div className="space-y-1">
                    <Label htmlFor={`${idLot}-nom-${i}`} className="text-sm">
                      Nom du lot{guideActif && <span className="text-xs font-normal text-muted-foreground"> (facultatif)</span>}
                    </Label>
                    <Input
                      id={`${idLot}-nom-${i}`}
                      data-validation="nom_lot"
                      maxLength={200}
                      {...attributsErreur(`${idLot}-nom-${i}`)}
                      value={lot.nom}
                      onChange={(e) => majLot(i, "nom", e.target.value)}
                      placeholder={`Lot ${i + 1}`}
                      className="w-44"
                    />
                    <ErreurChampBien champ={`${idLot}-nom-${i}`} erreur={erreursSaisie[`${idLot}-nom-${i}`]} />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`${idLot}-nature-${i}`}>Type de lot</Label>
                    <select id={`${idLot}-nature-${i}`} value={nature} className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm" onChange={event => majLot(i, "type_lot", event.target.value)}>
                      {Object.entries(TYPES_LOT).map(([code, libelle]) => <option key={code} value={code}>{libelle}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`${idLot}-surface-${i}`} className="text-sm">
                      Surface (m²){nature === "logement" && " *"}
                    </Label>
                    <Input
                      id={`${idLot}-surface-${i}`}
                      data-validation="surface_m2"
                      value={lot.surface}
                      onChange={(e) => majLot(i, "surface", e.target.value)}
                      type="text"
                      inputMode="decimal"
                      required={nature === "logement"}
                      className="w-28"
                      {...attributsErreur(`${idLot}-surface-${i}`, `${idLot}-surface-aide-${i}`)}
                    />
                    <ErreurChampBien champ={`${idLot}-surface-${i}`} erreur={erreursSaisie[`${idLot}-surface-${i}`]} />
                    {nature === "logement" && <AlerteSurfaceLogement id={`${idLot}-surface-aide-${i}`} surface={lot.surface} typeBien="appartement" />}
                  </div>
                  {nature === "logement" && <div className="space-y-1">
                    <Label htmlFor={`${idLot}-pieces-${i}`} className="text-sm">
                      Pièces *
                    </Label>
                    <Input
                      id={`${idLot}-pieces-${i}`}
                      data-validation="pieces"
                      value={lot.pieces}
                      onChange={(e) => majLot(i, "pieces", e.target.value)}
                      type="number"
                      min={1}
                      required
                      className="w-20"
                      {...attributsErreur(`${idLot}-pieces-${i}`)}
                    />
                    <ErreurChampBien champ={`${idLot}-pieces-${i}`} erreur={erreursSaisie[`${idLot}-pieces-${i}`]} />
                  </div>}
                  {lots.length > 1 && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => retirerLot(i)}
                      className="btn-retirer"
                     variant="outline">
                      Retirer
                    </Button>
                  )}
                </div>
              ); })}
              <Button type="button" variant="outline" size="sm" onClick={ajouterLot}>
                + Ajouter un lot
              </Button>
              {/* Transmis à l'action : la liste complète des lots à créer */}
              <input type="hidden" name="lots" value={JSON.stringify(lots)} />
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor={`${idLot}-unique-nom`}>Nom du lot{guideActif && " *"}</Label>
                <Input id={`${idLot}-unique-nom`} data-validation="nom_lot" maxLength={200} required={guideActif}
                  {...attributsErreur(`${idLot}-unique-nom`)}
                  value={lotUnique.nom ?? ""} onChange={e => majLotUnique("nom", e.currentTarget.value)}
                  placeholder="Appartement, studio, maison…" />
                <ErreurChampBien champ={`${idLot}-unique-nom`} erreur={erreursSaisie[`${idLot}-unique-nom`]} />
                <p className="text-xs text-muted-foreground">Le nom affiché dans votre parc. Vous pouvez l’adapter ici.</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${idLot}-type-unique`}>Type de lot</Label>
                <select id={`${idLot}-type-unique`} value={typeLotUnique} className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm" onChange={event => majLotUnique("type_lot", event.target.value)}>
                  {Object.entries(TYPES_LOT).map(([code, libelle]) => <option key={code} value={code}>{libelle}</option>)}
                </select>
              </div>
              <input type="hidden" name="lots" value={JSON.stringify([lotUnique])} />
              <div className="space-y-2">
                <Label htmlFor="lot-surface">
                  Surface {nonDecoupable ? "" : "du lot unique "}(m²){typeLotUnique === "logement" && " *"}
                </Label>
                <Input
                  id="lot-surface"
                  name="surface_m2"
                  type="text"
                  inputMode="decimal"
                  required={typeLotUnique === "logement"}
                  value={lotUnique.surface}
                  onChange={e => majLotUnique("surface", e.currentTarget.value)}
                  {...attributsErreur("lot-surface", `${idLot}-surface-aide`)}
                />
                <ErreurChampBien champ="lot-surface" erreur={erreursSaisie["lot-surface"]} />
                {typeLotUnique === "logement" && <AlerteSurfaceLogement id={`${idLot}-surface-aide`} surface={lotUnique.surface} typeBien="appartement" />}
              </div>
              {typeLotUnique === "logement" && <div className="space-y-2">
                <Label htmlFor="lot-pieces">Nombre de pièces *</Label>
                <Input id="lot-pieces" name="pieces" type="number" min={1} required {...attributsErreur("lot-pieces")} value={lotUnique.pieces} onChange={e => majLotUnique("pieces", e.currentTarget.value)} />
                <ErreurChampBien champ="lot-pieces" erreur={erreursSaisie["lot-pieces"]} />
              </div>}
            </div>
          )}
        </div>
      )}

      </div>
      {guideActif && etapeCreation === 1 && <div className={styles.creationNote}>{proprietaireAutomatique ? <UserRoundCheck size={17} aria-hidden="true"/> : <Info size={17} aria-hidden="true"/>}<p>{proprietaireAutomatique ? "Vous serez automatiquement rattaché comme propriétaire. Vous pourrez ensuite ajuster les propriétaires et les quotes-parts." : "Après l’enregistrement, complétez les propriétaires, les pièces, les équipements et les diagnostics du logement."}</p></div>}
      {etat.succes && (
        <p role="status" className="text-sm text-success-soft-foreground">{etat.succes}</p>
      )}
      <div className={guideActif ? `assistant-pied ${styles.pied}` : "assistant-pied"}>
      {guideActif ? etapeCreation === 1 ? <Button type="button" variant="outline" onClick={() => changerEtape(0)}><ArrowLeft size={16} aria-hidden="true"/>Précédent</Button> : <span/> : null}
      {guideActif && etapeCreation === 0 ? <Button type="button" onClick={() => changerEtape(1)}>Suivant<ArrowRight size={16} aria-hidden="true"/></Button> : <BoutonEnvoi enCoursTexte="Enregistrement…">
        {bien ? libelleEnregistrer : guideActif ? multiLots && lots.length > 1 ? `Créer les ${lots.length} lots` : "Créer le lot et continuer" : multiLots ? `Créer le bien et ses ${lots.length} lots` : "Créer le bien et son lot unique"}
        {guideActif && <ArrowRight size={16} aria-hidden="true"/>}
      </BoutonEnvoi>}
      </div>
    </form>
  );
  return guideActif ? <CadreParcours etape={etapeCreation} changer={changerEtape} accessibles={2}
    etapes={ETAPES_LOT.map((e,i) => ({...e, ...(i<2 ? {statut:restants[i] ? "incomplet" as const : "complet" as const, restant:restants[i]} : {statutLibelle:"Après création du lot"})}))}
    resume={<><strong>{TYPES_BIEN[type] ?? type}</strong><p>{adresse || "Adresse à renseigner"}{(codePostal || ville) && ` · ${codePostal} ${ville}`}</p></>}>
    {contenu}
  </CadreParcours> : contenu;
}
