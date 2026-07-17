async function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function generateId(title) {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  const suffix = Date.now().toString(36);
  return `${slug}-${suffix}`;
}

function parseParagraphs(text) {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split(/\n{2,}/)
    .map((p) => p.replace(/\n/g, "").trim())
    .filter((p) => p.length > 0);
}

function countChinese(text) {
  const chinese = text.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g);
  return chinese ? chinese.length : 0;
}

// GET /api/books — 返回所有已审核通过的书籍列表
async function listBooks(env) {
  const raw = await env.BOOKS_KV.get("catalog");
  const catalog = raw ? JSON.parse(raw) : [];
  const approved = catalog
    .filter((b) => b.status === "approved")
    .map(({ paragraphs, content, coverDataUrl, ...meta }) => ({
      ...meta,
      cover: meta.cover ? true : false,
    }));
  return json(approved);
}

// POST /api/books — 提交新书
async function submitBook(request, env) {
  const formData = await request.formData();
  const title = formData.get("title")?.trim();
  const description = formData.get("description")?.trim();
  const type = formData.get("type")?.trim();
  const uploadedBy = formData.get("uploadedBy")?.trim() || "匿名";
  const contentFile = formData.get("content");
  const coverFile = formData.get("cover");

  if (!title || !description || !type || !contentFile) {
    return json({ error: "缺少必填字段：标题、简介、类型、正文文件" }, 400);
  }

  if (title.length > 200) return json({ error: "标题过长" }, 400);
  if (description.length > 1000) return json({ error: "简介过长" }, 400);

  const text = await contentFile.text();
  const paragraphs = parseParagraphs(text);
  if (paragraphs.length === 0) return json({ error: "正文内容为空" }, 400);

  const fullText = paragraphs.join("");
  const characters = countChinese(fullText);
  const minutes = Math.max(1, Math.ceil(characters / 500));

  const id = generateId(title);
  let hasCover = false;

  // 处理封面图片 → 转 base64 存 KV
  if (coverFile && coverFile.size > 0) {
    const maxSize = (Number(env.MAX_COVER_SIZE_MB) || 2) * 1024 * 1024;
    if (coverFile.size > maxSize) {
      return json({ error: `封面文件不能超过 ${Number(env.MAX_COVER_SIZE_MB) || 2}MB` }, 400);
    }

    const coverExt = coverFile.name.split(".").pop().toLowerCase();
    if (!["jpg", "jpeg", "png", "webp"].includes(coverExt)) {
      return json({ error: "封面仅支持 jpg/png/webp 格式" }, 400);
    }

    const mime = coverFile.type || `image/${coverExt === "jpg" ? "jpeg" : coverExt}`;
    const bytes = await coverFile.arrayBuffer();
    const base64 = btoa(String.fromCharCode(...new Uint8Array(bytes)));
    const dataUrl = `data:${mime};base64,${base64}`;

    // KV 单值限制约 25MB，base64 编码后会膨胀约 33%
    if (dataUrl.length > 20 * 1024 * 1024) {
      return json({ error: "封面图片过大，请压缩后重新上传" }, 400);
    }

    await env.BOOKS_KV.put(`cover:${id}`, dataUrl);
    hasCover = true;
  }

  // 保存正文内容到 KV
  const contentJson = JSON.stringify({ paragraphs });
  await env.BOOKS_KV.put(`book:${id}`, contentJson);

  // 更新目录
  const bookMeta = {
    id,
    title,
    description,
    type,
    characters,
    minutes,
    adult: false,
    palette: Math.floor(Math.random() * 9),
    status: "pending",
    cover: hasCover,
    uploadedBy,
    submittedAt: new Date().toISOString(),
  };

  const raw = await env.BOOKS_KV.get("catalog");
  const catalog = raw ? JSON.parse(raw) : [];
  catalog.push(bookMeta);
  await env.BOOKS_KV.put("catalog", JSON.stringify(catalog));

  return json({ success: true, id, message: "书籍已提交，等待审核" }, 201);
}

export async function onRequest(context) {
  const { request, env } = context;
  const method = request.method.toUpperCase();

  if (method === "GET") return listBooks(env);
  if (method === "POST") return submitBook(request, env);

  return json({ error: "Method Not Allowed" }, 405);
}
