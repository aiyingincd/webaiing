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

// POST /api/auth/login
export async function onRequest(context) {
  const { request, env } = context;
  if (request.method.toUpperCase() !== "POST") return json({ error: "Method Not Allowed" }, 405);

  let body;
  try { body = await request.json(); } catch { return json({ error: "无效的请求体" }, 400); }

  const username = (body.username || "").trim();
  const password = body.password || "";

  if (!username || !password) return json({ error: "用户名和密码不能为空" }, 400);

  const raw = await env.BOOKS_KV.get(`user:${username}`);
  if (!raw) return json({ error: "用户名或密码错误" }, 401);

  const user = JSON.parse(raw);
  const hash = await hashPassword(password, user.salt);
  if (hash !== user.passwordHash) return json({ error: "用户名或密码错误" }, 401);

  const token = generateToken();
  await env.BOOKS_KV.put(`session:${token}`, JSON.stringify({
    username,
    createdAt: new Date().toISOString(),
  }), { expirationTtl: 30 * 24 * 3600 });

  return json({ token, username });
}
