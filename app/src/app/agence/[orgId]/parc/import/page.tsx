import { InfoContextuelle } from "@/components/info-contextuelle";
import { notFound } from "next/navigation";
import { verifierAccesEspace } from "@/lib/espace";
import { ROLES_RESPONSABLES } from "@/lib/ged";
import { COLONNES } from "@/lib/import-parc";
import { EnteteFiche } from "@/components/fiche-parc";
import { FormulaireImport } from "./formulaire-import";
import { baseEspace } from "@/lib/racine-espace";
import { MARQUE } from "@/lib/marque";

export const metadata = { title: `Import des lots — ${MARQUE.nom}` };

/**
 * La reprise d'un parc existant (module 16.3 : « dizaines de lots, ligne par
 * ligne, sans reprise du passé »).
 *
 * Sans elle, une agence qui arrive avec cinquante lots les saisit un par un —
 * six écrans, cinquante fois. Aucun essai de quatorze jours ne survit à ça.
 */
export default async function PageImportParc(
  props: PageProps<"/agence/[orgId]/parc/import">
) {
  const { orgId } = await props.params;
  const { role, estProprietaire } = await verifierAccesEspace(orgId);
  // Décision D27 : les écrans du propriétaire direct vivent sous /espace/<id>, ceux des agences sous /agence/<id>.
  const base = baseEspace(orgId, estProprietaire);
  // Un import engage tout le parc : il appartient au responsable, pas à un
  // agent. La base le revérifie (importer_parc).
  if (!role || !ROLES_RESPONSABLES.includes(role)) notFound();
  // UN NOM PAR ÉCRAN, CELUI DU MENU (24/09). Le lien d'entrée disait
  // « Reprendre un parc », la page « Reprendre mon parc », le retour « ← Mon
  // parc » — alors que le propriétaire arrive de « Biens & locations ». Le retour
  // porte le nom de l'entrée du menu ; l'écran et son lien d'entrée, le même titre.
  const libelleParc = estProprietaire ? "Biens et locations" : "Parc de l’agence";
  const titre = estProprietaire ? "Importer mes lots" : "Reprendre le parc";
  // Ce qui décide si le fichier passera se lit sans ouvrir le dépliage.
  const obligatoires = COLONNES.filter(([, , requise]) => requise).map(([, libelle]) =>
    // « Type (appartement, maison…) » : le nom de la colonne suffit ici.
    libelle.replace(/\s*\(.*\)$/, "")
  );

  return (
    // max-w-2xl et l'en-tête des fiches, comme « Nouveau bien », sa page sœur
    // (24/09) : même retour gris, même titre à filet, même largeur.
    <main className="mx-auto w-full max-w-2xl space-y-5 p-4 sm:p-7">
      <EnteteFiche
        retour={{ href: `${base}/parc`, libelle: libelleParc }}
        titre={titre}
        sousTitre={
          // Un seul locuteur (24/09) : « vous », ni l'organisation (« Parc de
          // Claire Moreau récupère… ») ni l'éditeur en marque blanche.
          <>
            Un tableur, une ligne par lot : le bien, son lot, son propriétaire,
            et le locataire en place s’il y en a un. Vous récupérez en une
            fois ce qu’il faudrait sinon saisir écran par écran.
          </>
        }
      />

      <section className="loc-carte">
        <div className="entete-carte">
          <h2 className="titre-carte leading-[inherit]">Préparer votre fichier</h2>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-2">
          <a href={`${base}/parc/import/modele`} className="btn-or">Télécharger le gabarit</a>
          <InfoContextuelle libelle="Puis-je utiliser mon propre fichier ?">
            Vous pouvez partir du gabarit ou d’un export existant. Les accents et majuscules des en-têtes n’ont pas d’incidence. Les colonnes inconnues sont ignorées.
          </InfoContextuelle>
        </div>
        <p className="mt-3 text-sm">
          <span className="font-medium">Obligatoires :</span>{" "}
          {obligatoires.join(", ")}
          <span className="text-muted-foreground"> — tout le reste est facultatif.</span>
        </p>

        <details className="mt-4">
          <summary className="cursor-pointer text-sm pointer-coarse:py-3">Les colonnes, une par une</summary>
          <ul className="mt-2 space-y-1 text-[length:var(--pas-mention)] text-muted-foreground">
            {COLONNES.map(([cle, libelle, requise]) => (
              <li key={cle}>
                <span className={requise ? "font-medium text-[var(--corps)]" : ""}>{libelle}</span>
                {requise && <span className="text-[var(--destructive)]"> — obligatoire</span>}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[length:var(--pas-mention)] text-muted-foreground">
            Une ligne sans locataire crée le lot et sa détention, sans bail.
            Pour regrouper les lots d’un immeuble, utilisez le même nom et la même adresse complète.
            Deux immeubles homonymes à des adresses différentes restent distincts.
          </p>
        </details>
      </section>

      <section className="loc-carte">
        <div className="entete-carte">
          <h2 className="titre-carte leading-[inherit]">Importer en trois temps</h2>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Le contrôle n’écrit rien : il dit, ligne par ligne, ce qui
          passera. L’import ne devient possible qu’ensuite.
        </p>
        {/* La règle la plus lourde de conséquences de l'import vit ICI, dans
            la carte, à la taille du texte (24/09) : en 12 px gris sous les
            cartes, c'était le texte le moins lu de la page. */}
        <p className="mt-2 mb-4 text-sm text-muted-foreground">
          Les baux importés restent <b>en brouillon</b>. Vous pourrez les compléter et les activer depuis chaque lot.
        </p>
        <FormulaireImport orgId={orgId} />
      </section>
    </main>
  );
}
