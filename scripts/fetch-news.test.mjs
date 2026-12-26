import { test } from "node:test";
import assert from "node:assert/strict";
import { buildEdition, canonicalUrl, categorize, normalizeArticle, parseFeed, stripHtml, truncate } from "./fetch-news.mjs";

test("canonicalUrl strips tracking params and rejects non-http", () => {
  assert.equal(canonicalUrl("https://example.com/a?utm_source=x&id=2#frag"), "https://example.com/a?id=2");
  assert.equal(canonicalUrl("javascript:alert(1)"), null);
  assert.equal(canonicalUrl("not a url"), null);
});

test("categorize maps keywords to sections", () => {
  assert.equal(categorize("OpenAI ships a new LLM agent"), "AI");
  assert.equal(categorize("Major ransomware breach hits hospitals"), "Security");
  assert.equal(categorize("Local bakery wins award"), "Other");
});

test("stripHtml and truncate sanitize summaries", () => {
  assert.equal(stripHtml("<p>Hello &amp; <b>world</b></p>"), "Hello & world");
  assert.ok(truncate("word ".repeat(100)).length <= 281);
});

test("parseFeed reads RSS items, summary only", () => {
  const xml = `<rss><channel><item><title>Big AI news today</title><link>https://example.com/1</link>
    <description>Short summary</description><content:encoded>FULL TEXT SHOULD NOT APPEAR</content:encoded>
    <pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`;
  const items = parseFeed(xml, "Test");
  assert.equal(items.length, 1);
  assert.equal(items[0].summary, "Short summary");
  assert.ok(!JSON.stringify(items).includes("FULL TEXT"));
});

test("parseFeed reads Atom entries with href links", () => {
  const xml = `<feed><entry><title>Atom story headline here</title><link href="https://example.com/2"/>
    <summary>Atom summary</summary><published>${new Date().toISOString()}</published></entry></feed>`;
  const items = parseFeed(xml, "Test");
  assert.equal(items[0].url, "https://example.com/2");
});

test("buildEdition dedupes by URL and title, caps per source", () => {
  const now = new Date().toISOString();
  const raw = [
    { title: "Same headline about AI models", url: "https://a.com/1?utm_source=x", source: "A", summary: "short", publishedAt: now, score: 90 },
    { title: "Same headline about AI models", url: "https://a.com/1", source: "B", summary: "a much longer and richer summary here", publishedAt: now, score: 80 },
    { title: "Old story that should be dropped", url: "https://a.com/old", source: "A", summary: "old", publishedAt: "2020-01-01T00:00:00Z", score: 99 },
    { title: "Bad link story headline", url: "javascript:alert(1)", source: "A", summary: "x", publishedAt: now, score: 99 },
  ];
  const edition = buildEdition(raw, "2026-12-26");
  assert.equal(edition.articleCount, 1);
  assert.equal(edition.articles[0].summary, "a much longer and richer summary here");
});

test("normalizeArticle rejects short titles and bad URLs", () => {
  assert.equal(normalizeArticle({ title: "Hi", url: "https://a.com", source: "A" }), null);
  assert.ok(normalizeArticle({ title: "A perfectly good headline", url: "https://a.com/x", source: "A" }));
});
