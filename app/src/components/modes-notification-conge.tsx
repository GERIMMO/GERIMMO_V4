import { MODES_NOTIFICATION_CONGE } from "@/lib/rappels-droit-locataire";

/**
 * Les trois façons de donner congé et le jour où le préavis commence (audit Codex du 02/12/2026, LA-01) : la même liste
 * dans la FAQ du locataire et dans sa carte du congé (lib/rappels-droit-locataire, art. 15 I et 25-8 de la loi du
 * 6 juillet 1989). Sans état ni effet : utilisable depuis une page serveur comme depuis un composant client.
 */
export function ModesNotificationConge({ className = "" }: { className?: string }) {
  return (
    <ul className={`list-disc space-y-1 pl-5 ${className}`}>
      {MODES_NOTIFICATION_CONGE.map((mode) => (
        <li key={mode}>{mode}</li>
      ))}
    </ul>
  );
}
