"use client";

import { useContext, useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { House, Users, ShieldCheck, Plus, Pencil, X, Check } from "lucide-react";
import { choisirPersonneBail, creerPersonneBail, modifierPersonneBail, retirerPersonneBail, type EtatPersonnesBail } from "@/app/actions/personnes-bail";
import { useActionFormulaire } from "@/lib/use-action-formulaire";
import { SuiviEnregistrement } from "@/lib/suivi-enregistrement";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LabelBail as Label, PastilleBail, ProfilBailACompleter } from "@/components/pastille-bail";
import { QUALITES_BAILLEUR, estBailleurSociete, estPersonnePhysique } from "@/lib/qualite-bailleur";
import { formaterDate } from "@/lib/ged";
import { correspond } from "@/lib/roles-personnes";
import { nouvelleCleEnvoi } from "@/lib/cle-envoi";
import { enregistrerLocatairesEpouxPacs, type EtatBail } from "@/app/actions/baux";
import { AIDE_CASE_EPOUX_PACS, LIBELLE_CASE_EPOUX_PACS, NOTE_TROISIEME_EPOUX_PACS } from "@/lib/solidarite-colocation";
import { choixPourPersonneProposee, type RolePersonneBail } from "@/lib/retour-bail-personne";
import { AvertissementLocataireMineur } from "./avertissement-locataire-mineur";

