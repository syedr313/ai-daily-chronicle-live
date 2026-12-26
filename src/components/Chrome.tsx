import { useEffect, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { Moon, Sun, Menu, X } from "lucide-react";
import { CATEGORIES } from "../lib/data";

export function Navigation() {
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(() => localStorage.getItem("theme") === "dark");
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);
  const links = [
    { to: "/", label: "Today" },
    ...CATEGORIES.filter((c) => c !== "Other").map((c) => ({
      to: `/category/${encodeURIComponent(c)}`, label: c,
    })),
    { to: "/archive", label: "Archive" },
    { to: "/about", label: "About" },
  ];
  return (
    <header className="nav-wrap">
      <div className="container nav">
        <Link to="/" className="brand" aria-label="AI Daily Chronicle home">
          <span className="brand-mark">AI</span>
          <span>Daily Chronicle</span>
        </Link>
        <nav className={open ? "nav-links open" : "nav-links"} aria-label="Sections">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} onClick={() => setOpen(false)}
              className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}>
              {l.label}
            </NavLink>
          ))}
        </nav>
        <div className="nav-actions">
          <button className="icon-btn" onClick={() => setDark(!dark)}
            aria-label={dark ? "Switch to light theme" : "Switch to dark theme"}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button className="icon-btn menu-btn" onClick={() => setOpen(!open)}
            aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open}>
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-grid">
        <div>
          <p className="footer-brand">AI Daily Chronicle</p>
          <p>Tomorrow's intelligence, today. A daily edition curated automatically
            from Hacker News, Dev.to, TechCrunch, The Verge and Ars Technica.</p>
        </div>
        <div>
          <p className="footer-head">Sections</p>
          {CATEGORIES.filter((c) => c !== "Other").map((c) => (
            <Link key={c} to={`/category/${encodeURIComponent(c)}`}>{c}</Link>
          ))}
        </div>
        <div>
          <p className="footer-head">Platform</p>
          <Link to="/archive">Edition archive</Link>
          <Link to="/about">How it works</Link>
          <a href="https://github.com/syedr313/ai-daily-chronicle-live" target="_blank" rel="noreferrer">Source on GitHub</a>
        </div>
      </div>
      <div className="container footer-note">
        Headlines and summaries belong to their original publishers; every story
        links back to the source. New edition daily at 06:30 IST.
      </div>
    </footer>
  );
}
