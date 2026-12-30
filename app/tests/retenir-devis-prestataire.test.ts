import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  session: vi.fn(),
  service: vi.fn(),
  gerant: vi.fn(),
  voie: vi.fn(),
  notification: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/ged-acces", () => ({ verifierGerant: m.gerant }));
vi.mock("@/lib/signature-ouverture", () => ({ voieElectronique: m.voie }));
vi.mock("@/lib/supabase/service", () => ({ clientDeService: () => ({ rpc: m.service }) }));
vi.mock("@/lib/notifications", () => ({ notifierMissionConfiee: m.notification }));

import { retenirDevis } from "@/app/actions/incidents";

describe("accord sur un devis avec prestataire indisponible", () => {
  const org = "00000000-0000-4000-8000-000000000001";
  const devis = "00000000-0000-4000-8000-000000000002";
  const acteur = "00000000-0000-4000-8000-000000000003";
  const utilisateur = { supabase: { rpc: m.session }, user: { id: acteur }, role: "proprietaire_direct" };

  beforeEach(() => {
    vi.resetAllMocks();
    m.gerant.mockResolvedValue(utilisateur);
    m.voie.mockReturnValue("en_preparation");
    m.session.mockResolvedValue({ data: true, error: null });
    m.service.mockResolvedValue({ error: null });
    m.notification.mockResolvedValue({ envoyee: true });
  });

  it("utilise le réglage serveur et attribue l’accord à la session", async () => {
    const formulaire = new FormData();
    formulaire.set("p_acteur", "valeur du formulaire ignorée");
    formulaire.set("signature_indisponible", "false");
    expect(await retenirDevis(org, devis, {}, formulaire)).toMatchObject({ succes: expect.stringContaining("Devis retenu") });
    expect(m.voie).toHaveBeenCalledWith("devis_artisan", org, true);
    expect(m.session).toHaveBeenCalledExactlyOnceWith("signature_devis_ouverte");
    expect(m.service).toHaveBeenCalledExactlyOnceWith("retenir_devis_prestataire_indisponible", {
      p_org: org, p_devis: devis, p_acteur: acteur,
    });
  });

  it("conserve l’entrée stricte lorsque la signature est disponible", async () => {
    m.voie.mockReturnValue("ouverte");
    const formulaire = new FormData();
    formulaire.set("signature_indisponible", "true");
    await retenirDevis(org, devis, {}, formulaire);
    expect(m.session).toHaveBeenCalledExactlyOnceWith("retenir_devis", { p_org: org, p_devis: devis });
    expect(m.service).not.toHaveBeenCalled();
  });

  it("reste sur l’entrée habituelle lorsque le service est volontairement fermé", async () => {
    m.session.mockResolvedValue({ data: false, error: null });
    await retenirDevis(org, devis, {}, new FormData());
    expect(m.session).toHaveBeenNthCalledWith(2, "retenir_devis", { p_org: org, p_devis: devis });
    expect(m.service).not.toHaveBeenCalled();
  });

  it("s’arrête si le contrôle de gérance refuse la session", async () => {
    m.gerant.mockResolvedValue({ ...utilisateur, user: null });
    expect(await retenirDevis(org, devis, {}, new FormData())).toEqual({ erreur: "Accès refusé." });
    expect(m.session).not.toHaveBeenCalled();
    expect(m.service).not.toHaveBeenCalled();
  });
});
