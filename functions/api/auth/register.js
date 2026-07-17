async function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

function toHex(buf) {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hashPassword(password, salt) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(password), { name: "PBKDF2" }, false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: enc.encode(salt), iterations: 100000, hash: "SHA-256" },
    key, 256,
  );
  return toHex(bits);
}

function generateToken() {
  return toHex(crypto.getRandomValues(new Uint8Array(32)));
}

// POST /api/auth/register
export async function onRequest(context) {
  const { request, env } = context;
  if (request.method.toUpperCase() !== "POST") return json({ error: "Method Not Allowed" }, 405);

  let body;
  try { body = await request.json(); } catch { return json({ error: "无效的请求体" }, 400); }

  const username = (body.username || "").trim();
  const password = (body.password || "");

  if (!username || !password) return json({ error: "用户名和密码不能为空" }, 400);
  if (username.length < 2 || username.length > 20) return json({ error: "用户名需 2-20 个字符" }, 400);
  if (!/^[\w\u4e00-\u9fff]{2,20}$/.test(username)) return json({ error: "用户名只能包含中文、字母、数字和下划线" }, 400);
  if (password.length < 6 || password.length > 100) return json({ error: "密码需 6-100 个字符" }, 400);

  const existing = await env.BOOKS_KV.get(`user:${username}`);
  if (existing) return json({ error: "用户名已被注册" }, 409);

  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
  const passwordHash = await hashPassword(password, salt);

  await env.BOOKS_KV.put(`user:${username}`, JSON.stringify({
    username,
    passwordHash,
    salt,
    createdAt: new Date().toISOString(),
  }));

  const token = generateToken();
  await env.BOOKS_KV.put(`session:${token}`, JSON.stringify({
    username,
    createdAt: new Date().toISOString(),
  }), { expirationTtl: 30 * 24 * 3600 }); // 30 天过期

  return json({ token, username }, 201);
}
