const grid = document.querySelector("#book-grid");
const search = document.querySelector("#search");
const emptyState = document.querySelector("#empty-state");
const sectionEyebrow = document.querySelector("#section-eyebrow");
const libraryTitle = document.querySelector("#library-title");
const searchBox = document.querySelector("#search-box");
const navProfileLabel = document.querySelector("#nav-profile-label");
let books = [];
let currentTab = "home";
let user = null; // { token, username } or null

const formatNumber = (number) => new Intl.NumberFormat("zh-CN").format(number);

// ===== 用户认证 =====
function getAuth() {
  const token = localStorage.getItem("auth-token");
  const username = localStorage.getItem("auth-username");
  return token && username ? { token, username } : null;
}

async function checkAuth() {
  const auth = getAuth();
  if (!auth) { user = null; return; }
  try {
    const resp = await fetch("/api/auth/me", {
      headers: { "Authorization": `Bearer ${auth.token}` },
    });
    if (resp.ok) {
      user = auth;
    } else {
      localStorage.removeItem("auth-token");
      localStorage.removeItem("auth-username");
      user = null;
    }
  } catch { user = auth; } // 离线时保留本地登录状态
}

function updateProfileTab() {
  if (user) {
    navProfileLabel.textContent = user.username.length > 4
      ? user.username.slice(0, 4) + "…" : user.username;
  } else {
    navProfileLabel.textContent = "我的";
  }
}

// ===== 收藏（本地 + 服务端同步） =====
function getLocalFavorites() {
  try { return JSON.parse(localStorage.getItem("favorites") || "[]"); }
  catch { return []; }
}

function saveLocalFavorites(list) {
  localStorage.setItem("favorites", JSON.stringify(list));
}

async function getServerFavorites() {
  if (!user) return [];
  try {
    const resp = await fetch("/api/user/favorites", {
      headers: { "Authorization": `Bearer ${user.token}` },
    });
    return resp.ok ? await resp.json() : [];
  } catch { return []; }
}

async function saveServerFavorites(list) {
  if (!user) return;
  try {
    await fetch("/api/user/favorites", {
      method: "PUT",
      headers: { "Authorization": `Bearer ${user.token}`, "Content-Type": "application/json" },
      body: JSON.stringify(list),
    });
  } catch {}
}

async function getFavorites() {
  if (user) return await getServerFavorites();
  return getLocalFavorites();
}

async function toggleFavorite(id) {
  const list = user ? await getServerFavorites() : getLocalFavorites();
  const idx = list.indexOf(id);
  if (idx >= 0) list.splice(idx, 1); else list.push(id);
  if (user) { await saveServerFavorites(list); }
  saveLocalFavorites(list); // 本地始终同步一份
}

async function isFavorite(id) {
  const list = user ? await getServerFavorites() : getLocalFavorites();
  return list.includes(id);
}

// ===== 进度 =====
function getProgress(id) {
  const value = Number(localStorage.getItem(`reading-progress:${id}`) || 0);
  return Math.max(0, Math.min(100, value));
}

// ===== 封面 =====
function coverHtml(book) {
  if (book.cover) {
    return `<img class="cover-image" src="/api/covers/${encodeURIComponent(book.id)}" alt="" loading="lazy" />`;
  }
  const shortTitle = book.title.length > 18 ? book.title.slice(0, 18) + "…" : book.title;
  return `<div class="cover-default">
    <span class="cover-mark">G</span>
    <span class="cover-title-text">${shortTitle}</span>
    <span class="cover-type-tag">${book.type}</span>
    <span class="cover-deco-line"></span>
  </div>`;
}

