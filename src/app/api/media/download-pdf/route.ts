import { NextResponse } from "next/server";

const allowedHosts = [
  "wtifljxpoinpbzyugrfc.supabase.co",
  "comieadepa.org",
  "www.comieadepa.org",
];

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const targetUrl = searchParams.get("url");
  const rawFileName = searchParams.get("filename") || "documento.pdf";

  if (!targetUrl) {
    return new Response("URL não informada.", { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(targetUrl);
  } catch {
    return new Response("URL inválida.", { status: 400 });
  }

  // Validação estrita de host permitido (somente Supabase e domínio oficial)
  if (!allowedHosts.includes(parsed.hostname.toLowerCase())) {
    return new Response("Host não autorizado para download.", { status: 403 });
  }

  // Sanitiza nome do arquivo para Content-Disposition
  const cleanFileName = rawFileName
    .replace(/["\r\n\/\\]/g, "")
    .trim() || "documento.pdf";
  const finalFileName = cleanFileName.toLowerCase().endsWith(".pdf")
    ? cleanFileName
    : `${cleanFileName}.pdf`;

  try {
    const upstreamRes = await fetch(targetUrl, {
      cache: "no-store",
    });

    if (!upstreamRes.ok) {
      return new Response(`Erro ao carregar documento (${upstreamRes.status}).`, { status: upstreamRes.status });
    }

    const contentType = upstreamRes.headers.get("content-type") || "application/pdf";
    const headers = new Headers();
    headers.set("Content-Type", contentType);
    // Força download nativo com nome apropriado
    headers.set(
      "Content-Disposition",
      `attachment; filename="${encodeURIComponent(finalFileName)}"; filename*=UTF-8''${encodeURIComponent(finalFileName)}`
    );
    headers.set("Cache-Control", "public, max-age=3600");

    const contentLength = upstreamRes.headers.get("content-length");
    if (contentLength) {
      headers.set("Content-Length", contentLength);
    }

    return new Response(upstreamRes.body, {
      status: 200,
      headers,
    });
  } catch (err) {
    console.error("Erro no proxy de download de PDF:", err);
    // Em caso de falha de rede da função, redireciona para a URL direta como fallback
    return NextResponse.redirect(targetUrl, 307);
  }
}
