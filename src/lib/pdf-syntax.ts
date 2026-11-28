export type PdfDoc = {
  url: string;
  title: string;
  description?: string;
};

export function parsePdfSyntax(text: string): PdfDoc | null {
  const match = text.trim().match(/^\[pdf:\s*([^\]|]+)(?:\|([^\]]+))?\]\(([^)]+)\)$/i);
  if (!match) return null;
  const title = match[1].trim();
  const description = match[2]?.trim() || "";
  const url = match[3].trim();
  if (!url || !title) return null;
  return { title, description: description || undefined, url };
}

export function buildPdfSyntax(doc: PdfDoc): string {
  // Escapa quebras de linha, pipes e colchetes no título e descrição para garantir sintaxe robusta
  const cleanTitle = doc.title.replace(/[|[\]\r\n]/g, " ").trim();
  const cleanDesc = doc.description ? doc.description.replace(/[|[\]\r\n]/g, " ").trim() : "";
  const descPart = cleanDesc ? `|${cleanDesc}` : "";
  return `[pdf: ${cleanTitle}${descPart}](${doc.url.trim()})`;
}
