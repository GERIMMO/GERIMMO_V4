"use client";

import { useLayoutEffect, useRef } from "react";

export function useFilMessages(dernierMessage: string | undefined, envoiConfirme: object | null) {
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

  return {
    ref: historique,
    onScroll: (event: React.UIEvent<HTMLDivElement>) => {
      const element = event.currentTarget;
      suivreFin.current = element.scrollHeight - element.scrollTop - element.clientHeight <= 48;
    },
  };
}