// ===== 卡片 =====
async function makeCard(book) {
  const card = document.createElement("article");
  card.className = `book-card palette-${book.palette}`;

  const link = document.createElement("a");
  link.className = "cover-link";
  link.href = `reader.html?book=${encodeURIComponent(book.id)}&source=${book.source || "static"}`;
  link.setAttribute("aria-label", `阅读《${book.title}》`);

  const cover = document.createElement("div");
  cover.className = "book-cover";
  cover.innerHTML = coverHtml(book);

  const favBtn = document.createElement("button");
  const fav = await isFavorite(book.id);
  favBtn.className = `fav-btn${fav ? " fav-active" : ""}`;
  favBtn.setAttribute("aria-label", fav ? "取消收藏" : "收藏");
  favBtn.innerHTML = `<svg viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;
  favBtn.addEventListener("click", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    await toggleFavorite(book.id);
    const nowFav = await isFavorite(book.id);
    favBtn.classList.toggle("fav-active", nowFav);
    favBtn.setAttribute("aria-label", nowFav ? "取消收藏" : "收藏");
    if (currentTab === "favorites") renderBooks(await filtered());
  });
  cover.append(favBtn);
  link.append(cover);

  const info = document.createElement("div");
  info.className = "book-info";

  const labels = document.createElement("div");
  labels.className = "book-labels";
  labels.innerHTML = `<span>${book.type}</span>${book.adult ? '<span class="adult-label">内容提示</span>' : ""}`;

  const title = document.createElement("h3");
  const titleLink = document.createElement("a");
  titleLink.href = link.href;
  titleLink.textContent = book.title;
  title.append(titleLink);

  const description = document.createElement("p");
  description.className = "book-description";
  description.textContent = book.description;

  const details = document.createElement("div");
  details.className = "book-details";
  details.innerHTML = `<span>${formatNumber(book.characters)} 字</span><span>约 ${book.minutes} 分钟</span>`;

  const progress = getProgress(book.id);
  if (progress > 0) {
    const progressWrap = document.createElement("div");
    progressWrap.className = "card-progress";
    progressWrap.innerHTML = `<span style="width:${progress}%"></span>`;
    progressWrap.setAttribute("aria-label", `已阅读 ${Math.round(progress)}%`);
    info.append(labels, title, description, details, progressWrap);
  } else {
    info.append(labels, title, description, details);
  }

  card.append(link, info);
  return card;
}

async function renderBooks(items) {
  const cards = await Promise.all(items.map(makeCard));
  grid.replaceChildren(...cards);
  emptyState.hidden = items.length > 0;
  if (items.length === 0) {
    emptyState.textContent = currentTab === "favorites" ? "还没有收藏任何论文。" : "没有找到相关论文。";
  }
}

function updateSectionHeading() {
  if (currentTab === "favorites") {
    sectionEyebrow.textContent = "MY FAVORITES";
    libraryTitle.textContent = "我的收藏";
    searchBox.style.display = "none";
  } else {
    sectionEyebrow.textContent = "LATEST ISSUE";
    libraryTitle.textContent = "最新期刊";
    searchBox.style.display = "";
  }
}

async function filtered() {
  if (currentTab === "favorites") {
    const favs = await getFavorites();
    return books.filter((b) => favs.includes(b.id));
  }
  return books;
}

async function switchTab(tab) {
  if (tab === "profile") {
    if (user) {
      // 已登录：退出登录
      if (confirm(`当前登录：${user.username}\n\n确定要退出登录吗？`)) {
        localStorage.removeItem("auth-token");
        localStorage.removeItem("auth-username");
        user = null;
        updateProfileTab();
        switchTab("home");
      }
    } else {
      window.location.href = "login.html";
    }
    return;
  }

  currentTab = tab;
  document.querySelectorAll(".nav-item").forEach((el) => {
    el.classList.toggle("active", el.dataset.tab === tab);
  });
  updateSectionHeading();
  search.value = "";
  renderBooks(await filtered());
  document.querySelector("#library").scrollIntoView({ behavior: "smooth" });
}

async function loadLibrary() {
  try {
    const results = await Promise.allSettled([
      fetch("books/catalog.json?v=20260716-5")
        .then((r) => r.ok ? r.json() : Promise.reject())
        .then((list) => list.map((b) => ({ ...b, source: "static" })))
        .catch(() => []),
      fetch("/api/books")
        .then((r) => r.ok ? r.json() : Promise.reject())
        .then((list) => list.map((b) => ({ ...b, source: "api" })))
        .catch(() => []),
    ]);

    const staticBooks = results[0].status === "fulfilled" ? results[0].value : [];
    const apiBooks = results[1].status === "fulfilled" ? results[1].value : [];

    books = [...staticBooks, ...apiBooks];
    document.querySelector("#book-count").textContent = books.length;
    document.querySelector("#word-count").textContent = formatNumber(
      books.reduce((sum, book) => sum + book.characters, 0),
    );
    renderBooks(books);
  } catch (error) {
    grid.innerHTML = '<p class="loading-message">期刊加载失败，请刷新页面后重试。</p>';
  }
}

search.addEventListener("input", async () => {
  const keyword = search.value.trim().toLocaleLowerCase("zh-CN");
  const source = currentTab === "favorites" ? await filtered() : books;
  renderBooks(
    source.filter((book) =>
      `${book.title} ${book.description}`.toLocaleLowerCase("zh-CN").includes(keyword),
    ),
  );
});

// 底部导航
document.querySelectorAll(".nav-item").forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

document.querySelector("#year").textContent = new Date().getFullYear();

// 初始化
(async () => {
  await checkAuth();
  updateProfileTab();
  loadLibrary();
})();