export type PersonneBail = {
  id: string; nom: string; prenom: string | null; email: string | null; telephone: string | null;
  date_naissance: string | null; commune_naissance: string | null;
  address_line1: string | null; postal_code: string | null; city: string | null;
  qualite: string | null; siren?: string | null; archived_at: string | null;
};
export type DetentionBail = { id: string; person_id: string; quote_part: number; date_debut: string };
export type ParticipantBail = { id: string; person_id: string; role: string; garant_de: string | null };
type Role = "principal" | "colocataire" | "garant";
const nom = (p: PersonneBail) => [p.prenom, p.nom].filter(Boolean).join(" ");
const selectClasse = "min-h-11 w-full rounded-lg border border-input bg-card px-3 text-sm";
function Retour({ etat }: { etat: EtatPersonnesBail }) {
  return <>{etat.erreur && <p role="alert" className="text-sm text-destructive">{etat.erreur}</p>}{etat.succes && <p role="status" className="text-sm text-success-soft-foreground">{etat.succes}</p>}{etat.avertissement && <p role="status" className="text-sm text-warning-soft-foreground">{etat.avertissement}</p>}</>;
}
function ResumePersonne({ personne: p, badge, actions, locataire = false }: { personne: PersonneBail; badge?: string; actions?: ReactNode; locataire?: boolean }) {
  const adresse = [p.address_line1, [p.postal_code, p.city].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  return <div className="bail-personne-resume">
    <span className="bail-personne-avatar" aria-hidden="true">{[p.prenom?.[0], p.nom[0]].filter(Boolean).join("")}</span>
    <div className="min-w-0 flex-1">
      <div className="flex flex-wrap items-center gap-2"><strong>{nom(p)}</strong>{badge && <span className="puce puce-grise">{badge}</span>}</div>
      <p className="mt-1 break-words text-sm text-muted-foreground">{[p.email, p.telephone].filter(Boolean).join(" · ") || "Coordonnées à compléter"}</p>
      <p className="mt-1 break-words text-xs text-muted-foreground">{adresse || "Adresse à compléter"}</p>
      {p.prenom && <p className="mt-1 text-xs text-muted-foreground">Naissance : {p.date_naissance ? formaterDate(p.date_naissance) : "date à compléter"}{p.commune_naissance ? ` · ${p.commune_naissance}` : " · commune à compléter"}</p>}
      {p.archived_at && <p className="mt-1 text-xs text-destructive">Fiche archivée : choisissez une personne active.</p>}
      {locataire && <AvertissementLocataireMineur nom={nom(p)} dateNaissance={p.date_naissance} qualite={p.qualite} />}
    </div>
    {actions && <div className="flex shrink-0 flex-wrap gap-1">{actions}</div>}
  </div>;
}

/** Une adresse déjà connue, proposée à la création d'une fiche : reprise seulement sur un choix explicite. */
type AdresseProposee = { titre: string; reprise: string; address_line1: string | null; postal_code: string | null; city: string | null };
export type AdresseLogementBail = { address_line1: string; postal_code: string; city: string };
const adresseDeLaFiche = (p: PersonneBail): AdresseProposee => ({ titre: `Adresse de ${nom(p)}`, reprise: `Adresse reprise de la fiche de ${nom(p)}. Elle reste modifiable.`, address_line1: p.address_line1, postal_code: p.postal_code, city: p.city });
// Audit du 01/12/2026 : l'adresse du logement est déjà saisie avec le bien ; pour un locataire déjà en place (bail commencé),
// c'est la sienne. Jamais reprise d'office : un nouveau locataire habite encore ailleurs.
const adresseDuLogement = (a: AdresseLogementBail): AdresseProposee => ({ titre: "Adresse du logement loué", reprise: "Adresse du logement reprise : le locataire y habite déjà. Elle reste modifiable.", ...a });
/** Colocataire : l'adresse du locataire principal, à défaut celle du logement ; locataire principal d'un bail déjà
 * commencé : celle du logement. Un garant habite ailleurs : rien n'est proposé. */
function adresseProposee(role: Role, principal: PersonneBail | undefined, logement: AdresseLogementBail | null | undefined): AdresseProposee | undefined {
  if (role === "colocataire" && principal) return adresseDeLaFiche(principal);
  return role !== "garant" && logement ? adresseDuLogement(logement) : undefined;
}

function EditerPersonne({ orgId, bailId, personne, proprietaire, garant = false, existantes = [], adresseSource, emailInitial = "", creationComplete, reutiliser, enregistrer, annuler }: {
  orgId: string; bailId: string; personne?: PersonneBail; proprietaire: boolean; garant?: boolean;
  existantes?: PersonneBail[]; adresseSource?: AdresseProposee; emailInitial?: string; reutiliser?: (p: PersonneBail) => void;
  /** Lien vers la création complète dans « Personnes » (justificatifs), qui revient à ce bail. */
  creationComplete?: string;
  enregistrer: (p: PersonneBail, avertissement?: string) => void; annuler: () => void;
}) {
  const id = `personne-bail-${personne?.id ?? "nouvelle"}`;
  const [morale, setMorale] = useState(personne ? !estPersonnePhysique(personne.qualite, personne.prenom) : false);
  const [qualite, setQualite] = useState(personne?.qualite ?? (morale ? "Personne morale" : "Personne physique"));
  const [creationId] = useState(nouvelleCleEnvoi);
  const [valeurs, setValeurs] = useState<Record<string,string>>(() => Object.fromEntries(
    ["nom","prenom","siren","email","telephone","date_naissance","commune_naissance","address_line1","postal_code","city"]
      .map(champ => [champ, personne?.[champ as keyof PersonneBail] ?? (champ === "email" ? emailInitial : "")]),
  ));
  const [adresseReprise, setAdresseReprise] = useState(false);
  const naissanceFacultative = !proprietaire && !garant;
  const personnesConnues = !personne && valeurs.email.trim() ? existantes.filter(p => !p.archived_at && p.email?.trim().toLowerCase() === valeurs.email.trim().toLowerCase()) : [];
  const peutReprendreAdresse = !personne && adresseSource?.address_line1?.trim() && adresseSource.postal_code?.trim() && adresseSource.city?.trim();
  const { etat, enCours, soumettre } = useActionFormulaire<EtatPersonnesBail>(async (precedent, donnees) => {
    const retour = personne ? await modifierPersonneBail(orgId, bailId, personne.id, precedent, donnees) : await creerPersonneBail(orgId, bailId, precedent, donnees);
    const personId = personne?.id ?? retour.personneCreee?.id;
    if (retour.succes && personId) {
      const valeur = (champ: string) => String(donnees.get(champ) ?? "").trim() || null;
      enregistrer({ id: personId, nom: valeur("nom")!, prenom: morale ? null : valeur("prenom"), email: valeur("email"), telephone: valeur("telephone"),
        date_naissance: morale ? null : valeur("date_naissance"), commune_naissance: morale ? null : valeur("commune_naissance"), address_line1: valeur("address_line1"),
        postal_code: valeur("postal_code"), city: valeur("city"), qualite: valeur("qualite") ?? (morale ? "Personne morale" : "Personne physique"),
        siren: valeur("siren"), archived_at: null }, retour.avertissement);
    }
    return retour;
  });
  const champs = [
    { name: "nom", label: morale ? "Raison sociale" : "Nom", required: true, max: 120 },
    ...(!morale ? [{ name: "prenom", label: "Prénom", required: true, max: 120 }] : []),
    ...(estBailleurSociete(qualite) || personne?.siren ? [{ name: "siren", label: "SIREN (facultatif)", max: 16 }] : []),
    { name: "email", label: "Adresse e-mail", required: true, type: "email", max: 200 },
    { name: "telephone", label: "Téléphone (facultatif)", type: "tel", max: 40 },
    // Décision du 20/11/2026 : la naissance d'un LOCATAIRE est facultative sur sa fiche (locataire déjà en place) ; la
    // pastille du champ dit toujours ce que le contrat rédigé par Gerimmo attend. Une valeur déjà enregistrée ne s'efface pas.
    ...(!morale ? [
      { name: "date_naissance", label: "Date de naissance", required: !naissanceFacultative || Boolean(personne?.date_naissance), type: "date" },
      { name: "commune_naissance", label: "Commune de naissance", required: !naissanceFacultative || Boolean(personne?.commune_naissance), max: 120 },
    ] : []),
    { name: "address_line1", label: "Adresse", required: true, max: 200 },
    { name: "postal_code", label: "Code postal", required: true, max: 12 },
    { name: "city", label: "Ville", required: true, max: 120 },
  ];
  return <form data-saisie-confirmee onSubmit={soumettre} className="bail-personne-formulaire space-y-4">
    <p className="font-semibold">{personne ? `Compléter la fiche de ${nom(personne)}` : "Créer une personne"}</p>
    {!personne && <input type="hidden" name="creation_id" value={creationId} />}
    {!personne && <input type="hidden" name="usage_bail" value={proprietaire ? "proprietaire" : garant ? "garant" : "locataire"} />}
    {!personne && emailInitial && <p className="text-sm text-muted-foreground">Adresse e-mail reprise de votre recherche.</p>}
    {!personne && creationComplete && <p className="text-xs text-muted-foreground" data-creation-complete>Vous voulez joindre ses justificatifs dès maintenant ? <a className="underline underline-offset-2" href={creationComplete}>Créer sa fiche complète dans « Personnes »</a> : vous reviendrez ensuite à cette étape, la fiche proposée.</p>}
    {personnesConnues.length > 0 && reutiliser && <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3">
      <p className="text-sm font-medium">Cette adresse e-mail figure déjà dans votre annuaire.</p>
      {personnesConnues.map(p => <ResumePersonne key={p.id} personne={p} actions={<Button type="button" variant="outline" onClick={() => reutiliser(p)}>Réutiliser cette fiche</Button>} />)}
      <p className="text-xs text-muted-foreground">Son identité et ses coordonnées seront reprises dans ce bail.</p>
    </div>}
    {personne && proprietaire && <div className="space-y-1.5"><Label htmlFor={`${id}-qualite`} champ="proprietaire.qualite" renseigne={Boolean(personne.qualite)}>Qualité du propriétaire *</Label><select id={`${id}-qualite`} name="qualite" className={selectClasse} required value={qualite} onChange={e => {
      setQualite(e.target.value);
      setMorale(!estPersonnePhysique(e.target.value));
    }}>{QUALITES_BAILLEUR.map(q => <option key={q}>{q}</option>)}</select></div>}
    {!personne && proprietaire && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={morale} onChange={e => setMorale(e.target.checked)} />Il s’agit d’une société</label>}
    {morale && <input type="hidden" name="morale" value="on" />}
    {peutReprendreAdresse && adresseSource && <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
      <p className="text-sm"><strong>{adresseSource.titre}</strong><br />{adresseSource.address_line1}, {adresseSource.postal_code} {adresseSource.city}</p>
      <Button type="button" variant="outline" onClick={() => {
        setValeurs(v => ({ ...v, address_line1: adresseSource.address_line1!, postal_code: adresseSource.postal_code!, city: adresseSource.city! }));
        setAdresseReprise(true);
      }}>Utiliser cette adresse</Button>
      {adresseReprise && <p role="status" className="text-xs text-muted-foreground">{adresseSource.reprise}</p>}
    </div>}
    <div className="grid gap-3 sm:grid-cols-2">{champs.map(c => <div key={c.name} className={c.name === "address_line1" ? "space-y-1.5 sm:col-span-2" : "space-y-1.5"}>
      <Label htmlFor={`${id}-${c.name}`} champ={`${proprietaire ? "proprietaire" : garant ? "garant" : "locataire"}.${c.name}`} renseigne={Boolean(personne?.[c.name as keyof PersonneBail])}>{c.label}{c.required ? " *" : ""}</Label>
      <Input id={`${id}-${c.name}`} name={c.name} required={c.required} type={c.type ?? "text"} maxLength={c.max}
        value={valeurs[c.name] ?? ""} onChange={e => { const valeur = e.target.value; setValeurs(v => ({ ...v, [c.name]: valeur })); }} />
    </div>)}
      {!(personne && proprietaire) && <input type="hidden" name="qualite" value={personne?.qualite ?? (morale ? "Personne morale" : "Personne physique")} />}
    </div>
    <p className="text-xs text-muted-foreground">* Informations nécessaires au dossier. La fiche est aussi disponible dans « Personnes ».</p>
    <Retour etat={etat} />
    <div className="flex flex-wrap gap-2"><Button type="submit" disabled={enCours || personnesConnues.length > 0}>{enCours ? "Enregistrement…" : personne ? "Enregistrer la fiche" : "Créer cette personne"}</Button><Button type="button" variant="ghost" disabled={enCours} onClick={annuler}>Annuler</Button></div>
  </form>;
}

function ChoisirPersonne({ orgId, bailId, role, personnes, principalId, couvrables, adresseLogement, creationComplete, selectionInitiale, enregistrerLocal, choisir, fermer }: {
  orgId: string; bailId: string; role: Role; personnes: PersonneBail[]; principalId: string | null; couvrables: PersonneBail[];
  adresseLogement?: AdresseLogementBail | null; creationComplete?: string;
  /** Fiche créée dans « Personnes » depuis ce bail : présélectionnée, à confirmer d'un clic. */
  selectionInitiale?: string;
  enregistrerLocal: (p: PersonneBail) => void; choisir: (p: PersonneBail) => void; fermer: () => void;
}) {
  const [selection, setSelection] = useState(selectionInitiale ?? "");
  const [recherche, setRecherche] = useState("");
  const [nouvelle, setNouvelle] = useState(personnes.length === 0);
  const [creee, setCreee] = useState<PersonneBail | null>(null);
  const [avertissement, setAvertissement] = useState<string>();
  const personne = personnes.find(p => p.id === selection) ?? (creee?.id === selection ? creee : null);
  const libelle = role === "garant" ? "garant" : "locataire";
  const { etat, enCours, soumettre } = useActionFormulaire<EtatPersonnesBail>(async (precedent, donnees) => {
    if (!personne) return { erreur: "Choisissez une personne." };
    const retour = await choisirPersonneBail(orgId, bailId, precedent, donnees);
    if (retour.succes) choisir(personne);
    return retour;
  });
  const selectionnerFiche = (p: PersonneBail, message?: string) => {
    setAvertissement(message); enregistrerLocal(p); setCreee(p); setSelection(p.id); setNouvelle(false);
  };
  if (nouvelle) return <EditerPersonne orgId={orgId} bailId={bailId} proprietaire={false} garant={role === "garant"}
    existantes={personnes} reutiliser={selectionnerFiche} enregistrer={selectionnerFiche}
    emailInitial={/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recherche.trim()) ? recherche.trim() : ""}
    adresseSource={adresseProposee(role, couvrables.find(p => p.id === principalId), adresseLogement)} creationComplete={creationComplete}
    annuler={() => personnes.length === 0 ? fermer() : setNouvelle(false)} />;
  const choix = creee && !personnes.some(p => p.id === creee.id) ? [...personnes, creee] : personnes;
  const resultats = choix.filter(p => p.id === selection || correspond(recherche, p.nom, p.prenom, p.email, p.telephone));
  return <form data-saisie-confirmee onSubmit={soumettre} className="bail-personne-formulaire space-y-3">
    <input type="hidden" name="role" value={role} /><input type="hidden" name="principal_attendu" value={principalId ?? ""} />
    <div className="space-y-1.5"><Label htmlFor={`recherche-bail-${role}`}>Rechercher une personne</Label><Input id={`recherche-bail-${role}`} type="search" autoComplete="off" value={recherche} onChange={e => { setRecherche(e.target.value); setSelection(""); }} placeholder="Nom, e-mail ou téléphone" /></div>
    <div className="flex flex-wrap items-end gap-2"><div className="min-w-0 flex-1 basis-60 space-y-1.5">
      <Label htmlFor={`choix-bail-${role}`}>Choisir un {libelle} enregistré</Label>
      <select className={selectClasse} id={`choix-bail-${role}`} name="person_id" value={selection} onChange={e => setSelection(e.target.value)} required>
        <option value="">Choisir dans mes personnes</option>{resultats.map(p => <option key={p.id} value={p.id}>{nom(p)}{p.email ? ` — ${p.email}` : ""}</option>)}
      </select></div><Button type="button" variant="outline" onClick={() => setNouvelle(true)}><Plus size={15} />Créer une personne</Button>
    </div>
    {choix.length === 0 && <p className="text-sm text-muted-foreground">Aucune personne disponible. Créez sa fiche ici pour l’utiliser dans ce bail.</p>}
    {choix.length > 0 && recherche.trim() && <p role="status" className="text-xs text-muted-foreground">{resultats.length ? `${resultats.length} fiche${resultats.length > 1 ? "s" : ""} trouvée${resultats.length > 1 ? "s" : ""}.` : "Aucune fiche ne correspond à cette recherche."}</p>}
    {avertissement && <p role="status" className="text-sm text-warning-soft-foreground">{avertissement}</p>}
    {personne && selectionInitiale === personne.id && <p role="status" className="text-sm text-success-soft-foreground" data-personne-proposee>Fiche créée dans « Personnes » : vérifiez-la, puis confirmez.</p>}
    {personne && <><ResumePersonne personne={personne} badge="Fiche existante" locataire={role !== "garant"} /><p className="text-xs text-muted-foreground">Identité et coordonnées reprises de votre annuaire.</p></>}
    {role === "garant" && <div className="space-y-1.5"><Label htmlFor="garant-couvre">Ce garant couvre</Label><select id="garant-couvre" name="garant_de" required className={selectClasse} defaultValue={couvrables.length === 1 ? couvrables[0].id : ""}><option value="">Choisir le locataire</option>{couvrables.map(p => <option key={p.id} value={p.id}>{nom(p)}</option>)}</select><p className="text-xs text-muted-foreground">{couvrables.length === 1 ? "Le seul locataire du bail est présélectionné." : "Plusieurs locataires : choisissez la personne couverte."}</p></div>}
    <Retour etat={etat} /><div className="flex flex-wrap gap-2"><Button type="submit" disabled={enCours || !personne}>{enCours ? "Enregistrement…" : role === "principal" ? "Utiliser ce locataire" : `Ajouter ce ${libelle}`}</Button><Button type="button" variant="ghost" disabled={enCours} onClick={fermer}>Annuler</Button></div>
  </form>;
}

