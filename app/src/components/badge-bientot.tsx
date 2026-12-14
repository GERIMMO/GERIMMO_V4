import { BADGE_BIENTOT } from "@/lib/services-payants";

/** Le badge d'un service payant pas encore ouvert (mission Thira, phase 2). */
export function BadgeBientot({ className = "" }: { className?: string }) {
  return <span className={`puce puce-prep ${className}`.trim()} data-bientot>{BADGE_BIENTOT}</span>;
}
