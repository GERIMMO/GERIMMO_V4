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
        <Popover.Positioner side="bottom" align="center" sideOffset={8} collisionPadding={12} className="z-[100] [--fond-aide:var(--prestige-nuit,#14304f)]">
          <Popover.Arrow
            data-testid="pointe-aide-contextuelle"
            className="pointer-events-none size-2.5 rotate-45 rounded-xs bg-[var(--fond-aide)] data-[side=bottom]:-top-1 data-[side=top]:-bottom-1 data-[side=left]:-right-1 data-[side=right]:-left-1"
          />
          <Popover.Popup className="max-h-[min(var(--available-height),16rem)] w-[min(19rem,calc(100vw-1.5rem))] max-w-[var(--available-width)] overflow-y-auto overscroll-contain rounded-xl bg-[var(--fond-aide)] text-base leading-6 text-white shadow-lg [overflow-wrap:anywhere]">
            <div className="sticky top-0 flex items-center justify-between gap-1 bg-[var(--fond-aide)] pl-3">
              <Popover.Title className="py-1.5 font-sans! text-base! leading-5! font-semibold! text-white!">{libelle}</Popover.Title>
              <Popover.Close
                type="button"
                aria-label="Fermer l’information"
                className="inline-flex size-11 shrink-0 items-center justify-center self-start rounded-lg text-white hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-[-5px]! focus-visible:outline-white!"
              >
                <X size={16} aria-hidden="true" />
              </Popover.Close>
            </div>
            <Popover.Description className="px-3 pb-3">{children}</Popover.Description>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
