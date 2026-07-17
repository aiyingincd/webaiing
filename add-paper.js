// 用法：修改下方 PAPER 配置，然后运行 node add-paper.js
// 路径请用正斜杠 / 或双反斜杠 \\（单反斜杠会被 JS 吃掉）

const fs = require("fs");
const path = require("path");

// ========== 每次只需改这里 ==========
const PAPER = {
  src: "E:/codex/从转转女团四人粉丝差异看B站与抖音的用户画像与审美机制.md",  // ← 路径用正斜杠 /
  id: "ping-tai-cha-yi",                        // ← 英文短 ID
  title: "从转转女团四人粉丝差异看B站与抖音的用户画像与审美机制",
  type: "幽默论文",
  description: "从粉丝量抖音与B站用户群像。",
  palette: Math.floor(Math.random() * 9),         // 0-8 随机封面色
};
// ===================================

function countChinese(text) {
  const m = text.match(/[\u4e00-\u9fff\u3400-\u4dbf]/g);
  return m ? m.length : 0;
}

function cleanLine(line) {
  return line
    .replace(/^#{1,6}\s+/, "")
    .replace(/^>\s*/, "")
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/__(.+?)__/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/_(.+?)_/g, "$1")
    .replace(/`(.+?)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/!\[.*?\]\([^)]+\)/g, "")
    .replace(/\\\[|\\\]/g, "")
    .replace(/\\\(|\\\)/g, "")
    .replace(/^[-*]{3,}$/g, "———")
    .replace(/^\|.+$/g, "")
    .trim();
}

function parseParagraphs(text) {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .split(/\n{2,}/)
    .map((block) => block.split("\n").map(cleanLine).filter(Boolean).join("\n"))
    .filter((p) => p.length > 3);
}

const srcPath = path.resolve(PAPER.src);
console.log("正在转换:", srcPath);

if (!fs.existsSync(srcPath)) {
  console.error(`✗ 文件不存在: ${srcPath}`);
  console.error("  请检查路径是否正确，注意使用正斜杠 / 或双反斜杠 \\\\");
  process.exit(1);
}

const md = fs.readFileSync(srcPath, "utf-8");
const paragraphs = parseParagraphs(md);
const fullText = paragraphs.join("");
const characters = countChinese(fullText);
const minutes = Math.max(1, Math.ceil(characters / 500));

const bookData = {
  id: PAPER.id,
  title: PAPER.title,
  type: PAPER.type,
  description: PAPER.description,
  characters,
  minutes,
  adult: false,
  palette: PAPER.palette,
  paragraphs,
};

const bookPath = path.join(__dirname, "books", `${PAPER.id}.json`);
fs.writeFileSync(bookPath, JSON.stringify(bookData, null, 2), "utf-8");
console.log(`✓ ${bookPath} (${characters} 字, ~${minutes} 分钟)`);

const catalogPath = path.join(__dirname, "books", "catalog.json");
const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf-8"));
const entry = { id: PAPER.id, title: PAPER.title, type: PAPER.type,
  description: PAPER.description, palette: PAPER.palette,
  characters, minutes, adult: false };
const idx = catalog.findIndex((b) => b.id === PAPER.id);
if (idx >= 0) catalog[idx] = entry; else catalog.push(entry);
fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2), "utf-8");
console.log(`✓ catalog.json 已更新 (共 ${catalog.length} 篇论文)`);
