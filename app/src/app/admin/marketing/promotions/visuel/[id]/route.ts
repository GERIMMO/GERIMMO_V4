import { createClient } from "@/lib/supabase/server";
import { clientDeService } from "@/lib/supabase/service";
import { UUID_PROMOTION } from "@/lib/promotions/contenu";
import { jpegPromotion } from "@/lib/promotions/visuel";

export const maxDuration = 30;

export async function GET(request: Request, { params }: RouteContext<"/admin/marketing/promotions/visuel/[id]">) {
  const { id } = await params;
  const compte = await createClient();
  const { data: autorise } = await compte.rpc("is_permanent_super_admin");
  if (autorise !== true || !UUID_PROMOTION.test(id)) return new Response(null, { status: 404 });
  const db = clientDeService();
  if (!db) return new Response(null, { status: 503 });
  const { data, error } = await db.from("marketing_promotions").select("theme,gabarit,variante_visuelle,gratuit").eq("id", id).maybeSingle();
  if (error || !data) return new Response(null, { status: error ? 503 : 404 });
  try {
    const image = await jpegPromotion(data);
    const telecharger = new URL(request.url).searchParams.get("telecharger") === "1";
    return new Response(new Uint8Array(image), {
      headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
        ...(telecharger ? { "Content-Disposition": `attachment; filename="thira-${id}.jpg"` } : {}) },
    });
  } catch { return new Response(null, { status: 503 }); }
}
