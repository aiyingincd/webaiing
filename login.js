const tabLogin = document.querySelector("#tab-login");
const tabRegister = document.querySelector("#tab-register");
const loginForm = document.querySelector("#login-form");
const registerForm = document.querySelector("#register-form");
const loginError = document.querySelector("#login-error");
const registerError = document.querySelector("#register-error");
const registerSuccess = document.querySelector("#register-success");

// 标签切换
tabLogin.addEventListener("click", () => {
  tabLogin.classList.add("active");
  tabRegister.classList.remove("active");
  loginForm.hidden = false;
  registerForm.hidden = true;
  loginError.hidden = true;
});
tabRegister.addEventListener("click", () => {
  tabRegister.classList.add("active");
  tabLogin.classList.remove("active");
  registerForm.hidden = false;
  loginForm.hidden = true;
  registerError.hidden = true;
  registerSuccess.hidden = true;
});

function saveAuth(token, username) {
  localStorage.setItem("auth-token", token);
  localStorage.setItem("auth-username", username);
}

// 登录
loginForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  loginError.hidden = true;

  const username = document.querySelector("#login-username").value.trim();
  const password = document.querySelector("#login-password").value;

  if (!username || !password) {
    loginError.textContent = "请填写用户名和密码";
    loginError.hidden = false;
    return;
  }

  try {
    const resp = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = await resp.json();

    if (!resp.ok) {
      loginError.textContent = data.error || "登录失败";
      loginError.hidden = false;
      return;
    }

    saveAuth(data.token, data.username);
    // 同步本地收藏到服务端
    syncLocalFavorites(data.token);
    window.location.href = "index.html";
  } catch {
    loginError.textContent = "网络错误，请重试";
    loginError.hidden = false;
  }
});

// 注册
registerForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  registerError.hidden = true;
  registerSuccess.hidden = true;

  const username = document.querySelector("#reg-username").value.trim();
  const password = document.querySelector("#reg-password").value;

  if (!username || !password) {
    registerError.textContent = "请填写用户名和密码";
    registerError.hidden = false;
    return;
  }
  if (password.length < 6) {
    registerError.textContent = "密码至少需要 6 个字符";
    registerError.hidden = false;
    return;
  }

  try {
    const resp = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const data = await resp.json();

    if (!resp.ok) {
      registerError.textContent = data.error || "注册失败";
      registerError.hidden = false;
      return;
    }

    saveAuth(data.token, data.username);
    syncLocalFavorites(data.token);
    registerSuccess.textContent = "注册成功，正在跳转……";
    registerSuccess.hidden = false;
    setTimeout(() => { window.location.href = "index.html"; }, 800);
  } catch {
    registerError.textContent = "网络错误，请重试";
    registerError.hidden = false;
  }
});

async function syncLocalFavorites(token) {
  try {
    const local = JSON.parse(localStorage.getItem("favorites") || "[]");
    if (local.length === 0) return;
    const resp = await fetch("/api/user/favorites", {
      method: "GET",
      headers: { "Authorization": `Bearer ${token}` },
    });
    const server = resp.ok ? await resp.json() : [];
    const merged = [...new Set([...server, ...local])];
    await fetch("/api/user/favorites", {
      method: "PUT",
      headers: { "Authorization": `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(merged),
    });
  } catch {}
}

// 如果已经登录，直接跳回首页
if (localStorage.getItem("auth-token")) {
  window.location.href = "index.html";
}
