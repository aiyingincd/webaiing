const loginSection = document.querySelector("#login-section");
const reviewSection = document.querySelector("#review-section");
const loginForm = document.querySelector("#login-form");
const loginError = document.querySelector("#login-error");
const reviewList = document.querySelector("#review-list");
const reviewEmpty = document.querySelector("#review-empty");
const pendingCount = document.querySelector("#pending-count");
const previewDialog = document.querySelector("#preview-dialog");
const previewTitle = document.querySelector("#preview-title");
const previewBody = document.querySelector("#preview-body");

function getToken() {
  return sessionStorage.getItem("admin-token");
}

function setToken(token) {
  sessionStorage.setItem("admin-token", token);
}

function clearToken() {
  sessionStorage.removeItem("admin-token");
}

function apiHeaders() {
  return {
    "Authorization": `Bearer ${getToken()}`,
    "Content-Type": "application/json",
  };
}

function formatDate(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleString("zh-CN", {
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit",
  });
}

function getCoverUrl(book) {
  if (book.cover) return `/api/covers/${book.id}`;
  return null;
}

function makeReviewCard(book) {
  const card = document.createElement("div");
  card.className = "review-card";

  const coverDiv = document.createElement("div");
  coverDiv.className = `review-cover palette-${book.palette}`;
  const coverUrl = getCoverUrl(book);
  if (coverUrl) {
    const img = document.createElement("img");
    img.src = coverUrl;
    img.alt = book.title;
    img.className = "review-cover-img";
    coverDiv.append(img);
  } else {
    coverDiv.innerHTML = '<span class="cover-placeholder">无封面</span>';
  }

  const info = document.createElement("div");
  info.className = "review-info";
  info.innerHTML = `
    <h3>${escapeHtml(book.title)}</h3>
    <div class="review-meta">
      <span>${escapeHtml(book.type)}</span>
      <span>${book.characters.toLocaleString("zh-CN")} 字</span>
      <span>约 ${book.minutes} 分钟</span>
    </div>
    <p class="review-desc">${escapeHtml(book.description)}</p>
    <div class="review-submitter">
      <span>投稿人：${escapeHtml(book.uploadedBy)}</span>
      <span>${formatDate(book.submittedAt)}</span>
    </div>
  `;

  const actions = document.createElement("div");
  actions.className = "review-actions";
  actions.innerHTML = `
    <button class="button secondary preview-btn" data-id="${book.id}">预览正文</button>
    <button class="button danger reject-btn" data-id="${book.id}">拒绝</button>
    <button class="button primary approve-btn" data-id="${book.id}">通过审核</button>
  `;

  card.append(coverDiv, info, actions);
  return card;
}

async function loadPending() {
  reviewList.innerHTML = '<p class="loading-message">加载中……</p>';
  reviewEmpty.hidden = true;

  try {
    const response = await fetch("/api/books/pending", {
      headers: { "Authorization": `Bearer ${getToken()}` },
    });

    if (response.status === 401) {
      clearToken();
      showLogin();
      return;
    }

    const books = await response.json();
    pendingCount.textContent = `${books.length} 部待审`;

    if (books.length === 0) {
      reviewList.innerHTML = "";
      reviewEmpty.hidden = false;
      return;
    }

    reviewList.replaceChildren(...books.map(makeReviewCard));
    reviewEmpty.hidden = true;
    bindCardEvents();
  } catch {
    reviewList.innerHTML = '<p class="loading-message">加载失败，请重试</p>';
  }
}

function bindCardEvents() {
  reviewList.querySelectorAll(".approve-btn").forEach((btn) => {
    btn.addEventListener("click", () => reviewBook(btn.dataset.id, "approved"));
  });
  reviewList.querySelectorAll(".reject-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (confirm("确定拒绝这部作品吗？拒绝后将删除已上传的文件。")) {
        reviewBook(btn.dataset.id, "rejected");
      }
    });
  });
  reviewList.querySelectorAll(".preview-btn").forEach((btn) => {
    btn.addEventListener("click", () => previewBook(btn.dataset.id));
  });
}

async function reviewBook(id, status) {
  try {
    const response = await fetch(`/api/books/${id}`, {
      method: "PUT",
      headers: apiHeaders(),
      body: JSON.stringify({ status }),
    });

    if (!response.ok) {
      const err = await response.json();
      alert(err.error || "操作失败");
      return;
    }

    loadPending();
  } catch {
    alert("网络错误");
  }
}

async function previewBook(id) {
  try {
    const response = await fetch(`/api/books/${id}`);
    const book = await response.json();
    previewTitle.textContent = book.title;

    const paragraphs = book.paragraphs || [];
    previewBody.innerHTML = paragraphs
      .slice(0, 20)
      .map((p) => `<p>${escapeHtml(p)}</p>`)
      .join("")
      + (paragraphs.length > 20
        ? `<p class="preview-more">……（仅展示前 20 段，共 ${paragraphs.length} 段）</p>`
        : "");

    previewDialog.showModal();
  } catch {
    alert("加载失败");
  }
}

function showLogin() {
  loginSection.hidden = false;
  reviewSection.hidden = true;
}

function showReview() {
  loginSection.hidden = true;
  reviewSection.hidden = false;
  loadPending();
}

loginForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const password = document.querySelector("#admin-password").value;
  if (!password) return;
  setToken(password);
  loginError.hidden = true;
  showReview();
});

// 退出登录
document.querySelector("#logout-btn").addEventListener("click", () => {
  clearToken();
  showLogin();
  document.querySelector("#admin-password").value = "";
});

document.querySelector("#refresh-btn").addEventListener("click", loadPending);

// 预览弹窗关闭
document.querySelector("#preview-close").addEventListener("click", () => previewDialog.close());
previewDialog.addEventListener("click", (e) => {
  if (e.target === previewDialog) previewDialog.close();
});

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

document.querySelector("#year").textContent = new Date().getFullYear();

// 初始化：检查是否已登录
if (getToken()) {
  showReview();
}
