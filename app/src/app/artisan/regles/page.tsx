import { lireRegles, parametresRegles, ReglesAConnaitre } from "@/components/regles-a-connaitre";
import { verifierAccesArtisan } from "../acces";
import { Retour } from "../ui";

export const metadata = { title: "Les règles à connaître" };

export default async function PageReglesArtisan(props: PageProps<"/artisan/regles">) {
  const { supabase } = await verifierAccesArtisan();
  const { publicChoisi, page } = parametresRegles(await props.searchParams, "artisan");
  const regles = await lireRegles(supabase, publicChoisi, page);
  return (
    <div className="space-y-5">
      <Retour href="/artisan/entreprise">Ma fiche entreprise</Retour>
      <ReglesAConnaitre adresse="/artisan/regles" accueil="/artisan" libelleAccueil="Revenir à l’accueil" publicChoisi={publicChoisi} page={page} {...regles} />
    </div>
  );
}
