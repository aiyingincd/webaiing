const form = document.querySelector("#upload-form");
const submitBtn = document.querySelector("#submit-btn");
const messageEl = document.querySelector("#upload-message");
const coverInput = document.querySelector("#cover");
const coverPreview = document.querySelector("#cover-preview");
const coverLabel = document.querySelector("#cover-label");
const coverRemove = document.querySelector("#cover-remove");
const fileInput = document.querySelector("#content");
const fileName = document.querySelector("#file-name");
const fileLabel = document.querySelector("#file-label");

function showMessage(text, isError = false) {
  messageEl.textContent = text;
  messageEl.className = `upload-message ${isError ? "msg-error" : "msg-success"}`;
  messageEl.hidden = false;
}

function hideMessage() {
  messageEl.hidden = true;
}

coverInput.addEventListener("change", () => {
  const file = coverInput.files[0];
  if (!file) return;

  if (file.size > 5 * 1024 * 1024) {
    coverInput.value = "";
    showMessage("封面文件不能超过 5MB", true);
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    coverPreview.src = e.target.result;
    coverPreview.hidden = false;
    coverLabel.hidden = true;
    coverRemove.hidden = false;
  };
  reader.readAsDataURL(file);
  hideMessage();
});

coverRemove.addEventListener("click", () => {
  coverInput.value = "";
  coverPreview.src = "";
  coverPreview.hidden = true;
  coverLabel.hidden = false;
  coverRemove.hidden = true;
});

fileInput.addEventListener("change", () => {
  const file = fileInput.files[0];
  if (file) {
    fileName.textContent = file.name;
    fileLabel.querySelector("span").textContent = "已选择文件";
  } else {
    fileName.textContent = "";
    fileLabel.querySelector("span").textContent = "点击上传 TXT 文件";
  }
});

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  hideMessage();
  submitBtn.disabled = true;
  submitBtn.textContent = "提交中……";

  try {
    const formData = new FormData(form);
    const response = await fetch("/api/books", {
      method: "POST",
      body: formData,
    });

    const result = await response.json();

    if (!response.ok) {
      showMessage(result.error || "提交失败，请重试", true);
    } else {
      showMessage("提交成功！你的作品已进入审核队列，审核通过后将出现在书架上。");
      form.reset();
      coverPreview.hidden = true;
      coverLabel.hidden = false;
      coverRemove.hidden = true;
      fileName.textContent = "";
      fileLabel.querySelector("span").textContent = "点击上传 TXT 文件";
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  } catch {
    showMessage("网络错误，请检查连接后重试", true);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "提交审核";
  }
});

document.querySelector("#year").textContent = new Date().getFullYear();
