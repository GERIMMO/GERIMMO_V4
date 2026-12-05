"use client";

import { Popover } from "@base-ui/react/popover";
import { Info, X } from "lucide-react";
import type { ReactNode } from "react";

export function InfoContextuelle({ libelle, children }: { libelle: string; children: ReactNode }) {
  return (
    <Popover.Root>
      <Popover.Trigger
        type="button"
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-[var(--encre)] hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-expanded:bg-muted"
        aria-label={libelle}
      >
        <Info size={20} aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="start" sideOffset={6} collisionPadding={12} className="z-[100]">
          <Popover.Popup className="max-h-[var(--available-height)] w-[min(20rem,calc(100vw-1.5rem))] max-w-[var(--available-width)] overflow-y-auto rounded-xl bg-[var(--prestige-nuit,#14304f)] p-4 text-base leading-relaxed text-white shadow-lg [overflow-wrap:anywhere]">
            <div className="flex items-center justify-between gap-2">
              <Popover.Title className="text-base! font-semibold! text-white!">{libelle}</Popover.Title>
              <Popover.Close
                type="button"
                aria-label="Fermer l’information"
                className="-mr-2 -mt-2 inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white"
              >
                <X size={18} aria-hidden="true" />
              </Popover.Close>
            </div>
            <Popover.Description className="mt-1">{children}</Popover.Description>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
