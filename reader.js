const params = new URLSearchParams(location.search);
const bookId = params.get("book");
const bookSource = params.get("source") || "static";
const root = document.documentElement;
const content = document.querySelector("#reader-content");
const textContainer = document.querySelector("#book-text");
const progressBar = document.querySelector("#progress-bar");
const warningDialog = document.querySelector("#content-warning");
const libraryDialog = document.querySelector("#library-dialog");
const toast = document.querySelector("#resume-toast");
const readerCover = document.querySelector("#reader-cover");
let currentBook;
let catalog = [];
let frameRequested = false;

const headingPattern = /^(第.{1,10}[章节卷部]|序言?$|楔子$|尾声$|后记$|[一二三四五六七八九十百]+[、.．])/;

function setTheme(theme) {
  root.dataset.theme = theme;
  localStorage.setItem("reader-theme", theme);
  document.querySelector("#theme-toggle").textContent = theme === "dark" ? "日间" : "夜间";
}

function setFontSize(size) {
  const next = Math.max(17, Math.min(28, size));
  root.style.setProperty("--reader-font-size", `${next}px`);
  localStorage.setItem("reader-font-size", String(next));
}

function updateProgress() {
  frameRequested = false;
  const scrollable = document.documentElement.scrollHeight - innerHeight;
  const progress = scrollable > 0 ? (scrollY / scrollable) * 100 : 0;
  const safeProgress = Math.max(0, Math.min(100, progress));
  progressBar.style.width = `${safeProgress}%`;
  if (currentBook) localStorage.setItem(`reading-progress:${currentBook.id}`, safeProgress.toFixed(2));
}

function requestProgressUpdate() {
  if (!frameRequested) {
    frameRequested = true;
    requestAnimationFrame(updateProgress);
  }
}

function restoreProgress() {
  const saved = Number(localStorage.getItem(`reading-progress:${currentBook.id}`) || 0);
  if (saved < 2 || saved > 98) return;
  requestAnimationFrame(() => {
    const scrollable = document.documentElement.scrollHeight - innerHeight;
    scrollTo({ top: scrollable * (saved / 100), behavior: "auto" });
    toast.hidden = false;
    setTimeout(() => { toast.hidden = true; }, 2600);
  });
}

function renderParagraphs(paragraphs) {
  const fragment = document.createDocumentFragment();
  paragraphs.forEach((paragraph) => {
    const element = document.createElement(headingPattern.test(paragraph) ? "h2" : "p");
    element.textContent = paragraph;
    fragment.append(element);
  });
  textContainer.replaceChildren(fragment);
}

function renderCover(book) {
  if (book.cover) {
    readerCover.innerHTML = `<img class="reader-cover-img" src="/api/covers/${encodeURIComponent(book.id)}" alt="${book.title} 封面" />`;
  } else {
    const shortTitle = book.title.length > 20 ? book.title.slice(0, 20) + "…" : book.title;
    readerCover.innerHTML = `<div class="cover-default">
      <span class="cover-mark">G</span>
      <span class="cover-title-text" style="font-size:18px">${shortTitle}</span>
      <span class="cover-type-tag">${book.type}</span>
      <span class="cover-deco-line"></span>
    </div>`;
  }
}

function renderLibrary() {
  const nav = document.querySelector("#reader-library");
  const links = catalog.map((book) => {
    const link = document.createElement("a");
    const src = book.source || "static";
    link.href = `reader.html?book=${encodeURIComponent(book.id)}&source=${src}`;
    if (book.id === currentBook.id) link.setAttribute("aria-current", "page");
    const title = document.createElement("span");
    title.textContent = book.title;
    const meta = document.createElement("small");
    meta.textContent = `${book.type} · ${book.minutes} 分钟`;
    link.append(title, meta);
    return link;
  });
  nav.replaceChildren(...links);
}

function formatDate(iso) {
  const d = new Date(iso);
  const now = new Date();
  const diff = now - d;
  if (diff < 60000) return "刚刚";
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  const opts = { month: "2-digit", day: "2-digit" };
  if (d.getFullYear() !== now.getFullYear()) opts.year = "numeric";
  return d.toLocaleDateString("zh-CN", opts);
}

function renderBook(book) {
  currentBook = book;
  document.title = `${book.title} · Garbage期刊`;
  document.body.classList.add(`palette-${book.palette}`);
  document.querySelector("#header-title").textContent = book.title;
  document.querySelector("#book-title").textContent = book.title;
  document.querySelector("#book-meta").textContent = `${book.type} · ${book.characters.toLocaleString("zh-CN")} 字 · 约 ${book.minutes} 分钟`;
  renderCover(book);
  renderParagraphs(book.paragraphs);

  const index = catalog.findIndex((item) => item.id === book.id);
  const next = catalog[(index + 1) % catalog.length];
  const nextSrc = next.source || "static";
  const nextLink = document.querySelector("#next-book");
  nextLink.href = `reader.html?book=${encodeURIComponent(next.id)}&source=${nextSrc}`;
  nextLink.textContent = `下一篇：${next.title}`;

  renderLibrary();
  document.querySelector("#reader-loading").hidden = true;
  content.hidden = false;

  if (book.adult && localStorage.getItem(`content-confirmed:${book.id}`) !== "yes") {
    warningDialog.showModal();
  } else {
    restoreProgress();
  }

  loadComments();
}