// Case « mariés ou pacsés » (décision du dirigeant du 24/11/2026) : proposée dès que le bail commun compte deux locataires.
// Le serveur refuse de la cocher si le bail n'en compte pas exactement deux (enregistrerLocatairesEpouxPacs).
function CaseEpouxPacs({ orgId, bailId, coche, nombre, actualiser }: { orgId: string; bailId: string; coche: boolean; nombre: number; actualiser: () => void }) {
  const { etat, enCours, soumettre } = useActionFormulaire<EtatBail>(async (precedent, donnees) => {
    const retour = await enregistrerLocatairesEpouxPacs(orgId, bailId, precedent, donnees);
    if (retour.succes) actualiser();
    return retour;
  });
  return <form data-saisie-confirmee data-case-epoux-pacs onSubmit={soumettre} className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="locataires_epoux_pacses" defaultChecked={coche} className="mt-1" />{LIBELLE_CASE_EPOUX_PACS}</label>
    <p className="text-xs text-muted-foreground">{AIDE_CASE_EPOUX_PACS}</p>
    {nombre > 2 && <p className="text-xs text-muted-foreground">Ce bail compte {nombre} locataires : la case ne vaut que pour deux personnes.</p>}
    <Retour etat={etat} />
    <Button type="submit" variant="outline" size="sm" disabled={enCours}>{enCours ? "Enregistrement…" : "Enregistrer ce choix"}</Button>
  </form>;
}

