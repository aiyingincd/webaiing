async function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function checkAdmin(request, env) {
  const auth = request.headers.get("Authorization") || "";
  const token = auth.replace("Bearer ", "");
  return token === env.ADMIN_PASSWORD;
}

// GET /api/books/pending — 获取待审核列表（管理员）
async function listPending(env) {
  const raw = await env.BOOKS_KV.get("catalog");
  const catalog = raw ? JSON.parse(raw) : [];
  const pending = catalog
    .filter((b) => b.status === "pending")
    .map(({ paragraphs, content, ...meta }) => meta);
  return json(pending);
}

export async function onRequest(context) {
  const { request, env } = context;
  const method = request.method.toUpperCase();

  if (method !== "GET") return json({ error: "Method Not Allowed" }, 405);
  if (!checkAdmin(request, env)) return json({ error: "需要管理员权限" }, 401);

  return listPending(env);
}
