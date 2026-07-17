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

// GET /api/books/:id — 获取单本书完整内容
async function getBook(id, env) {
  const raw = await env.BOOKS_KV.get("catalog");
  const catalog = raw ? JSON.parse(raw) : [];
  const book = catalog.find((b) => b.id === id);
  if (!book) return json({ error: "书籍不存在" }, 404);

  if (book.status !== "approved") {
    const { paragraphs, ...meta } = book;
    return json(meta);
  }

  let paragraphs = [];
  try {
    const contentRaw = await env.BOOKS_KV.get(`book:${id}`);
    if (contentRaw) {
      const content = JSON.parse(contentRaw);
      paragraphs = content.paragraphs || [];
    }
  } catch (_) {}

  return json({ ...book, paragraphs });
}

// PUT /api/books/:id — 审核书籍
async function reviewBook(id, request, env) {
  if (!checkAdmin(request, env)) {
    return json({ error: "需要管理员权限" }, 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "无效的请求体" }, 400);
  }

  const { status } = body;
  if (!["approved", "rejected"].includes(status)) {
    return json({ error: "status 必须为 approved 或 rejected" }, 400);
  }

  const raw = await env.BOOKS_KV.get("catalog");
  if (!raw) return json({ error: "目录为空" }, 404);

  const catalog = JSON.parse(raw);
  const book = catalog.find((b) => b.id === id);
  if (!book) return json({ error: "书籍不存在" }, 404);

  book.status = status;
  book.reviewedAt = new Date().toISOString();

  if (status === "rejected") {
    // 清理 KV 中的书籍内容和封面
    await Promise.allSettled([
      env.BOOKS_KV.delete(`book:${id}`),
      book.cover ? env.BOOKS_KV.delete(`cover:${id}`) : Promise.resolve(),
    ]);
    const updated = catalog.filter((b) => b.id !== id);
    await env.BOOKS_KV.put("catalog", JSON.stringify(updated));
  } else {
    await env.BOOKS_KV.put("catalog", JSON.stringify(catalog));
  }

  return json({ success: true, status });
}

export async function onRequest(context) {
  const { request, env, params } = context;
  const id = params.id;
  const method = request.method.toUpperCase();

  if (method === "GET") return getBook(id, env);
  if (method === "PUT") return reviewBook(id, request, env);

  return json({ error: "Method Not Allowed" }, 405);
}