// ===== 评论功能 =====
function getAuth() {
  const token = localStorage.getItem("auth-token");
  const username = localStorage.getItem("auth-username");
  return token && username ? { token, username } : null;
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function renderComments(comments) {
  const list = document.querySelector("#comments-list");
  const empty = document.querySelector("#comments-empty");
  const count = document.querySelector("#comments-count");

  count.textContent = `评论 (${comments.length})`;
  empty.hidden = comments.length > 0;

  if (comments.length === 0) {
    list.innerHTML = "";
    return;
  }

  list.innerHTML = comments.map((c) => `
    <div class="comment-item">
      <div class="comment-header">
        <span class="comment-author">${escapeHtml(c.username)}</span>
        <span class="comment-time">${formatDate(c.createdAt)}</span>
      </div>
      <p class="comment-body">${escapeHtml(c.content)}</p>
    </div>
  `).join("");
}

async function loadComments() {
  try {
    const resp = await fetch(`/api/books/${encodeURIComponent(bookId)}/comments`);
    const comments = resp.ok ? await resp.json() : [];
    renderComments(comments);
  } catch {
    document.querySelector("#comments-list").innerHTML = '<p class="loading-message">评论加载失败</p>';
  }
}

function setupCommentForm() {
  const user = getAuth();
  const form = document.querySelector("#comment-form");
  const loginHint = document.querySelector("#comment-login-hint");
  const input = document.querySelector("#comment-input");

  if (user) {
    form.hidden = false;
    loginHint.hidden = true;
    input.placeholder = `${user.username}，写点读后感……`;
  } else {
    form.hidden = true;
    loginHint.hidden = false;
  }
}

document.querySelector("#comment-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const user = getAuth();
  if (!user) return;

  const input = document.querySelector("#comment-input");
  const content = input.value.trim();
  if (!content) return;

  const btn = document.querySelector("#comment-form .button");
  btn.disabled = true;
  btn.textContent = "发表中……";

  try {
    const resp = await fetch(`/api/books/${encodeURIComponent(bookId)}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${user.token}` },
      body: JSON.stringify({ content }),
    });

    if (resp.ok) {
      input.value = "";
      loadComments();
    } else {
      const err = await resp.json();
      document.querySelector("#comment-hint").textContent = err.error || "发表失败";
    }
  } catch {
    document.querySelector("#comment-hint").textContent = "网络错误";
  } finally {
    btn.disabled = false;
    btn.textContent = "发表评论";
    setTimeout(() => { document.querySelector("#comment-hint").textContent = ""; }, 3000);
  }
});

async function loadCatalog() {
  const results = await Promise.allSettled([
    fetch("books/catalog.json?v=20260716-3")
      .then((r) => r.ok ? r.json() : [])
      .then((list) => list.map((b) => ({ ...b, source: "static" })))
      .catch(() => []),
    fetch("/api/books")
      .then((r) => r.ok ? r.json() : [])
      .then((list) => list.map((b) => ({ ...b, source: "api" })))
      .catch(() => []),
  ]);

  const staticBooks = results[0].status === "fulfilled" ? results[0].value : [];
  const apiBooks = results[1].status === "fulfilled" ? results[1].value : [];
  catalog = [...staticBooks, ...apiBooks];
}

async function loadBook() {
  try {
    if (!bookId || !/^[a-z0-9\u4e00-\u9fff-]+$/.test(bookId)) throw new Error("无效作品编号");

    await loadCatalog();

    let bookData = catalog.find((b) => b.id === bookId);

    if (bookData && bookData.source === "api") {
      const resp = await fetch(`/api/books/${encodeURIComponent(bookId)}`);
      if (!resp.ok) throw new Error("作品加载失败");
      bookData = await resp.json();
    } else if (bookData) {
      const resp = await fetch(`books/${bookId}.json?v=20260716-3`);
      if (!resp.ok) throw new Error("作品加载失败");
      const data = await resp.json();
      bookData = { ...bookData, paragraphs: data.paragraphs };
    }

    if (!bookData) throw new Error("未找到该作品");

    renderBook(bookData);
  } catch (error) {
    document.querySelector("#reader-loading").hidden = true;
    document.querySelector("#reader-error").hidden = false;
  }
}

document.querySelector("#warning-confirm").addEventListener("click", () => {
  localStorage.setItem(`content-confirmed:${currentBook.id}`, "yes");
  warningDialog.close();
  restoreProgress();
});

document.querySelector("#library-button").addEventListener("click", () => libraryDialog.showModal());
document.querySelector("#library-close").addEventListener("click", () => libraryDialog.close());
libraryDialog.addEventListener("click", (event) => {
  if (event.target === libraryDialog) libraryDialog.close();
});

document.querySelector("#font-down").addEventListener("click", () => {
  const current = Number(localStorage.getItem("reader-font-size") || 20);
  setFontSize(current - 1);
});
document.querySelector("#font-up").addEventListener("click", () => {
  const current = Number(localStorage.getItem("reader-font-size") || 20);
  setFontSize(current + 1);
});
document.querySelector("#theme-toggle").addEventListener("click", () => {
  setTheme(root.dataset.theme === "dark" ? "light" : "dark");
});

setTheme(localStorage.getItem("reader-theme") || "light");
setFontSize(Number(localStorage.getItem("reader-font-size") || 20));
addEventListener("scroll", requestProgressUpdate, { passive: true });
setupCommentForm();
loadBook();
