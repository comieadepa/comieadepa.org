import {
  createAuditLog,
  hasSupabaseAdminConfig,
  insertSupabaseRow,
  slugify,
} from "@/lib/supabase-admin";
import { canPerformAdminAction, resolveAdminRoleFromHeaders } from "@/lib/admin-permissions";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://wtifljxpoinpbzyugrfc.supabase.co";
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const mediaBucket = process.env.SUPABASE_MEDIA_BUCKET ?? "cms-media";

export async function POST(request: Request) {
  if (!hasSupabaseAdminConfig() || !serviceRoleKey) {
    return Response.json({ error: "Configuração do Supabase ausente." }, { status: 500 });
  }

  const role = resolveAdminRoleFromHeaders(request.headers);
  if (!canPerformAdminAction(role, "midia", "upload")) {
    return Response.json({ error: "Sem permissão para enviar arquivos." }, { status: 403 });
  }

  try {
    const body = await request.json();
    const { action, filename, fileType, fileSize, title, folder, objectPath, publicUrl } = body;

    // STEP 1: Request upload signature
    if (action === "sign") {
      if (!filename || typeof filename !== "string") {
        return Response.json({ error: "Nome do arquivo não informado." }, { status: 400 });
      }

      const size = Number(fileSize) || 0;
      const maxSizeBytes = 25 * 1024 * 1024; // 25 MB
      if (size > maxSizeBytes) {
        return Response.json({ error: "O arquivo excede o limite máximo de 25 MB." }, { status: 400 });
      }

      const cleanFolder = slugify(folder || "noticias") || "noticias";
      const parts = filename.split(".");
      const extension = (parts.length > 1 ? parts.pop()?.toLowerCase() : "") || "bin";
      const baseName = slugify(parts.join(".") || "arquivo") || "arquivo";
      const finalFileName = `${baseName}.${extension}`;

      const isPdf = extension === "pdf" || fileType === "application/pdf";
      const isImage = /^(jpe?g|png|webp|gif|svg)$/i.test(extension) || (typeof fileType === "string" && fileType.startsWith("image/"));

      if (!isPdf && !isImage) {
        return Response.json({ error: "Apenas arquivos PDF ou imagens (JPEG, PNG, WebP, GIF, SVG) são permitidos." }, { status: 400 });
      }

      const newObjectPath = `${cleanFolder}/${Date.now()}-${finalFileName}`;
      const encodedPath = newObjectPath.split("/").map(encodeURIComponent).join("/");

      // Generate signed upload URL via Supabase Storage Admin API
      const signRes = await fetch(`${supabaseUrl}/storage/v1/object/upload/sign/${mediaBucket}/${encodedPath}`, {
        method: "POST",
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ expiresIn: 900 }), // 15 minutos
      });

      if (!signRes.ok) {
        const errorText = await signRes.text();
        return Response.json({ error: errorText || "Erro ao gerar autorização de upload." }, { status: 500 });
      }

      const signData = await signRes.json();
      const signedUploadUrl = signData.url
        ? `${supabaseUrl}/storage/v1${signData.url}`
        : `${supabaseUrl}/storage/v1/object/upload/sign/${mediaBucket}/${encodedPath}?token=${signData.token}`;

      const generatedPublicUrl = `${supabaseUrl}/storage/v1/object/public/${mediaBucket}/${encodedPath}`;

      return Response.json({
        ok: true,
        signedUploadUrl,
        token: signData.token,
        objectPath: newObjectPath,
        publicUrl: generatedPublicUrl,
      });
    }

    // STEP 2: Confirm upload and record in cms_media_assets
    if (action === "confirm") {
      if (!publicUrl || !objectPath) {
        return Response.json({ error: "Dados incompletos para confirmação do upload." }, { status: 400 });
      }

      const isImage = typeof fileType === "string" && fileType.startsWith("image/");
      const assetType = isImage ? fileType : (fileType || "application/pdf");
      const defaultTitle = isImage ? "Imagem" : "Documento PDF";
      const docTitle = (title && typeof title === "string" ? title.trim() : "") || defaultTitle;
      const cleanFolder = slugify(folder || "noticias") || "noticias";

      const inserted = (await insertSupabaseRow("cms_media_assets", {
        titulo: docTitle,
        arquivo_url: publicUrl,
        tipo: assetType,
        pasta: cleanFolder,
      })) as Array<{ id?: string; titulo?: string }>;

      const assetId = inserted[0]?.id;

      await createAuditLog({
        request,
        action: isImage ? "upload_imagem_direct" : "upload_pdf_direct",
        entity: "midia",
        entityId: assetId,
        entityTitle: docTitle,
        metadata: { tipo: assetType, pasta: cleanFolder, url: publicUrl },
      });

      return Response.json({
        ok: true,
        id: assetId,
        titulo: docTitle,
        url: publicUrl,
        tipo: assetType,
        pasta: cleanFolder,
      });
    }

    return Response.json({ error: "Ação não suportada." }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Erro interno no processamento do upload.";
    return Response.json({ error: msg }, { status: 500 });
  }
}
