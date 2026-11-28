"use client";

import { Bold, Check, Edit3, Eye, FileText, Heading2, ImageIcon, Italic, LinkIcon, List, Loader2, PenLine, Quote, Search, Trash2, UploadCloud, X } from "lucide-react";
import Image from "next/image";
import { useMemo, useRef, useState } from "react";
import { MediaPickerAsset } from "./media-url-field";
import { buildPdfSyntax, parsePdfSyntax, PdfDocumentCard } from "@/components/site/PdfDocumentCard";

type RichTextFieldProps = {
  name: string;
  label: string;
  defaultValue?: string | null;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  mediaAssets?: MediaPickerAsset[];
};

const toolbarActions = [
  { label: "Título", icon: Heading2, before: "\n## ", after: "" },
  { label: "Negrito", icon: Bold, before: "**", after: "**" },
  { label: "Itálico", icon: Italic, before: "*", after: "*" },
  { label: "Lista", icon: List, before: "\n- ", after: "" },
  { label: "Citação", icon: Quote, before: "\n> ", after: "" },
  { label: "Link", icon: LinkIcon, before: "[", after: "](https://)" },
];

export function RichTextField({
  name,
  label,
  defaultValue,
  value: controlledValue,
  onChange,
  placeholder,
  disabled,
  mediaAssets: initialAssets = [],
}: RichTextFieldProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [internalValue, setInternalValue] = useState(defaultValue ?? "");
  const value = controlledValue !== undefined ? controlledValue : internalValue;

  function updateValue(newValue: string) {
    if (controlledValue === undefined) {
      setInternalValue(newValue);
    }
    onChange?.(newValue);
  }

  const [tab, setTab] = useState<"write" | "preview">("write");

  // State for image picker modal
  const [assets, setAssets] = useState<MediaPickerAsset[]>(initialAssets);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // State for PDF insertion and edition modal
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [editingPdfOriginalSyntax, setEditingPdfOriginalSyntax] = useState<string | null>(null);
  const [pdfQuery, setPdfQuery] = useState("");
  const [pdfTitle, setPdfTitle] = useState("");
  const [pdfDescription, setPdfDescription] = useState("");
  const [selectedPdfUrl, setSelectedPdfUrl] = useState("");
  const [isPdfUploading, setIsPdfUploading] = useState(false);
  const [pdfUploadError, setPdfUploadError] = useState<string | null>(null);
  const pdfFileInputRef = useRef<HTMLInputElement>(null);

  function insertMarkup(before: string, after: string) {
    if (disabled) {
      return;
    }

    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }

    const selectionStart = textarea.selectionStart;
    const selectionEnd = textarea.selectionEnd;
    const selectedText = value.slice(selectionStart, selectionEnd);
    const nextValue = `${value.slice(0, selectionStart)}${before}${selectedText}${after}${value.slice(selectionEnd)}`;
    const nextCursor = selectionStart + before.length + selectedText.length;

    updateValue(nextValue);

    requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(nextCursor, nextCursor);
    });
  }

  function insertImageMarkup(url: string, altText?: string) {
    const description = altText?.trim() || "Imagem da notícia";
    insertMarkup(`\n![${description}](`, `${url})\n`);
    setIsModalOpen(false);
  }

  function handleOpenPdfModal() {
    if (disabled) return;
    setEditingPdfOriginalSyntax(null);
    setPdfTitle("");
    setPdfDescription("");
    setSelectedPdfUrl("");
    setPdfUploadError(null);
    setPdfQuery("");
    setIsPdfModalOpen(true);
  }

  function handleEditPdf(syntax: string, doc: { url: string; title: string; description?: string }) {
    if (disabled) return;
    setEditingPdfOriginalSyntax(syntax);
    setPdfTitle(doc.title);
    setPdfDescription(doc.description || "");
    setSelectedPdfUrl(doc.url);
    setPdfUploadError(null);
    setPdfQuery("");
    setIsPdfModalOpen(true);
  }

  function handleRemovePdf(syntax: string) {
    if (disabled) return;
    const nextVal = value.replace(syntax, "").replace(/\n\s*\n\s*\n/g, "\n\n");
    updateValue(nextVal);
  }

  function savePdfMarkup(url: string, title: string, description?: string) {
    const newSyntax = buildPdfSyntax({ url, title, description });
    if (editingPdfOriginalSyntax) {
      // Substitui a sintaxe original pela atualizada
      const nextVal = value.replace(editingPdfOriginalSyntax, newSyntax);
      updateValue(nextVal);
    } else {
      insertMarkup(`\n${newSyntax}\n`, "");
    }
    setIsPdfModalOpen(false);
    setEditingPdfOriginalSyntax(null);
  }

  const pdfAssets = useMemo(
    () =>
      assets
        .filter((asset) => asset.tipo === "application/pdf" || /\.pdf$/i.test(asset.arquivo_url))
        .filter((asset) => {
          const term = pdfQuery.trim().toLowerCase();
          if (!term) return true;
          return `${asset.titulo ?? ""} ${asset.pasta ?? ""}`.toLowerCase().includes(term);
        }),
    [assets, pdfQuery],
  );

  async function handlePdfUpload(file: File) {
    if (disabled || isPdfUploading) return;
    setPdfUploadError(null);

    // Validação de tipo e extensão
    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setPdfUploadError("Formato não suportado. Selecione exclusivamente arquivos PDF.");
      if (pdfFileInputRef.current) pdfFileInputRef.current.value = "";
      return;
    }

    // Limite de 25 MB
    const maxBytes = 25 * 1024 * 1024;
    if (file.size > maxBytes) {
      setPdfUploadError("O documento excede o limite de 25 MB. Reduza o arquivo e tente novamente.");
      if (pdfFileInputRef.current) pdfFileInputRef.current.value = "";
      return;
    }

    setIsPdfUploading(true);

    try {
      // Tenta upload direto assinado ao Supabase Storage (bypassa limite Vercel)
      const signRes = await fetch("/api/admin/media/direct-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sign",
          filename: file.name,
          fileType: file.type || "application/pdf",
          fileSize: file.size,
          folder: "noticias",
        }),
      });

      const signData = await signRes.json();
      if (!signRes.ok || !signData.ok) {
        throw new Error(signData.error || "Não foi possível autorizar o upload direto.");
      }

      // Envia os bytes diretamente para o Supabase Storage via PUT
      const directUploadRes = await fetch(signData.signedUploadUrl, {
        method: "PUT",
        headers: {
          "Content-Type": "application/pdf",
        },
        body: file,
      });

      if (!directUploadRes.ok) {
        const errorText = await directUploadRes.text();
        throw new Error(errorText || "Falha na transferência direta para o Storage.");
      }

      // Confirma e insere registro no banco
      const confirmRes = await fetch("/api/admin/media/direct-upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          title: file.name.replace(/\.[^/.]+$/, ""),
          folder: "noticias",
          objectPath: signData.objectPath,
          publicUrl: signData.publicUrl,
        }),
      });

      const confirmData = await confirmRes.json();
      if (!confirmRes.ok || !confirmData.ok) {
        throw new Error(confirmData.error || "Falha ao registrar documento na biblioteca.");
      }

      const newAsset: MediaPickerAsset = {
        id: confirmData.id || crypto.randomUUID(),
        titulo: confirmData.titulo || file.name,
        arquivo_url: confirmData.url,
        tipo: "application/pdf",
        pasta: "noticias",
      };

      setAssets((prev) => [newAsset, ...prev]);
      setSelectedPdfUrl(confirmData.url);
      if (!pdfTitle.trim()) {
        setPdfTitle(file.name.replace(/\.[^/.]+$/, ""));
      }
    } catch (err) {
      setPdfUploadError(err instanceof Error ? err.message : "Falha no upload do PDF.");
    } finally {
      setIsPdfUploading(false);
      if (pdfFileInputRef.current) pdfFileInputRef.current.value = "";
    }
  }

  const imageAssets = useMemo(
    () =>
      assets
        .filter((asset) => asset.tipo?.startsWith("image/") || /\.(png|jpe?g|webp|gif|svg)$/i.test(asset.arquivo_url))
        .filter((asset) => {
          const term = query.trim().toLowerCase();
          if (!term) return true;
          return `${asset.titulo ?? ""} ${asset.pasta ?? ""}`.toLowerCase().includes(term);
        }),
    [assets, query],
  );

  async function handleFileUpload(file: File) {
    if (disabled || isUploading) return;
    setUploadError(null);

    const maxBytes = 25 * 1024 * 1024; // 25 MB
    if (file.size > maxBytes) {
      setUploadError("A imagem excede o limite máximo de 25 MB. Reduza o tamanho do arquivo.");
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }

    setIsUploading(true);

    try {
      // Se a imagem for maior que 4 MB, usamos upload direto para contornar o limite de payload da Vercel
      if (file.size > 4 * 1024 * 1024) {
        const signRes = await fetch("/api/admin/media/direct-upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "sign",
            filename: file.name,
            fileType: file.type || "image/jpeg",
            fileSize: file.size,
            folder: "noticias",
          }),
        });

        const signData = await signRes.json();
        if (!signRes.ok || !signData.ok) {
          throw new Error(signData.error || "Não foi possível autorizar o upload direto.");
        }

        const directUploadRes = await fetch(signData.signedUploadUrl, {
          method: "PUT",
          headers: {
            "Content-Type": file.type || "image/jpeg",
          },
          body: file,
        });

        if (!directUploadRes.ok) {
          const errorText = await directUploadRes.text();
          throw new Error(errorText || "Falha na transferência direta para o Storage.");
        }

        const confirmRes = await fetch("/api/admin/media/direct-upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "confirm",
            title: file.name.replace(/\.[^/.]+$/, ""),
            folder: "noticias",
            objectPath: signData.objectPath,
            publicUrl: signData.publicUrl,
            fileType: file.type || "image/jpeg",
          }),
        });

        const confirmData = await confirmRes.json();
        if (!confirmRes.ok || !confirmData.ok) {
          throw new Error(confirmData.error || "Falha ao registrar imagem na biblioteca.");
        }

        const newAsset: MediaPickerAsset = {
          id: confirmData.id || crypto.randomUUID(),
          titulo: confirmData.titulo || file.name,
          arquivo_url: confirmData.url,
          tipo: file.type || "image/jpeg",
          pasta: "noticias",
        };

        setAssets((prev) => [newAsset, ...prev]);
        insertImageMarkup(confirmData.url, file.name.replace(/\.[^/.]+$/, ""));
      } else {
        const formData = new FormData();
        formData.append("arquivo", file);
        formData.append("pasta", "noticias");
        formData.append("titulo", file.name.replace(/\.[^/.]+$/, ""));

        const response = await fetch("/api/admin/media", {
          method: "POST",
          headers: {
            Accept: "application/json",
            "x-requested-with": "fetch",
          },
          body: formData,
        });

        const data = await response.json();
        if (!response.ok || !data.ok) {
          throw new Error(data.error || "Erro ao realizar upload da imagem.");
        }

        const newAsset: MediaPickerAsset = {
          id: data.id || crypto.randomUUID(),
          titulo: data.titulo || file.name,
          arquivo_url: data.url,
          tipo: file.type,
          pasta: "noticias",
        };

        setAssets((prev) => [newAsset, ...prev]);
        insertImageMarkup(data.url, file.name.replace(/\.[^/.]+$/, ""));
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Falha no upload.");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between">
        <span className="text-sm font-black uppercase tracking-[0.12em] text-[#5a472c]">{label}</span>
        <div className="flex items-center gap-1 border border-[#d8c38b] bg-[#f7efd6] p-0.5 text-xs font-black uppercase tracking-[0.12em]">
          <button
            type="button"
            onClick={() => setTab("write")}
            className={`inline-flex items-center gap-1.5 px-3 py-1 transition ${
              tab === "write" ? "bg-[#171006] text-[#f4cf6a]" : "text-[#5a472c] hover:text-[#8b2f2b]"
            }`}
          >
            <PenLine size={13} />
            Escrever
          </button>
          <button
            type="button"
            onClick={() => setTab("preview")}
            className={`inline-flex items-center gap-1.5 px-3 py-1 transition ${
              tab === "preview" ? "bg-[#171006] text-[#f4cf6a]" : "text-[#5a472c] hover:text-[#8b2f2b]"
            }`}
          >
            <Eye size={13} />
            Prévia
          </button>
        </div>
      </div>

      <div className="overflow-hidden border border-[#d8c38b] bg-[#fffaf0]">
        {tab === "write" ? (
          <>
            <div className="flex flex-wrap gap-2 border-b border-[#ead9a6] bg-[#f7efd6] p-2">
              {toolbarActions.map((action) => {
                const Icon = action.icon;

                return (
                  <button
                    key={action.label}
                    type="button"
                    onClick={() => insertMarkup(action.before, action.after)}
                    title={action.label}
                    disabled={disabled}
                    className="grid h-9 w-9 place-items-center border border-[#d8c38b] bg-white/70 text-[#5a472c] transition hover:border-[#8b2f2b] hover:text-[#8b2f2b] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Icon size={17} />
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => (!disabled ? setIsModalOpen(true) : undefined)}
                title="Inserir Imagem no Conteúdo"
                disabled={disabled}
                className="inline-flex h-9 items-center gap-1.5 border border-[#8b2f2b]/40 bg-[#8b2f2b]/10 px-2.5 text-xs font-black uppercase tracking-wider text-[#8b2f2b] transition hover:bg-[#8b2f2b] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ImageIcon size={17} />
                Inserir Imagem
              </button>

              <button
                type="button"
                onClick={handleOpenPdfModal}
                title="Inserir Documento PDF no Conteúdo"
                disabled={disabled}
                className="inline-flex h-9 items-center gap-1.5 border border-[#0F3B63]/40 bg-[#0F3B63]/10 px-2.5 text-xs font-black uppercase tracking-wider text-[#0F3B63] transition hover:bg-[#0F3B63] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                <FileText size={17} />
                Inserir PDF
              </button>
            </div>
            <textarea
              ref={textareaRef}
              name={name}
              value={value}
              onChange={(event) => updateValue(event.target.value)}
              className="min-h-72 w-full bg-transparent px-4 py-3 leading-7 outline-none focus:bg-white/45 disabled:cursor-not-allowed disabled:opacity-60"
              placeholder={placeholder}
              disabled={disabled}
            />
          </>
        ) : (
          <div className="min-h-72 bg-white/60 p-6">
            {value.trim() ? (
              <div className="prose max-w-none space-y-4 text-[#2b1f14]">
                {value.split("\n\n").map((block, idx) => {
                  const trimmed = block.trim();
                  if (trimmed.startsWith("## ")) {
                    return (
                      <h2 key={idx} className="font-serif text-2xl font-black text-[#171006]">
                        {trimmed.replace(/^##\s+/, "")}
                      </h2>
                    );
                  }
                  if (trimmed.startsWith("> ")) {
                    return (
                      <blockquote
                        key={idx}
                        className="border-l-4 border-[#8b2f2b] bg-[#f7efd6]/50 p-4 font-serif italic text-[#4a3a2a]"
                      >
                        {trimmed.replace(/^>\s+/, "")}
                      </blockquote>
                    );
                  }
                  if (trimmed.startsWith("- ")) {
                    return (
                      <ul key={idx} className="list-disc pl-5 space-y-1">
                        {trimmed.split("\n").map((line, lIdx) => (
                          <li key={lIdx}>{line.replace(/^-\s+/, "")}</li>
                        ))}
                      </ul>
                    );
                  }
                  const imageMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
                  if (imageMatch) {
                    const altText = imageMatch[1] || "Imagem da notícia";
                    const imageUrl = imageMatch[2];
                    return (
                      <figure key={idx} className="my-6 space-y-2 text-center">
                        <div className="relative mx-auto w-full overflow-hidden rounded border border-[#d8c38b] bg-white">
                          <img
                            src={imageUrl}
                            alt={altText}
                            className="mx-auto block h-auto w-full max-w-full object-contain"
                          />
                        </div>
                        {altText && altText !== "Imagem da notícia" && (
                          <figcaption className="text-xs font-semibold italic text-[#5a472c]/80">{altText}</figcaption>
                        )}
                      </figure>
                    );
                  }
                  const pdfDoc = parsePdfSyntax(trimmed);
                  if (pdfDoc) {
                    return (
                      <div key={idx} className="relative group">
                        <div className="absolute right-3 top-3 z-20 flex items-center gap-1.5 opacity-90 transition group-hover:opacity-100">
                          <button
                            type="button"
                            onClick={() => handleEditPdf(trimmed, pdfDoc)}
                            className="inline-flex items-center gap-1 rounded bg-[#0F3B63] px-2 py-1 text-[11px] font-bold text-white shadow hover:bg-[#1D5A8C]"
                            title="Editar este PDF"
                          >
                            <Edit3 size={13} />
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemovePdf(trimmed)}
                            className="inline-flex items-center gap-1 rounded bg-[#8B2F2B] px-2 py-1 text-[11px] font-bold text-white shadow hover:bg-[#6E2421]"
                            title="Remover este PDF da notícia"
                          >
                            <Trash2 size={13} />
                            Remover
                          </button>
                        </div>
                        <PdfDocumentCard
                          url={pdfDoc.url}
                          title={pdfDoc.title}
                          description={pdfDoc.description}
                          previewMode
                        />
                      </div>
                    );
                  }
                  return (
                    <p key={idx} className="leading-relaxed">
                      {trimmed}
                    </p>
                  );
                })}
              </div>
            ) : (
              <p className="italic text-[#5a472c]/60">Nenhum conteúdo escrito ainda para visualizar.</p>
            )}
            <textarea name={name} value={value} readOnly className="hidden" />
          </div>
        )}
      </div>
      <span className="text-xs leading-5 text-[#7a6543]">
        Use as marcações de títulos (##), negrito (**), citações (&gt;), imagens e listas. A página pública renderiza automaticamente com a tipografia oficial.
      </span>

      {isModalOpen ? (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/62 p-4 backdrop-blur-sm">
          <div className="flex max-h-[88vh] w-full max-w-6xl flex-col overflow-hidden border border-[#d8c38b] bg-[#f7efd6] text-[#171006] shadow-[0_28px_80px_rgba(0,0,0,.35)]">
            <div className="flex flex-col gap-4 border-b border-[#d8c38b] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.18em] text-[#8b2f2b]">Biblioteca de Mídia</p>
                <h3 className="mt-1 font-serif text-3xl font-black">Inserir Imagem no Texto</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="grid h-11 w-11 place-items-center border border-[#d8c38b] bg-white/70 transition hover:bg-white"
              >
                <X size={20} />
              </button>
            </div>

            <div className="flex flex-col gap-3 border-b border-[#d8c38b] p-4 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex flex-1 items-center gap-3 border border-[#d8c38b] bg-white/72 px-4 py-2.5 text-sm text-[#5a472c]">
                <Search size={17} />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  className="w-full bg-transparent outline-none"
                  placeholder="Buscar imagem..."
                />
              </label>

              <label className="inline-flex cursor-pointer items-center justify-center gap-2 bg-[#171006] px-4 py-2.5 text-xs font-black uppercase tracking-[0.12em] text-[#f4cf6a] transition hover:bg-[#2c2212]">
                {isUploading ? <Loader2 size={15} className="animate-spin" /> : <UploadCloud size={15} />}
                Enviar Imagem do Computador
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  disabled={isUploading}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleFileUpload(file);
                  }}
                />
              </label>
            </div>

            {uploadError ? <div className="bg-red-100 p-3 text-xs font-bold text-red-700">{uploadError}</div> : null}

            <div
              className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 sm:gap-3.5 sm:p-5 lg:grid-cols-6"
              style={{
                flex: "1 1 auto",
                minHeight: 0,
                overflowY: "auto",
                maxHeight: "calc(88vh - 160px)",
                gridAutoRows: "max-content",
                alignContent: "start",
              }}
            >
              {imageAssets.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => insertImageMarkup(asset.arquivo_url, asset.titulo ?? undefined)}
                  className="group relative flex w-full flex-col overflow-hidden rounded border border-[#d8c38b] bg-white/80 text-left transition hover:-translate-y-0.5 hover:border-[#8b2f2b] hover:bg-white hover:shadow-md"
                  style={{
                    minHeight: "215px",
                    height: "auto",
                    flexShrink: 0,
                    alignSelf: "start",
                  }}
                >
                  <span
                    className="relative block w-full overflow-hidden bg-[#171006]/5"
                    style={{
                      minHeight: "160px",
                      height: "160px",
                      width: "100%",
                      flexShrink: 0,
                      display: "block",
                    }}
                  >
                    <Image
                      src={asset.arquivo_url}
                      alt={asset.titulo ?? "Imagem da biblioteca"}
                      fill
                      sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 16vw"
                      className="object-contain p-2"
                      unoptimized
                    />
                  </span>
                  <span
                    className="flex flex-col justify-center border-t border-[#d8c38b]/40 bg-white/90 p-2"
                    style={{
                      minHeight: "48px",
                      flexShrink: 0,
                      width: "100%",
                    }}
                  >
                    <span className="block truncate text-[9px] font-black uppercase tracking-wider text-[#8b2f2b]">
                      {asset.pasta ?? "noticias"}
                    </span>
                    <span className="mt-0.5 block truncate text-xs font-semibold leading-tight text-[#171006]" title={asset.titulo ?? ""}>
                      {asset.titulo ?? "Sem título"}
                    </span>
                  </span>
                </button>
              ))}
            </div>

            {imageAssets.length === 0 ? (
              <div className="p-10 text-center text-[#5a472c]">
                Nenhuma imagem encontrada. Utilize o botão acima para enviar uma imagem.
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* PDF Insertion Modal */}
      {isPdfModalOpen ? (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden border border-[#D4A24C] bg-[#f7efd6] text-[#171006] shadow-[0_28px_80px_rgba(0,0,0,.4)]">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#d8c38b] bg-white/70 p-5">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.18em] text-[#0F3B63]">
                  {editingPdfOriginalSyntax ? "Atualização de Documento" : "Documentos e Editais"}
                </p>
                <h3 className="mt-1 font-serif text-2xl sm:text-3xl font-black text-[#0F3B63]">
                  {editingPdfOriginalSyntax ? "Editar Documento PDF" : "Inserir Documento PDF"}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsPdfModalOpen(false);
                  setEditingPdfOriginalSyntax(null);
                }}
                className="grid h-11 w-11 place-items-center border border-[#d8c38b] bg-white transition hover:bg-[#F4F6F8]"
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
              {pdfUploadError ? (
                <div className="rounded border border-red-300 bg-red-100 p-3 text-xs font-bold text-red-700">
                  {pdfUploadError}
                </div>
              ) : null}

              {/* Document Details form */}
              <div className="rounded-lg border border-[#d8c38b] bg-white/90 p-5 space-y-4 shadow-xs">
                <h4 className="text-xs font-black uppercase tracking-[0.14em] text-[#8b2f2b]">
                  1. Detalhes do Documento a Inserir
                </h4>

                <label className="grid gap-1.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#5a472c]">
                    Título do Documento <span className="text-red-600">*</span>
                  </span>
                  <input
                    type="text"
                    value={pdfTitle}
                    onChange={(e) => setPdfTitle(e.target.value)}
                    placeholder="Ex: Edital da 126ª Assembleia Geral Ordinária (AGO)"
                    className="border border-[#d8c38b] bg-[#fffaf0] px-3.5 py-2.5 text-sm font-semibold outline-none focus:border-[#0F3B63]"
                  />
                </label>

                <label className="grid gap-1.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#5a472c]">
                    Descrição Adicional (Opcional)
                  </span>
                  <input
                    type="text"
                    value={pdfDescription}
                    onChange={(e) => setPdfDescription(e.target.value)}
                    placeholder="Ex: Documento oficial contendo diretrizes, horários e normas de convocação."
                    className="border border-[#d8c38b] bg-[#fffaf0] px-3.5 py-2.5 text-sm outline-none focus:border-[#0F3B63]"
                  />
                </label>

                {selectedPdfUrl ? (
                  <div className="rounded border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-900 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <span className="font-bold uppercase tracking-wider block text-emerald-800">
                        ✓ Arquivo PDF Selecionado
                      </span>
                      <span className="truncate block font-mono text-[11px] text-emerald-700 mt-0.5">
                        {selectedPdfUrl}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedPdfUrl("")}
                      className="text-xs font-bold text-red-600 underline shrink-0 hover:text-red-800"
                    >
                      Trocar
                    </button>
                  </div>
                ) : null}
              </div>

              {/* Select or Upload PDF */}
              <div className="space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-[0.14em] text-[#0F3B63]">
                      2. Selecionar da Biblioteca ou Fazer Upload
                    </h4>
                    <p className="text-xs text-[#5a472c]">Arquivos até 25 MB. O documento fica disponível para download público.</p>
                  </div>

                  <label className="inline-flex cursor-pointer items-center justify-center gap-2 bg-[#0F3B63] px-4 py-2.5 text-xs font-black uppercase tracking-[0.12em] text-white transition hover:bg-[#1D5A8C]">
                    {isPdfUploading ? <Loader2 size={15} className="animate-spin" /> : <UploadCloud size={15} />}
                    {isPdfUploading ? "Enviando PDF..." : "Fazer Upload de Novo PDF"}
                    <input
                      ref={pdfFileInputRef}
                      type="file"
                      accept="application/pdf,.pdf"
                      className="hidden"
                      disabled={isPdfUploading}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handlePdfUpload(file);
                      }}
                    />
                  </label>
                </div>

                {/* Filter existing PDFs */}
                <div className="flex items-center gap-2 border border-[#d8c38b] bg-white/80 px-3.5 py-2">
                  <Search size={16} className="text-[#5a472c]" />
                  <input
                    type="text"
                    value={pdfQuery}
                    onChange={(e) => setPdfQuery(e.target.value)}
                    placeholder="Buscar PDF existente na biblioteca..."
                    className="w-full bg-transparent text-xs outline-none"
                  />
                </div>

                {/* PDF Library List */}
                <div className="max-h-56 overflow-y-auto space-y-2 rounded border border-[#d8c38b] bg-white/60 p-2">
                  {pdfAssets.length > 0 ? (
                    pdfAssets.map((asset) => {
                      const isSelected = selectedPdfUrl === asset.arquivo_url;
                      return (
                        <div
                          key={asset.id}
                          onClick={() => {
                            setSelectedPdfUrl(asset.arquivo_url);
                            if (!pdfTitle.trim()) {
                              setPdfTitle(asset.titulo ?? "Documento PDF");
                            }
                          }}
                          className={`flex cursor-pointer items-center justify-between gap-3 rounded border p-3 transition ${
                            isSelected
                              ? "border-[#0F3B63] bg-[#0F3B63]/10 ring-2 ring-[#0F3B63]"
                              : "border-[#d8c38b]/60 bg-white hover:border-[#0F3B63] hover:bg-white"
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="grid h-9 w-9 shrink-0 place-items-center rounded bg-[#8B2F2B]/10 text-[#8B2F2B]">
                              <FileText size={18} />
                            </div>
                            <div className="min-w-0">
                              <span className="block truncate font-bold text-xs text-[#0F3B63]">
                                {asset.titulo ?? "Documento sem título"}
                              </span>
                              <span className="block truncate font-mono text-[10px] text-[#5a472c]">
                                {asset.pasta ?? "geral"} • {asset.arquivo_url}
                              </span>
                            </div>
                          </div>
                          {isSelected ? (
                            <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#0F3B63] text-white">
                              <Check size={14} strokeWidth={3} />
                            </span>
                          ) : (
                            <span className="text-[11px] font-bold text-[#0F3B63] uppercase tracking-wider">
                              Selecionar
                            </span>
                          )}
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-6 text-center text-xs text-[#5a472c]">
                      Nenhum arquivo PDF encontrado na biblioteca. Utilize o botão acima para enviar um novo PDF do seu computador.
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between border-t border-[#d8c38b] bg-white/80 p-4">
              <button
                type="button"
                onClick={() => {
                  setIsPdfModalOpen(false);
                  setEditingPdfOriginalSyntax(null);
                }}
                className="border border-[#d8c38b] bg-white px-5 py-2.5 text-xs font-black uppercase tracking-wider text-[#5a472c] transition hover:bg-[#F4F6F8]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={!selectedPdfUrl || !pdfTitle.trim()}
                onClick={() => savePdfMarkup(selectedPdfUrl, pdfTitle, pdfDescription)}
                className="inline-flex items-center gap-2 bg-[#8b2f2b] px-6 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-xs transition hover:bg-[#6e2421] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Check size={16} />
                {editingPdfOriginalSyntax ? "Salvar Alterações do PDF" : "Inserir PDF na Notícia"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
