#!/usr/bin/env node
/**
 * AI Daily Chronicle — daily edition builder.
 *
 * Fetches tech news from official APIs / RSS feeds only (no HTML scraping,
 * no full-text copying): Hacker News (Algolia API), Dev.to API,
 * TechCrunch RSS, The Verge Atom, Ars Technica RSS.
 * Normalizes, dedupes, categorizes and writes one daily edition JSON:
 *   public/data/latest.json
 *   public/data/editions/<YYYY-MM-DD>.json
 *   public/data/archive.json   (index of editions)
 *
 * Usage: node scripts/fetch-news.mjs [--dry-run] [--date YYYY-MM-DD]
 * Exit code is non-zero only if every source fails or the edition is empty,
 * so a single dead feed never blocks publication.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const DATA_DIR = join(ROOT, "public", "data");
const UA = "AIDailyChronicle/1.0 (+https://syedr313.github.io/ai-daily-chronicle-live/)";
const PER_SOURCE_CAP = 8;
const TOTAL_CAP = 30;
const FRESH_HOURS = 72;

export const CATEGORIES = [
  "AI", "Security", "Startups", "Gadgets", "Software", "Science", "Business", "Other",
];

const CATEGORY_KEYWORDS = [
  ["AI", /\b(ai|artificial intelligence|llm|gpt|chatgpt|claude|gemini|machine learning|neural|openai|anthropic|model|agent|robot)\b/i],
  ["Security", /\b(security|hack|breach|malware|ransomware|vulnerab|exploit|phishing|backdoor|spyware|zero-day|encryption|privacy|surveillance)\b/i],
  ["Startups", /\b(startup|funding|raises|seed|series [a-e]|venture|founder|yc |y combinator)\b/i],
  ["Gadgets", /\b(iphone|android|phone|laptop|chip|gpu|cpu|wearable|headset|console|gaming|ev |electric vehicle|battery)\b/i],
  ["Science", /\b(space|nasa|climate|quantum|research|study|scientists|mars|telescope|biology|physics|protein|genome|dna|vaccine|evolution)\b/i],
  ["Business", /\b(apple|google|microsoft|amazon|meta|tesla|stock|market|earnings|acquisition|merger|layoffs|billion|revenue|ceo|regulation|antitrust)\b/i],
  ["Software", /\b(software|developer|open source|github|programming|app|platform|cloud|database|linux|browser|api)\b/i],
];

export function categorize(title, summary = "") {
  const text = `${title} ${summary}`;
  for (const [category, pattern] of CATEGORY_KEYWORDS) {
    if (pattern.test(text)) return category;
  }
  return "Other";
}

export function stripHtml(value = "") {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
    .replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/\s+/g, " ")
    .trim();
}

export function truncate(text, max = 280) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${cut.slice(0, lastSpace > 120 ? lastSpace : max).trim()}…`;
}

export function canonicalUrl(raw) {
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|ref$|source$)/i.test(key)) url.searchParams.delete(key);
    }
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}

function titleFingerprint(title) {
  return title.toLowerCase().replace(/[^a-z0-9 ]/g, "").split(/\s+/).filter(Boolean).slice(0, 8).join(" ");
}

export function normalizeArticle(input) {
  const url = canonicalUrl(input.url ?? "");
  const title = stripHtml(input.title ?? "");
  if (!url || !title || title.length < 12) return null;
  const summary = truncate(stripHtml(input.summary ?? ""));
  const publishedAt = input.publishedAt && !Number.isNaN(Date.parse(input.publishedAt))
    ? new Date(input.publishedAt).toISOString()
    : new Date().toISOString();
  return {
    id: Buffer.from(url).toString("base64url").slice(0, 16),
    title,
    url,
    source: input.source,
    category: CATEGORIES.includes(input.category) ? input.category : categorize(title, summary),
    summary,
    publishedAt,
    score: Math.round(Number(input.score) || 0),
  };
}

export function buildEdition(rawArticles, date) {
  const cutoff = Date.now() - FRESH_HOURS * 3600_000;
  const byUrl = new Map();
  const byTitle = new Map();
  for (const raw of rawArticles) {
    const article = normalizeArticle(raw);
    if (!article) continue;
    if (Date.parse(article.publishedAt) < cutoff) continue;
    const fp = titleFingerprint(article.title);
    const existing = byUrl.get(article.url) ?? byTitle.get(fp);
    if (existing) {
      // Keep the richer copy: longer summary, then higher score.
      const better =
        article.summary.length > existing.summary.length ||
        (article.summary.length === existing.summary.length && article.score > existing.score);
      if (!better) continue;
      byUrl.delete(existing.url);
    }
    byUrl.set(article.url, article);
    byTitle.set(fp, article);
  }
  const sorted = [...byUrl.values()].sort(
    (a, b) => b.score - a.score || Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
  );
  const perSource = new Map();
  const articles = [];
  for (const article of sorted) {
    const count = perSource.get(article.source) ?? 0;
    if (count >= PER_SOURCE_CAP) continue;
    perSource.set(article.source, count + 1);
    articles.push(article);
    if (articles.length >= TOTAL_CAP) break;
  }
  const categoryCounts = {};
  for (const a of articles) categoryCounts[a.category] = (categoryCounts[a.category] ?? 0) + 1;
  return {
    date,
    title: `AI Daily Chronicle — ${date}`,
    generatedAt: new Date().toISOString(),
    articleCount: articles.length,
    categoryCounts,
    topHeadlines: articles.slice(0, 5).map((a) => a.title),
    articles,
  };
}

/* ---------------- Source fetchers (official APIs / feeds only) ---------------- */

