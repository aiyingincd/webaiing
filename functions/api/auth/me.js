async function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

// GET /api/auth/me — 获取当前登录用户
export async function onRequest(context) {
  const { request, env } = context;
  if (request.method.toUpperCase() !== "GET") return json({ error: "Method Not Allowed" }, 405);

  const auth = request.headers.get("Authorization") || "";
  const token = auth.replace("Bearer ", "");
  if (!token) return json({ error: "未登录" }, 401);

  const raw = await env.BOOKS_KV.get(`session:${token}`);
  if (!raw) return json({ error: "登录已过期" }, 401);

  const session = JSON.parse(raw);
  // 刷新过期时间
  await env.BOOKS_KV.put(`session:${token}`, JSON.stringify({
    ...session,
    refreshedAt: new Date().toISOString(),
  }), { expirationTtl: 30 * 24 * 3600 });

  return json({ username: session.username });
}
