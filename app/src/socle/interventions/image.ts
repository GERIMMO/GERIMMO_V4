import "server-only";
import sharp from "sharp";
import { detecterMimeReel } from "@/lib/file-type";

// On décode puis on réencode. Les métadonnées et le nom du fichier ne sont pas conservés.
export async function imagePrivee(fichier?: File) {
  if (!(fichier instanceof Blob) || fichier.size > 4_194_304) throw new Error("Image de 4 Mo maximum.");
  const source = new Uint8Array(await fichier.arrayBuffer());
  const mime = detecterMimeReel(source);
  if (mime !== "image/jpeg" && mime !== "image/png") throw new Error("Image JPEG ou PNG requise.");
  return sharp(source, { limitInputPixels: 32_000_000 }).rotate()
    .resize(1920,1920,{ fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
}
