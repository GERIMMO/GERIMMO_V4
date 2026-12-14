import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { FormulaireDeconnexion } from '@/components/formulaire-deconnexion';
import { PurgerCopiesAutresComptes } from "@/components/purger-copies-autres-comptes";
import { MarqueGerimmo } from '@/components/marque-gerimmo';
import { FormulaireMfa } from './formulaire-mfa';
import { destinationApresMfa } from '@/lib/mfa';
import { MARQUE } from "@/lib/marque";

export const metadata = { title: `Sécurité du compte — ${MARQUE.nom}` };

export default async function PageSecurite({ searchParams }: PageProps<'/securite'>) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/connexion');
  // Auth reste disponible avant la validation du second facteur. La Data API
  // est alors fermée, y compris la lecture des adhésions du compte.
  const params = await searchParams;
  return <main className="mx-auto w-full max-w-xl px-5 py-10 sm:py-16">
    <div className="mb-10 flex items-center justify-between"><MarqueGerimmo tuile /><PurgerCopiesAutresComptes compteId={user.id} /><FormulaireDeconnexion className="lien-discret text-sm">Se déconnecter</FormulaireDeconnexion></div>
    {/* Le titre ne prétend plus qu'un code « est requis » quand la session est
        déjà vérifiée (audit 25/09, C24) : la carte dessous dit l'état réel. */}
    <p className="eyebrow">Protection du compte</p>
    <h1 className="mt-2">Sécurité du compte</h1>
    <p className="mt-3 text-muted-foreground">Utilisez le code de votre application d’authentification pour accéder à votre espace.</p>
    <FormulaireMfa suite={destinationApresMfa(typeof params.suite === 'string' ? params.suite : null)} />
    <p className="mt-7 text-sm text-muted-foreground">En cas de perte de l’application, demandez au responsable technique de réinitialiser la double authentification de votre compte, après vérification de votre identité. Le mot de passe seul ne permet pas de contourner cette protection.</p>
    <Link href="/confidentialite" className="mt-4 inline-block lien-discret text-xs">Confidentialité</Link>
  </main>;
}
