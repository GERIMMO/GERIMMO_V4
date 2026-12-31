import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Trouvé en assemblant les lots A et C (31/12/2026) : la publication applique chaque migration dans une transaction. Sur
 * une base qui a déjà des lots, la mise à jour de `type_lot` laisse en attente le contrôle différé `lots_coherence_bail`,
 * et PostgreSQL refuse alors le « set not null » qui suit. Les bases de contrôle, vides à ce moment-là, ne le voient pas.
 */
describe("nature des lots : la migration passe sur une base déjà remplie", () => {
  const sql = readFileSync(resolve(__dirname, "../supabase/migrations/20261230164000_nature_lots_et_annexes.sql"), "utf8");
  it("fait passer le contrôle différé entre la mise à jour des lots et le changement de colonne", () => {
    const etapes = ["update public.lots l set type_lot", "set constraints public.lots_coherence_bail immediate;", "alter column type_lot set not null", "set constraints public.lots_coherence_bail deferred;"].map(t => sql.indexOf(t));
    expect(etapes).not.toContain(-1);
    expect(etapes).toEqual([...etapes].sort((a, b) => a - b));
  });
});