async function fetchJson(url) {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.json();
}

async function fetchText(url) {
  const res = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/rss+xml, application/atom+xml, text/xml" }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`${url} -> HTTP ${res.status}`);
  return res.text();
}

export function parseFeed(xml, source) {
  const items = [];
  const blocks = xml.match(/<(item|entry)[\s>][\s\S]*?<\/\1>/g) ?? [];
  for (const block of blocks) {
    const pick = (tag) => {
      const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
      return m ? stripHtml(m[1]) : "";
    };
    let link = pick("link");
    if (!link) {
      const href = block.match(/<link[^>]+href=["']([^"']+)["']/i);
      link = href ? href[1] : "";
    }
    // Summary only: description/summary, never content:encoded full text.
    const summary = pick("description") || pick("summary");
    const publishedAt = pick("pubDate") || pick("published") || pick("updated") || pick("dc:date");
    items.push({ title: pick("title"), url: link, source, summary, publishedAt, score: 40 });
  }
  return items;
}

const SOURCES = [
  {
    name: "Hacker News",
    fetch: async () => {
      const data = await fetchJson("https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=30");
      return (data.hits ?? []).map((h) => ({
        title: h.title,
        url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
        source: "Hacker News",
        summary: h.story_text ? stripHtml(h.story_text) : `${h.points ?? 0} points · ${h.num_comments ?? 0} comments on Hacker News`,
        publishedAt: h.created_at,
        score: 50 + Math.log10((h.points ?? 0) + 1) * 30,
      }));
    },
  },
  {
    name: "Dev.to",
    fetch: async () => {
      const data = await fetchJson("https://dev.to/api/articles?per_page=30&top=1");
      return (Array.isArray(data) ? data : [])
        .filter((a) => !(a.tag_list ?? []).some((t) => ["meta", "discuss", "watercooler"].includes(t)))
        .map((a) => ({
          title: a.title, url: a.url, source: "Dev.to",
          summary: a.description ?? "", publishedAt: a.published_at,
          score: 45 + Math.log10((a.public_reactions_count ?? 0) + 1) * 25,
        }));
    },
  },
  { name: "TechCrunch", fetch: async () => parseFeed(await fetchText("https://techcrunch.com/feed/"), "TechCrunch") },
  { name: "The Verge", fetch: async () => parseFeed(await fetchText("https://www.theverge.com/rss/index.xml"), "The Verge") },
  { name: "Ars Technica", fetch: async () => parseFeed(await fetchText("https://feeds.arstechnica.com/arstechnica/index"), "Ars Technica") },
];

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const dateArg = args.find((a) => a.startsWith("--date="))?.split("=")[1];
  const date = dateArg ?? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());

  const results = await Promise.allSettled(SOURCES.map((s) => s.fetch()));
  const raw = [];
  results.forEach((result, i) => {
    if (result.status === "fulfilled") {
      console.log(`[ok] ${SOURCES[i].name}: ${result.value.length} items`);
      raw.push(...result.value);
    } else {
      console.error(`[fail] ${SOURCES[i].name}: ${result.reason?.message ?? result.reason}`);
    }
  });
  if (raw.length === 0) {
    console.error("All sources failed; edition not published.");
    process.exit(1);
  }
  const edition = buildEdition(raw, date);
  if (edition.articleCount < 5) {
    console.error(`Edition too thin (${edition.articleCount} articles); not publishing.`);
    process.exit(1);
  }
  console.log(`Edition ${date}: ${edition.articleCount} articles`, edition.categoryCounts);
  if (dryRun) {
    console.log(JSON.stringify(edition.articles.slice(0, 3), null, 2));
    return;
  }
  await mkdir(join(DATA_DIR, "editions"), { recursive: true });
  const editionJson = `${JSON.stringify(edition, null, 2)}\n`;
  await writeFile(join(DATA_DIR, "editions", `${date}.json`), editionJson);
  await writeFile(join(DATA_DIR, "latest.json"), editionJson);

  let archive = [];
  try {
    archive = JSON.parse(await readFile(join(DATA_DIR, "archive.json"), "utf8"));
  } catch { /* first edition */ }
  archive = archive.filter((e) => e.date !== date);
  archive.unshift({ date, title: edition.title, articleCount: edition.articleCount, categoryCounts: edition.categoryCounts });
  archive.sort((a, b) => b.date.localeCompare(a.date));
  await writeFile(join(DATA_DIR, "archive.json"), `${JSON.stringify(archive.slice(0, 365), null, 2)}\n`);
  console.log("Wrote public/data/latest.json, editions/" + date + ".json, archive.json");
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => { console.error(err); process.exit(1); });
}
