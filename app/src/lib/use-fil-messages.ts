"use client";

import { useLayoutEffect, useRef } from "react";

export function useFilMessages(dernierMessage: string | undefined, envoiConfirme: object | null, ouvrirSurTelephone?: string) {
  const cadre = useRef<HTMLDivElement>(null);
  const historique = useRef<HTMLDivElement>(null);
  const suivreFin = useRef(true);
  const dernierEnvoi = useRef<object | null>(null);
  useLayoutEffect(() => {
    const element = historique.current;
    const nouvelEnvoi = envoiConfirme !== null && envoiConfirme !== dernierEnvoi.current;
    dernierEnvoi.current = envoiConfirme;
    if (!element || (!suivreFin.current && !nouvelEnvoi)) return;
    element.scrollTop = element.scrollHeight;
    suivreFin.current = true;
  }, [dernierMessage, envoiConfirme]);

  useLayoutEffect(() => {
    if (ouvrirSurTelephone && window.matchMedia("(max-width: 767px)").matches && document.querySelector(".coquille-basse")) {
      cadre.current?.scrollIntoView({ block: "start", behavior: "instant" });
    }
  }, [ouvrirSurTelephone]);

  return {
    cadre,
    historique: {
      ref: historique,
      onScroll: (event: React.UIEvent<HTMLDivElement>) => {
        const element = event.currentTarget;
        suivreFin.current = element.scrollHeight - element.scrollTop - element.clientHeight <= 48;
      },
    },
  };
}