export function PersonnesBail({ orgId, bailId, personnes, detentions, participants, principalId, personneConnecteeId, colocation, epouxPacs = false, proprietairesHref, conseils = null, proposee = null, adresseLogement = null, creationHrefs }: {
  orgId: string; bailId: string; personnes: PersonneBail[]; detentions: DetentionBail[]; participants: ParticipantBail[];
  principalId: string | null; personneConnecteeId: string | null; colocation: boolean; proprietairesHref: string;
  /** Case « mariés ou pacsés » enregistrée au bail. */
  epouxPacs?: boolean;
  /** Les conseils pour choisir son locataire, déjà rendus côté serveur : posés sous le titre de la section, avant le choix. */
  conseils?: ReactNode;
  /** Fiche créée dans « Personnes » depuis ce bail (retour `?personne=…&role=…`) : son choix s'ouvre, présélectionné. */
  proposee?: { id: string; role: RolePersonneBail } | null;
  /** Adresse du logement, proposée pour un locataire déjà en place (bail commencé). */
  adresseLogement?: AdresseLogementBail | null;
  /** Création complète dans « Personnes » (justificatifs), avec retour à cette étape. */
  creationHrefs?: Record<RolePersonneBail, string>;
}) {
  const router = useRouter();
  const notifier = useContext(SuiviEnregistrement);
  const [locales, setLocales] = useState<PersonneBail[]>([]);
  const annuaire = personnes.map(p => locales.find(l => l.id === p.id) ?? p).concat(locales.filter(l => !personnes.some(p => p.id === l.id)));
  const parId = (id: string | null) => annuaire.find(p => p.id === id);
  // Lue une fois, à l'arrivée : la fiche proposée doit être active et pas encore dans le bail. Un bail qui a déjà son
  // locataire (hors colocation) ne le voit pas remplacé : la personne le décide avec « Changer de locataire ».
  const [proposition] = useState(() => {
    const fiche = proposee ? personnes.find(p => p.id === proposee.id && !p.archived_at) : undefined;
    if (!proposee || !fiche || fiche.id === principalId || detentions.some(d => d.person_id === fiche.id) || participants.some(p => p.person_id === fiche.id)) return null;
    return { id: fiche.id, nom: nom(fiche), role: proposee.role, choix: choixPourPersonneProposee(proposee.role, { principalId, colocation }) };
  });
  const [ouvert, setOuvert] = useState<Role | null>(proposition?.choix ?? null);
  // La proposition est lue : l'adresse la perd (l'ancre de l'étape reste), pour qu'un rechargement ou un lien du
  // récapitulatif ne la rejoue pas. API publique de l'historique, sans recopier l'état interne de Next (voir assistant-bail).
  useEffect(() => {
    if (!proposee) return;
    const url = new URL(location.href);
    if (!url.searchParams.has("personne")) return;
    url.searchParams.delete("personne"); url.searchParams.delete("role");
    history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, [proposee]);
  const [edition, setEdition] = useState<string | null>(null);
  const [retour, setRetour] = useState<EtatPersonnesBail>({});
  const [retraitEnCours, setRetraitEnCours] = useState(false);
  const proprietaires = detentions.map(d => d.person_id);
  const locataires = [principalId, ...participants.filter(p => p.role === "colocataire").map(p => p.person_id)].filter((id): id is string => Boolean(id));
  const garants = participants.filter(p => p.role === "garant");
  const enregistrerLocal = (p: PersonneBail) => setLocales(l => [...l.filter(x => x.id !== p.id), p]);
  const actualiser = () => { router.refresh(); notifier?.(); };
  function selectionner() {
    setRetour({ succes: ouvert === "garant" ? "Garant ajouté au bail." : "Locataire enregistré." }); actualiser();
    setOuvert(null);
  }
  async function retirer(ligne: ParticipantBail) {
    if (retraitEnCours) return;
    setRetraitEnCours(true);
    try { const resultat = await retirerPersonneBail(orgId, bailId, ligne.id); setRetour(resultat); if (resultat.succes) actualiser(); }
    catch { setRetour({ erreur: "Le retrait n’a pas pu être confirmé. Rechargez le dossier." }); }
    finally { setRetraitEnCours(false); }
  }
  function carte(id: string, badge: string, proprietaire = false, ligne?: ParticipantBail) {
    const p = parId(id);
    if (!p) return <p role="alert" key={id}>La fiche de cette personne est indisponible.</p>;
    const incomplet = !p.address_line1 || !p.postal_code || !p.city || !p.email || (p.prenom && (!p.date_naissance || !p.commune_naissance));
    return <div key={id} id={`completer-personne-${id}`} className="space-y-3">
      <ResumePersonne personne={p} badge={id === personneConnecteeId ? `${badge} · Vous` : badge} locataire={!proprietaire && ligne?.role !== "garant"} actions={<>
        <Button type="button" variant="ghost" size="sm" onClick={() => setEdition(edition === id ? null : id)} aria-label={`${incomplet ? "Compléter" : "Modifier"} la fiche de ${nom(p)}`}><Pencil size={14} />{incomplet ? "Compléter" : "Modifier"}<PastilleBail champ={Object.entries(p).filter(([,v])=>v==null||v==="").map(([k])=>`${proprietaire ? "proprietaire" : ligne?.role === "garant" ? "garant" : "locataire"}.${k}`)}/></Button>
        {ligne && <Button type="button" variant="ghost" size="sm" disabled={retraitEnCours} onClick={() => retirer(ligne)} aria-label={`Retirer ${nom(p)} du bail`}><X size={14} /></Button>}
      </>} />
      {edition === id && <EditerPersonne orgId={orgId} bailId={bailId} personne={p} proprietaire={proprietaire} garant={ligne?.role === "garant"} enregistrer={maj => { enregistrerLocal(maj); setEdition(null); actualiser(); }} annuler={() => setEdition(null)} />}
    </div>;
  }
  const exclus = new Set([...proprietaires, ...locataires, ...garants.map(p => p.person_id)]);
  const choix = annuaire.filter(p => !p.archived_at && !exclus.has(p.id));
  function selecteur(role: Role) {
    return ouvert === role && <ChoisirPersonne key={role} orgId={orgId} bailId={bailId} role={role} personnes={choix} principalId={principalId}
      couvrables={locataires.map(id => parId(id)).filter((p): p is PersonneBail => Boolean(p))} enregistrerLocal={enregistrerLocal} choisir={selectionner} fermer={() => setOuvert(null)}
      adresseLogement={adresseLogement} creationComplete={creationHrefs?.[role === "garant" ? "garant" : "locataire"]}
      selectionInitiale={proposition && (proposition.role === "garant") === (role === "garant") && choix.some(p => p.id === proposition.id) ? proposition.id : undefined} />;
  }
  return <div id="completer-personnes" className="bail-personnes space-y-5">
    <p className="text-sm text-muted-foreground">Retrouvez vos personnes enregistrées ou créez une fiche ici. Leurs informations sont reprises dans le bail.</p>
    <Retour etat={retour} />
    {proposition && !proposition.choix && <p role="status" className="text-sm text-muted-foreground" data-personne-proposee>
      La fiche de {proposition.nom} est créée. {proposition.role === "garant" ? "Choisissez d’abord le locataire : vous pourrez ensuite l’ajouter comme garant." : "Ce bail a déjà son locataire : choisissez « Changer de locataire » pour la retenir à sa place."}
    </p>}
    <ProfilBailACompleter orgId={orgId} bailId={bailId}/>
    <section className="bail-personnes-section bail-personnes-proprietaires" aria-labelledby="titre-proprietaires-bail">
      <div className="bail-personnes-entete"><span className="bail-personnes-icone"><House size={19} /></span><div><h3 id="titre-proprietaires-bail">{detentions.length > 1 ? "Propriétaires · Indivision" : "Propriétaire"}</h3><p>{personneConnecteeId && proprietaires.includes(personneConnecteeId) ? "Votre fiche est reprise automatiquement depuis votre compte." : "La répartition est reprise du lot. Aucune nouvelle saisie n’est nécessaire."}</p></div></div>
      {detentions.map(d => carte(d.person_id, `${d.quote_part} %`, true))}
      {!detentions.length && <p className="text-sm text-muted-foreground"><PastilleBail manquant />Ajoutez les propriétaires dans la fiche du lot.</p>}
      <Link className="btn-secondaire" href={proprietairesHref}>Gérer les propriétaires et l’indivision dans le lot</Link>
    </section>
    <section className="bail-personnes-section bail-personnes-locataires" aria-labelledby="titre-locataires-bail">
      <div className="bail-personnes-entete"><span className="bail-personnes-icone"><Users size={19} /></span><div><h3 id="titre-locataires-bail">Locataire{colocation ? "s" : ""}</h3><p>Choisissez dans « Personnes » ou créez une nouvelle fiche.</p></div></div>
      {conseils}
      {principalId ? carte(principalId, "Locataire principal") : <p className="text-sm text-muted-foreground"><PastilleBail manquant/> Choisissez le locataire de ce bail.</p>}
      {participants.filter(p => p.role === "colocataire").map(p => carte(p.person_id, "Colocataire", false, p))}
      {ouvert !== "principal" && <Button type="button" variant="outline" onClick={() => setOuvert("principal")}>{principalId ? "Changer de locataire" : "Choisir un locataire"}</Button>}
      {selecteur("principal")}
      {/* Relecture de la fusion (A-01) : case cochée et deux locataires, pas de troisième (la base le refuse aussi). */}
      {colocation && principalId && ouvert !== "colocataire" && (epouxPacs && locataires.length >= 2
        ? <p className="text-xs text-muted-foreground" data-note-troisieme-epoux-pacs>{NOTE_TROISIEME_EPOUX_PACS}</p>
        : <Button type="button" variant="outline" onClick={() => setOuvert("colocataire")}><Plus size={15} />Ajouter un colocataire</Button>)}
      {selecteur("colocataire")}
      {colocation && locataires.length >= 2 && <CaseEpouxPacs orgId={orgId} bailId={bailId} coche={epouxPacs} nombre={locataires.length} actualiser={actualiser} />}
      {!colocation && <p className="text-xs text-muted-foreground">Plusieurs locataires sur ce bail ? <a className="underline underline-offset-2" href="#etape-bail-1">Choisir un contrat de colocation à l’étape Le bail.</a></p>}
    </section>
    <section className="bail-personnes-section bail-personnes-garants" aria-labelledby="titre-garants-bail">
      <div className="bail-personnes-entete"><span className="bail-personnes-icone"><ShieldCheck size={19} /></span><div><h3 id="titre-garants-bail">Garants <span className="text-xs font-normal text-muted-foreground">· Facultatif</span></h3><p>Ajoutez un ou plusieurs garants et précisez le locataire couvert.</p></div></div>
      {garants.length ? garants.map(p => carte(p.person_id, `Garant de ${parId(p.garant_de) ? nom(parId(p.garant_de)!) : "locataire à préciser"}`, false, p)) : <p className="text-sm text-muted-foreground">Aucun garant ajouté.</p>}
      {ouvert !== "garant" && <Button type="button" variant="outline" disabled={!principalId} onClick={() => setOuvert("garant")}><Plus size={15} />Ajouter un garant</Button>}
      {!principalId && <p className="text-xs text-muted-foreground">Choisissez d’abord le locataire.</p>}{selecteur("garant")}
    </section>
    <p className="flex items-center gap-2 text-xs text-muted-foreground"><Check size={14} />Les personnes déjà enregistrées restent disponibles pour vos autres baux.</p>
  </div>;
}
