import { ContenuAssistance, type ParametresAssistance } from "./contenu-assistance";
import { MARQUE } from "../../lib/marque";
export const metadata = { title: `Aide et retours — ${MARQUE.nom}` };
export default function PageAssistance({ searchParams }: { searchParams: Promise<ParametresAssistance> }) {
  return <ContenuAssistance searchParams={searchParams} />;
}
