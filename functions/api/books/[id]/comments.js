async function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function generateId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)))
    .map((b) => b.toString(36)).join("");
}

async function getSession(request, env) {
  const auth = request.headers.get("Authorization") || "";
  const token = auth.replace("Bearer ", "");
  if (!token) return null;
  const raw = await env.BOOKS_KV.get(`session:${token}`);
  return raw ? JSON.parse(raw) : null;
}

// GET /api/books/:id/comments — 获取评论列表
async function getComments(bookId, env) {
  const raw = await env.BOOKS_KV.get(`comments:${bookId}`);
  return json(raw ? JSON.parse(raw) : []);
}

// POST /api/books/:id/comments — 发表评论（需登录）
async function postComment(bookId, request, env) {
  const session = await getSession(request, env);
  if (!session) return json({ error: "请先登录" }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ error: "无效的请求体" }, 400); }

  const content = (body.content || "").trim();
  if (!content) return json({ error: "评论不能为空" }, 400);
  if (content.length > 2000) return json({ error: "评论不能超过 2000 字" }, 400);

  const raw = await env.BOOKS_KV.get(`comments:${bookId}`);
  const comments = raw ? JSON.parse(raw) : [];

  const comment = {
    id: generateId(),
    username: session.username,
    bookId,
    content,
    createdAt: new Date().toISOString(),
  };

  comments.unshift(comment);
  await env.BOOKS_KV.put(`comments:${bookId}`, JSON.stringify(comments));

  return json(comment, 201);
}

export async function onRequest(context) {
  const { request, env, params } = context;
  const bookId = params.id;
  const method = request.method.toUpperCase();

  if (method === "GET") return getComments(bookId, env);
  if (method === "POST") return postComment(bookId, request, env);

  return json({ error: "Method Not Allowed" }, 405);
}
