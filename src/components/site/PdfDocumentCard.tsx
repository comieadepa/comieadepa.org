"use client";

import { useState, useId } from "react";
import { Download, ExternalLink, Eye, FileText, X } from "lucide-react";

export type PdfDoc = {
  url: string;
  title: string;
  description?: string;
};

type PdfDocumentCardProps = {
  url: string;
  title: string;
  description?: string;
  previewMode?: boolean;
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

export function PdfDocumentCard({ url, title, description, previewMode = false }: PdfDocumentCardProps) {
  const [isViewerOpen, setIsViewerOpen] = useState(false);
  const modalId = useId();

  // Basic security sanitization for URL
  const sanitizedUrl = url.trim();
  const isSafeUrl = /^https?:\/\//i.test(sanitizedUrl) || sanitizedUrl.startsWith("/");

  if (!isSafeUrl) {
    return null;
  }

  // Gera URL do proxy de download forçado
  const downloadProxyUrl = `/api/media/download-pdf?url=${encodeURIComponent(sanitizedUrl)}&filename=${encodeURIComponent(title || "documento.pdf")}`;

  return (
    <>
      <div className="my-6 rounded-xl border border-[#0F3B63]/15 bg-gradient-to-br from-[#F4F6F8] via-[#FAFBFD] to-white p-5 sm:p-6 shadow-sm transition hover:border-[#D4A24C]/60 hover:shadow-md">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-[#8B2F2B]/10 text-[#8B2F2B] ring-1 ring-[#8B2F2B]/20">
              <FileText size={24} strokeWidth={2.2} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center rounded bg-[#8B2F2B] px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-white">
                  PDF
                </span>
                <span className="text-xs font-semibold text-[#6B7280]">Documento Oficial</span>
              </div>
              <h4 className="mt-1 font-serif text-lg font-bold text-[#0F3B63] leading-snug sm:text-xl">
                {title}
              </h4>
              {description ? (
                <p className="mt-1 text-sm text-[#4B5563] leading-relaxed">
                  {description}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 pt-2 sm:pt-0">
            <button
              type="button"
              onClick={() => setIsViewerOpen(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0F3B63] px-4 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-xs transition hover:bg-[#1D5A8C]"
            >
              <Eye size={15} />
              Visualizar PDF
            </button>
            <a
              href={downloadProxyUrl}
              download={`${title || "documento"}.pdf`}
              className="inline-flex items-center gap-2 rounded-lg border border-[#0F3B63]/20 bg-white px-4 py-2.5 text-xs font-black uppercase tracking-wider text-[#0F3B63] shadow-xs transition hover:border-[#0F3B63] hover:bg-[#F4F6F8]"
            >
              <Download size={15} />
              Baixar PDF
            </a>
          </div>
        </div>
      </div>

      {/* PDF Responsive Modal Viewer */}
      {isViewerOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={modalId}
          className="fixed inset-0 z-[150] flex items-center justify-center bg-black/75 p-3 sm:p-6 backdrop-blur-sm"
        >
          <div className="flex h-full max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#D4A24C]/40 bg-white shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-[#0F3B63]/10 bg-[#0F3B63] px-5 py-4 text-white">
              <div className="min-w-0 pr-4">
                <span className="text-[10px] font-black uppercase tracking-[0.16em] text-[#F8D77B]">
                  Visualizador de Documentos COMIEADEPA
                </span>
                <h3 id={modalId} className="truncate font-serif text-lg font-bold sm:text-xl">
                  {title}
                </h3>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <a
                  href={sanitizedUrl}
                  target="_blank"
                  rel="noreferrer"
                  title="Abrir em nova aba"
                  className="grid h-9 w-9 place-items-center rounded bg-white/10 text-white transition hover:bg-white/20"
                >
                  <ExternalLink size={17} />
                </a>
                <a
                  href={downloadProxyUrl}
                  download={`${title || "documento"}.pdf`}
                  title="Baixar arquivo diretamente"
                  className="grid h-9 w-9 place-items-center rounded bg-white/10 text-white transition hover:bg-white/20"
                >
                  <Download size={17} />
                </a>
                <button
                  type="button"
                  onClick={() => setIsViewerOpen(false)}
                  title="Fechar"
                  className="grid h-9 w-9 place-items-center rounded bg-white/10 text-white transition hover:bg-white/20"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            {/* Modal Body / Iframe */}
            <div className="relative flex-1 bg-[#2C3440]">
              <iframe
                src={`${sanitizedUrl}#toolbar=1&navpanes=0`}
                title={title}
                className="h-full w-full border-none"
              />
            </div>

            {/* Modal Footer Fallback */}
            <div className="flex flex-col gap-2 border-t border-[#0F3B63]/10 bg-[#F4F6F8] px-5 py-3 text-xs text-[#5A6474] sm:flex-row sm:items-center sm:justify-between">
              <span>Se o PDF não carregar diretamente no seu navegador, utilize as opções ao lado.</span>
              <div className="flex gap-3">
                <a
                  href={sanitizedUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-[#0F3B63] underline underline-offset-2 hover:text-[#1D5A8C]"
                >
                  Abrir em nova aba →
                </a>
                <a
                  href={downloadProxyUrl}
                  className="font-bold text-[#8B2F2B] underline underline-offset-2 hover:text-[#6E2421]"
                >
                  Baixar arquivo direto →
                </a>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
