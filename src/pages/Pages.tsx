import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CalendarDays, Newspaper, Search, Sparkles, TrendingUp } from "lucide-react";
import {
  CATEGORIES, formatDate, loadArchive, loadEdition, loadLatest,
  type ArchiveEntry, type Edition,
} from "../lib/data";
import { ArticleCard, ErrorState, Loading } from "../components/ArticleCard";

function useEdition(loader: () => Promise<Edition>, deps: unknown[]) {
  const [edition, setEdition] = useState<Edition | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    setEdition(null); setError(null);
    loader()
      .then((e) => { if (alive) setEdition(e); })
      .catch((err: Error) => { if (alive) setError(err.message); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { edition, error };
}

function Masthead({ edition }: { edition: Edition }) {
  return (
    <section className="masthead">
      <div className="container">
        <p className="kicker"><Sparkles size={14} /> {formatDate(edition.date)} · {edition.articleCount} stories · 5 sources</p>
        <h1>AI DAILY CHRONICLE</h1>
        <p className="tagline">Tomorrow's Intelligence, Today</p>
        <div className="masthead-rule" />
      </div>
    </section>
  );
}

function EditionBody({ edition }: { edition: Edition }) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return edition.articles;
    return edition.articles.filter((a) =>
      `${a.title} ${a.summary} ${a.source} ${a.category}`.toLowerCase().includes(q));
  }, [edition, query]);
  const [lead, ...rest] = filtered;
  const byCategory = useMemo(() => {
    const groups = new Map<string, typeof rest>();
    for (const a of rest) {
      const list = groups.get(a.category) ?? [];
      list.push(a); groups.set(a.category, list);
    }
    return [...groups.entries()].sort(
      (a, b) => CATEGORIES.indexOf(a[0] as never) - CATEGORIES.indexOf(b[0] as never));
  }, [rest]);

  return (
    <div className="container">
      <div className="toolbar">
        <label className="search">
          <Search size={16} />
          <input value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder="Search today's stories…" aria-label="Search stories" />
        </label>
        <div className="chips" aria-label="Category counts">
          {Object.entries(edition.categoryCounts).map(([cat, count]) => (
            <Link key={cat} className="chip" to={`/category/${encodeURIComponent(cat)}`}>
              {cat} · {count}
            </Link>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="state"><Newspaper size={40} /><p>No stories match “{query}”.</p></div>
      ) : (
        <>
          <div className="lead-grid">
            {lead && <ArticleCard article={lead} featured />}
            <aside className="top-box" aria-label="Top headlines">
              <h2><TrendingUp size={18} /> Top Headlines</h2>
              <ol>
                {edition.articles.slice(0, 5).map((a) => (
                  <li key={a.id}>
                    <a href={a.url} target="_blank" rel="noopener noreferrer">{a.title}</a>
                    <span>{a.source} · {a.category}</span>
                  </li>
                ))}
              </ol>
            </aside>
          </div>
          {byCategory.map(([category, articles]) => (
            <section key={category} className="section">
              <div className="section-head">
                <h2>{category}</h2>
                <Link to={`/category/${encodeURIComponent(category)}`}>View section →</Link>
              </div>
              <div className="grid">
                {articles.map((a) => <ArticleCard key={a.id} article={a} />)}
              </div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}

export function HomePage() {
  const { edition, error } = useEdition(loadLatest, []);
  if (error) return <ErrorState message={error} />;
  if (!edition) return <Loading />;
  return (<><Masthead edition={edition} /><EditionBody edition={edition} /></>);
}

export function EditionPage() {
  const { date = "" } = useParams();
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const { edition, error } = useEdition(
    () => (valid ? loadEdition(date) : Promise.reject(new Error("Invalid edition date."))),
    [date],
  );
  if (error) return <ErrorState message={`No edition found for ${date}.`} />;
  if (!edition) return <Loading label="Loading edition…" />;
  return (<><Masthead edition={edition} /><EditionBody edition={edition} /></>);
}

export function CategoryPage() {
  const { category = "" } = useParams();
  const decoded = decodeURIComponent(category);
  const { edition, error } = useEdition(loadLatest, []);
  if (error) return <ErrorState message={error} />;
  if (!edition) return <Loading />;
  const known = (CATEGORIES as readonly string[]).includes(decoded);
  const articles = known ? edition.articles.filter((a) => a.category === decoded) : [];
  return (
    <div className="container page">
      <p className="kicker">Section · {formatDate(edition.date)}</p>
      <h1 className="page-title">{known ? decoded : "Unknown section"}</h1>
      {articles.length === 0 ? (
        <div className="state">
          <Newspaper size={40} />
          <p>No {decoded} stories in today's edition yet. The next edition lands at 06:30 IST.</p>
          <Link className="btn" to="/">Back to today's edition</Link>
        </div>
      ) : (
        <div className="grid">
          {articles.map((a) => <ArticleCard key={a.id} article={a} />)}
        </div>
      )}
    </div>
  );
}

export function ArchivePage() {
  const [entries, setEntries] = useState<ArchiveEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    loadArchive().then(setEntries).catch((e: Error) => setError(e.message));
  }, []);
  if (error) return <ErrorState message={error} />;
  if (!entries) return <Loading label="Loading archive…" />;
  return (
    <div className="container page">
      <p className="kicker"><CalendarDays size={14} /> Every edition, kept</p>
      <h1 className="page-title">Edition Archive</h1>
      {entries.length === 0 ? (
        <div className="state"><p>No editions published yet.</p></div>
      ) : (
        <div className="archive-list">
          {entries.map((e) => (
            <Link key={e.date} to={`/edition/${e.date}`} className="archive-item">
              <div>
                <strong>{formatDate(e.date)}</strong>
                <span>{Object.entries(e.categoryCounts).map(([c, n]) => `${c} ${n}`).join(" · ")}</span>
              </div>
              <span className="badge">{e.articleCount} stories</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function AboutPage() {
  return (
    <div className="container page narrow">
      <p className="kicker">How it works</p>
      <h1 className="page-title">About AI Daily Chronicle</h1>
      <p>AI Daily Chronicle is an automated daily tech newspaper. Every morning at
        06:30 IST an n8n automation collects the day's most important technology
        stories, and this site publishes them as one organized edition.</p>
      <h2>Sources</h2>
      <p>Stories come only from official APIs and publisher feeds — Hacker News
        (Algolia API), Dev.to (API), TechCrunch (RSS), The Verge (Atom) and
        Ars Technica (RSS). We publish headlines and short summaries with full
        attribution, and every story links back to the original publisher.
        We never copy full article text.</p>
      <h2>Pipeline</h2>
      <ol className="steps">
        <li><strong>Collect</strong> — n8n fetches all five sources in parallel; one failing source never blocks the edition.</li>
        <li><strong>Organize</strong> — stories are deduplicated, categorized (AI, Security, Startups, Gadgets, Software, Science, Business) and ranked.</li>
        <li><strong>Publish</strong> — n8n posts to a GitHub webhook (<code>repository_dispatch</code>), which rebuilds the edition data and deploys this site on GitHub Pages.</li>
        <li><strong>Archive</strong> — every edition is kept permanently and browsable from the archive.</li>
      </ol>
      <h2>Stack</h2>
      <p>n8n automation · GitHub Actions · GitHub Pages · React · TypeScript · Vite.
        No database, no tracking, no paywall.</p>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="container page">
      <div className="state">
        <h1 className="page-title">404</h1>
        <p>This page is not in today's edition.</p>
        <Link className="btn" to="/">Back to today's edition</Link>
      </div>
    </div>
  );
}
