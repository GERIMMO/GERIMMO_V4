import { InfoContextuelle } from "@/components/info-contextuelle";
import { randomUUID } from "node:crypto";
import Link from "next/link";
import { HousePlus } from "lucide-react";
import styles from "@/components/presentation-parcours.module.css";
import entete from "../entete-parcours.module.css";
import { verifierAccesEspace } from "@/lib/espace";
import { elementsManquantsDuBailleur } from "@/lib/profil-bailleur";
import { FormulaireAvecBrouillon } from "./formulaire-avec-brouillon";
import { CoordonneesBailleur } from "./coordonnees-bailleur";
import { euros, offreAbonnementUnique, offreParticulier, parPeriode, type Periodicite } from "@/lib/tarifs";
import { baseEspace } from "@/lib/racine-espace";
import { ficheARenseigner, type FicheTitulaire } from "@/lib/fiche-titulaire";
import { MARQUE } from "@/lib/marque";

export const metadata = { title: `Ajouter un bien — ${MARQUE.nom}` };

export default async function PageNouveauBien(
  props: PageProps<"/agence/[orgId]/parc/nouveau">
) {
  const { orgId } = await props.params;
  const { supabase, user, role, estProprietaire } = await verifierAccesEspace(orgId);
  // Décision D27 : les écrans du propriétaire direct vivent sous /espace/<id>, ceux des agences sous /agence/<id>.
  const base = baseEspace(orgId, estProprietaire);

  // Le bailleur doit être identifiable AVANT de saisir un bien (recette de
  // production du 27/09) : l'action refuse la création tant que l'adresse et
  // l'e-mail du propriétaire manquent, parce qu'ils le désignent dans les
  // documents. On le dit ici, avant le formulaire, et non après l'envoi.
  let manquants: string[] = [];
  let coordonnees = { address_line1: "", postal_code: "", city: "", email_contact: "" };
  // Grille du 28/09/2026 : au-delà de la capacité payée, le prix du bien
  // suivant se montre AVANT le formulaire, et se confirme sur « Mon abonnement ».
  let depassement: { capacite: number; apres: number; offre: ReturnType<typeof offreParticulier>; periodicite: Periodicite } | null = null;
  // 26/11/2026 : la fiche « personne » du compte d'un particulier sans adresse complète (lib/fiche-titulaire.ts). L'espace
  // peut être complet alors que la fiche ne l'est pas (fiche à une autre adresse, code postal étranger refusé, plusieurs
  // fiches) : le bail la demandera ; on le dit ici, avant le premier bien, avec le lien vers la fiche.
  let ficheSansAdresse: { id: string } | null = null;
  if (role === "proprietaire_direct") {
    const [{ data: etatBrut }, { data: paiementBrut }] = await Promise.all([
      supabase.rpc("etat_abonnement", { p_org: orgId }),
      supabase.rpc("mon_abonnement", { p_org: orgId }),
    ]);
    const cap = ((etatBrut ?? []) as { unites_a_couvrir: number | null; unites_souscrites: number | null }[])[0];
    const contrat = ((paiementBrut ?? []) as { periodicite: Periodicite; formule: string | null }[])[0];
    const per = contrat?.periodicite ?? "mensuel";
    if (cap && cap.unites_souscrites !== null && (cap.unites_a_couvrir ?? 0) + 1 > cap.unites_souscrites) {
      const apres = (cap.unites_a_couvrir ?? 0) + 1;
      depassement = { capacite: cap.unites_souscrites, apres, offre: (contrat?.formule === "gerimmo" ? offreAbonnementUnique : offreParticulier)(apres, per), periodicite: per };
    }
    const { data: profil } = await supabase.from("organizations")
      .select("address_line1,postal_code,city,email_contact")
      .eq("id", orgId).maybeSingle();
    // La même règle que le bouton de « Mes lots » vide (D29 B) : lib/profil-bailleur.ts.
    manquants = elementsManquantsDuBailleur(profil);
    // Les valeurs déjà connues sont reprises dans les champs ; à défaut d'e-mail de contact, celui du compte est proposé.
    coordonnees = {
      address_line1: profil?.address_line1 ?? "",
      postal_code: profil?.postal_code ?? "",
      city: profil?.city ?? "",
      email_contact: profil?.email_contact?.trim() || user.email || "",
    };
    if (manquants.length === 0) {
      const { data: fiches } = await supabase.from("persons")
        .select("id, qualite, address_line1, postal_code, city")
        .eq("organization_id", orgId).eq("account_id", user.id).is("archived_at", null);
      const fiche = ficheARenseigner(fiches as FicheTitulaire[] | null);
      if (fiche) ficheSansAdresse = { id: fiche.id };
    }
  }

  return (
    <main className={`mx-auto w-full p-4 sm:p-7 ${styles.pageCreation}`}>
      {/* Le retour « ← Parent » au-dessus de l'en-tête, nommé comme l'entrée
          du menu (25/09 : aucun retour, ni fil ni flèche). */}
      <Link
        href={`${base}/parc`}
        className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:underline"
      >
        ← {estProprietaire ? "Biens & locations" : role === "agent" ? "Mon portefeuille" : "Parc de l'agence"}
      </Link>
      <header className={entete.entete}>
        <HousePlus size={27} aria-hidden="true"/>
        <div>
        <span className={entete.surtitre}>{estProprietaire ? "Nouveau bien" : "Nouveau lot"}</span>
        <div className="flex flex-wrap items-center gap-x-1">
          <h1>{estProprietaire ? "Ajouter un bien" : "Créer un lot"}</h1>
          <InfoContextuelle libelle="À quoi servent ces informations ?">
            Les renseignements du bien et des logements seront repris dans les baux.
          </InfoContextuelle>
        </div>
        </div>
      </header>
      {depassement && (
        <div className="loc-carte mb-4">
          <p className="mesure-lecture text-sm">
            <b className="font-semibold">
              Votre formule couvre {depassement.capacite} bien{depassement.capacite > 1 ? "s" : ""}.
            </b>{" "}
            <span className="text-muted-foreground">
              Un bien de plus demande {depassement.offre.biensSupplementaires > 0 ? "un bien supplémentaire" : `la formule ${depassement.offre.formule.nom}`}{" "}
              — {euros(depassement.offre.montantCents)} TTC {parPeriode(depassement.periodicite)}. Rien ne change sans
              votre accord : le nouveau montant, sa date d&apos;effet et le prorata vous sont présentés avant confirmation.
            </span>
          </p>
          <div className="mt-3">
            <Link href={`${base}/abonnement?biens=${depassement.apres}`} className="btn-or">
              Voir et confirmer le nouveau montant
            </Link>
          </div>
        </div>
      )}
      {manquants.length === 0 && ficheSansAdresse && (
        <div className="loc-carte mb-4" role="status">
          <p className="mesure-lecture text-sm">
            <b className="font-semibold">Votre fiche de bailleur n&apos;a pas d&apos;adresse complète.</b>{" "}
            <span className="text-muted-foreground">
              Le bail, les quittances et les courriers prennent votre domicile sur cette fiche : complétez-la avant de
              préparer un bail.
            </span>
          </p>
          <div className="mt-3">
            <Link href={`${base}/personnes/${ficheSansAdresse.id}?modifier=1#identite`} className="btn-or">Compléter ma fiche</Link>
          </div>
        </div>
      )}
      {manquants.length > 0 ? (
        // 20/11/2026 : les coordonnées qui manquent se remplissent ici, au lieu d'un détour par le profil complet.
        <CoordonneesBailleur orgId={orgId} manquants={manquants} initiales={coordonnees} lienProfil={`${base}/profil?retour=nouveau-lot`} />
      ) : (
      <FormulaireAvecBrouillon key={`${user.id}:${orgId}`} orgId={orgId} compteId={user.id} cleCreation={randomUUID()} proprietaireAutomatique={role === "proprietaire_direct"} />
      )}
    </main>
  );
}
