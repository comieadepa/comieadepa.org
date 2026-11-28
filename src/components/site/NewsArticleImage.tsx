"use client";

import { useState, useEffect } from "react";
import { ZoomIn, ZoomOut, X, ExternalLink, Download } from "lucide-react";

interface NewsArticleImageProps {
  src: string;
  alt: string;
  caption?: string;
}

export function NewsArticleImage({ src, alt, caption }: NewsArticleImageProps) {
  const [isZoomOpen, setIsZoomOpen] = useState(false);
  const [isNaturalSize, setIsNaturalSize] = useState(false);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && isZoomOpen) {
        setIsZoomOpen(false);
      }
    }
    if (isZoomOpen) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleKeyDown);
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isZoomOpen]);

  return (
    <>
      <figure className="my-6 w-full overflow-hidden rounded-xl border border-[#0F3B63]/10 bg-[#F4F6F8]">
        <div
          className="group relative flex w-full cursor-zoom-in justify-center bg-transparent"
          onClick={() => setIsZoomOpen(true)}
          title="Clique para ampliar a imagem em resolução original"
        >
          {/* A imagem renderiza integralmente com width: 100%, height: auto, sem limitação de altura e preservando a rolagem natural da página */}
          <img
            src={src}
            alt={alt || "Imagem da matéria"}
            loading="lazy"
            className="block h-auto w-full rounded-lg object-contain transition-opacity duration-200 group-hover:opacity-95"
            style={{ width: "100%", height: "auto" }}
          />

          {/* Indicador sutil de ampliação no canto da imagem */}
          <div className="absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold text-white shadow backdrop-blur-xs transition group-hover:bg-[#0F3B63]">
            <ZoomIn size={14} />
            <span>Ampliar</span>
          </div>
        </div>

        {caption ? (
          <figcaption className="border-t border-[#0F3B63]/5 px-4 py-3 text-center text-sm italic text-[#6B7280]">
            {caption}
          </figcaption>
        ) : null}
      </figure>

      {/* Modal responsivo de zoom para visualização em alta / resolução original */}
      {isZoomOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[999] flex flex-col bg-black/92 backdrop-blur-md"
        >
          {/* Barra superior de ferramentas do visualizador */}
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-4 text-white sm:px-6">
            <span className="truncate pr-4 text-xs font-bold text-gray-300">
              {caption || alt || "Visualizador de Imagem"}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsNaturalSize(!isNaturalSize)}
                className="inline-flex items-center gap-1.5 rounded bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20"
                title={isNaturalSize ? "Ajustar à tela" : "Visualizar em tamanho original 100%"}
              >
                {isNaturalSize ? <ZoomOut size={15} /> : <ZoomIn size={15} />}
                <span className="hidden sm:inline">
                  {isNaturalSize ? "Ajustar à tela" : "Tamanho Original (100%)"}
                </span>
              </button>

              <a
                href={src}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20"
                title="Abrir imagem direta em nova aba"
              >
                <ExternalLink size={15} />
                <span className="hidden sm:inline">Nova Aba</span>
              </a>

              <a
                href={src}
                download
                className="inline-flex items-center gap-1.5 rounded bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20"
                title="Baixar arquivo da imagem"
              >
                <Download size={15} />
                <span className="hidden sm:inline">Baixar</span>
              </a>

              <button
                type="button"
                onClick={() => setIsZoomOpen(false)}
                className="ml-2 grid h-9 w-9 place-items-center rounded-full bg-white/15 text-white transition hover:bg-red-600"
                title="Fechar (Esc)"
              >
                <X size={20} />
              </button>
            </div>
          </div>

          {/* Área rolável de visualização da imagem ampliada */}
          <div
            className="flex-1 overflow-auto p-2 sm:p-6"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setIsZoomOpen(false);
              }
            }}
          >
            <div className="flex min-h-full min-w-full items-center justify-center">
              <img
                src={src}
                alt={alt || "Imagem em alta resolução"}
                className={`transition-all duration-200 ${
                  isNaturalSize
                    ? "max-w-none cursor-zoom-out"
                    : "h-auto max-h-[calc(100vh-5rem)] w-auto max-w-full cursor-zoom-in object-contain shadow-2xl"
                }`}
                onClick={() => setIsNaturalSize(!isNaturalSize)}
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
