import { RecapitulatifFiscal } from "@/components/recapitulatif-fiscal";
import { MARQUE } from "@/lib/marque";
export const metadata = { title: `Récapitulatif fiscal — ${MARQUE.nom}` };
export default function PageFiscal(props: { params: Promise<{ orgId: string }>; searchParams: Promise<{ annee?: string; bien?: string; entite?: string }> }) {
  return <RecapitulatifFiscal {...props} />;
}
