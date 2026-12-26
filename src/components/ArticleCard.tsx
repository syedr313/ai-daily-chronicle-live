import { ArrowUpRight, Clock } from "lucide-react";
import { safeUrl, timeAgo, type Article } from "../lib/data";

export function ArticleCard({ article, featured = false }: { article: Article; featured?: boolean }) {
  const url = safeUrl(article.url);
  if (!url) return null;
  return (
    <article className={featured ? "card featured" : "card"}>
      <div className="card-meta">
        <span className="badge">{article.category}</span>
        <span className="source">{article.source}</span>
        <span className="time"><Clock size={13} /> {timeAgo(article.publishedAt)}</span>
      </div>
      <h3>
        <a href={url} target="_blank" rel="noopener noreferrer">
          {article.title} <ArrowUpRight size={featured ? 20 : 15} className="ext" />
        </a>
      </h3>
      {article.summary && <p>{article.summary}</p>}
      <a className="read-more" href={url} target="_blank" rel="noopener noreferrer">
        Read at {article.source}
      </a>
    </article>
  );
}

export function Loading({ label = "Loading today's edition…" }: { label?: string }) {
  return (
    <div className="state" role="status">
      <div className="spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div className="state error" role="alert">
      <h2>Edition unavailable</h2>
      <p>{message}</p>
      <button className="btn" onClick={() => window.location.reload()}>Try again</button>
    </div>
  );
}
