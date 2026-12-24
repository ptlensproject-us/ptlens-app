import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Activity, BookOpen, ClipboardList, Loader2, Search, Users } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { searchService } from "../../services/endpoints";
import type { GlobalSearchResponse, GlobalSearchResultItem } from "../../types";

type FlatResult = GlobalSearchResultItem & { category: string };

export function GlobalSearch() {
  const { hasRole } = useAuth();
  const canSearchBackend = hasRole("ADMINISTRATOR", "CONTENT_EDITOR", "REVIEWER");
  const navigate = useNavigate();

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<GlobalSearchResponse | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClickOutside(event: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  useEffect(() => {
    if (!canSearchBackend) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(null);
      setError(null);
      setLoading(false);
      return;
    }

    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const data = await searchService.globalSearch(trimmed);
        setResults(data);
        setActiveIndex(-1);
      } catch {
        setError("Search unavailable. Please try again.");
      } finally {
        setLoading(false);
      }
    }, 260);

    return () => window.clearTimeout(timer);
  }, [query, canSearchBackend]);

  const flatResults = useMemo<FlatResult[]>(() => {
    if (!results) return [];
    return [
      ...results.categories.candidates.map((item) => ({ ...item, category: "Candidates" })),
      ...results.categories.assessments.map((item) => ({ ...item, category: "Assessments" })),
      ...results.categories.questions.map((item) => ({ ...item, category: "Questions" })),
      ...results.categories.attempts.map((item) => ({ ...item, category: "Attempts" })),
    ];
  }, [results]);

  if (!canSearchBackend) {
    return null;
  }

  function selectItem(item: FlatResult) {
    setOpen(false);
    setQuery("");
    navigate(item.href);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || flatResults.length === 0) {
      if (e.key === "Escape") setOpen(false);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % flatResults.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? flatResults.length - 1 : prev - 1));
    } else if (e.key === "Enter" && activeIndex >= 0) {
      e.preventDefault();
      const target = flatResults[activeIndex];
      if (target) selectItem(target);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  }

  function renderCategory(
    label: string,
    items: GlobalSearchResultItem[],
    Icon: typeof Users,
    startIndex: number
  ) {
    if (items.length === 0) return null;
    return (
      <div key={label} style={{ marginBottom: 6 }}>
        <div
          className="pt-table-heading"
          style={{ padding: "6px 10px 4px", fontSize: 11, color: "var(--pt-text-muted)" }}
        >
          {label}
        </div>
        {items.map((item, idx) => {
          const flatIdx = startIndex + idx;
          return (
            <button
              key={`${label}-${item.id}`}
              type="button"
              className={`pt-dropdown-item ${flatIdx === activeIndex ? "focused" : ""}`}
              onClick={() => selectItem({ ...item, category: label })}
            >
              <Icon size={15} strokeWidth={1.75} style={{ color: "var(--pt-primary)", flexShrink: 0 }} aria-hidden="true" />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 500, fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {item.title}
                </div>
                {item.subtitle && (
                  <div style={{ fontSize: 12, color: "var(--pt-text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {item.subtitle}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    );
  }

  const candStart = 0;
  const asmStart = results ? results.categories.candidates.length : 0;
  const qStart = asmStart + (results ? results.categories.assessments.length : 0);
  const attStart = qStart + (results ? results.categories.questions.length : 0);

  return (
    <div ref={wrapRef} className="pt-search-wrap d-none d-md-block">
      <label htmlFor="pt-global-search" className="visually-hidden">
        Search candidates, assessments, questions
      </label>
      <Search size={16} strokeWidth={1.75} className="pt-search-icon" aria-hidden="true" />
      <input
        id="pt-global-search"
        type="search"
        className="pt-search-input"
        placeholder="Search candidates, assessments, questions..."
        value={query}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onKeyDown={handleKeyDown}
        autoComplete="off"
        aria-expanded={open && query.trim().length >= 2}
        aria-controls="pt-global-search-results"
      />

      {open && query.trim().length >= 2 && (
        <div id="pt-global-search-results" className="pt-search-dropdown" role="listbox">
          {loading ? (
            <div className="d-flex align-items-center justify-content-center gap-2 py-3" style={{ color: "var(--pt-text-secondary)", fontSize: 13 }}>
              <Loader2 size={15} className="spin" aria-hidden="true" />
              <span>Searching authorized records...</span>
            </div>
          ) : error ? (
            <div className="px-3 py-2" style={{ color: "var(--pt-danger-text)", fontSize: 13 }}>
              {error}
            </div>
          ) : flatResults.length === 0 ? (
            <div className="px-3 py-3 text-center" style={{ color: "var(--pt-text-secondary)", fontSize: 13 }}>
              No authorized matches found for &ldquo;{query.trim()}&rdquo;.
            </div>
          ) : (
            <>
              {renderCategory("Candidates", results!.categories.candidates, Users, candStart)}
              {renderCategory("Assessments", results!.categories.assessments, ClipboardList, asmStart)}
              {renderCategory("Questions", results!.categories.questions, BookOpen, qStart)}
              {renderCategory("Attempts", results!.categories.attempts, Activity, attStart)}
            </>
          )}
        </div>
      )}
    </div>
  );
}
