// GET /api/covers/:id — 从 KV 读取 base64 封面并返回图片
export async function onRequest(context) {
  const { env, params } = context;
  const id = params.id;

  const dataUrl = await env.BOOKS_KV.get(`cover:${id}`);
  if (!dataUrl) {
    return new Response("Not Found", { status: 404 });
  }

  // 解析 data:image/xxx;base64,...
  const commaPos = dataUrl.indexOf(",");
  if (commaPos === -1) {
    return new Response("Invalid cover data", { status: 500 });
  }

  const header = dataUrl.slice(0, commaPos);
  const base64 = dataUrl.slice(commaPos + 1);
  const mimeMatch = header.match(/data:(image\/\w+);/);
  const contentType = mimeMatch ? mimeMatch[1] : "image/jpeg";

  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Response(bytes, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch {
    return new Response("Invalid cover data", { status: 500 });
  }
}
