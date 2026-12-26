export interface Article {
  id: string;
  title: string;
  url: string;
  source: string;
  category: string;
  summary: string;
  publishedAt: string;
  score: number;
}

export interface Edition {
  date: string;
  title: string;
  generatedAt: string;
  articleCount: number;
  categoryCounts: Record<string, number>;
  topHeadlines: string[];
  articles: Article[];
}

export interface ArchiveEntry {
  date: string;
  title: string;
  articleCount: number;
  categoryCounts: Record<string, number>;
}

export const CATEGORIES = [
  "AI", "Security", "Startups", "Gadgets", "Software", "Science", "Business", "Other",
] as const;

const base = import.meta.env.BASE_URL;

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(`${base}${path}`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Could not load ${path} (HTTP ${res.status})`);
  return (await res.json()) as T;
}

export const loadLatest = () => fetchJson<Edition>("data/latest.json");
export const loadArchive = () => fetchJson<ArchiveEntry[]>("data/archive.json");
export const loadEdition = (date: string) =>
  fetchJson<Edition>(`data/editions/${encodeURIComponent(date)}.json`);

export function formatDate(date: string): string {
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("en-IN", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
  });
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - Date.parse(iso);
  if (Number.isNaN(diff)) return "";
  const hours = Math.floor(diff / 3_600_000);
  if (hours < 1) return "just now";
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

/** Only http(s) links are ever rendered — defence in depth on ingested data. */
export function safeUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}
