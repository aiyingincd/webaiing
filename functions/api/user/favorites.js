async function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

async function getSession(request, env) {
  const auth = request.headers.get("Authorization") || "";
  const token = auth.replace("Bearer ", "");
  if (!token) return null;
  const raw = await env.BOOKS_KV.get(`session:${token}`);
  if (!raw) return null;
  return JSON.parse(raw);
}

// GET /api/user/favorites — 获取服务端收藏
// PUT /api/user/favorites — 同步收藏到服务端
export async function onRequest(context) {
  const { request, env } = context;
  const session = await getSession(request, env);
  if (!session) return json({ error: "未登录" }, 401);

  const key = `favs:${session.username}`;

  if (request.method.toUpperCase() === "GET") {
    const raw = await env.BOOKS_KV.get(key);
    return json(raw ? JSON.parse(raw) : []);
  }

  if (request.method.toUpperCase() === "PUT") {
    let body;
    try { body = await request.json(); } catch { return json({ error: "无效的请求体" }, 400); }
    if (!Array.isArray(body)) return json({ error: "收藏列表格式错误" }, 400);
    await env.BOOKS_KV.put(key, JSON.stringify(body));
    return json({ success: true });
  }

  return json({ error: "Method Not Allowed" }, 405);
}
