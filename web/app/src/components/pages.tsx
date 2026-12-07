import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type React from "react";
import type { Report } from "@/lib/types";
import { reports } from "@/lib/reports";
import { anchorId, href } from "@/lib/route";
import { activeAnchor, homeEntries, resolveTarget, tocItems } from "@/lib/toc";
import { zhDay, zhWeekday } from "@/lib/format";
import { Rich } from "@/lib/rich";
import { chaptersOf, IssueFootnote } from "@/components/chapters";
import { Mark, ThemeToggle } from "@/components/ui";

/** 「12 月 7 日早报」 */
const shortTitle = (r: Report) => `${Number(r.date.slice(5, 7))} 月 ${Number(r.date.slice(8, 10))} 日${r.edition}`;

/** 访问者此刻的北京日期，YYYY-MM-DD */
function todayInBeijing(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** 首页每期右侧的极简关键数：F&G + Trench */
function keyFigure(r: Report): string {
  const bits: string[] = [];
  if (r.fng) bits.push(`F&G ${r.fng.latest.value}`);
  if (r.tehc?.trench) bits.push(`Trench ${r.tehc.trench.score}`);
  return bits.length ? bits.join(" · ") : r.edition;
}

/** 按「YYYY 年 M 月」分组 */
function groupByMonth<T extends { date: string }>(entries: T[]): { label: string; items: T[] }[] {
  const map = new Map<string, T[]>();
  for (const item of entries) {
    const [y, m] = item.date.split("-");
    const key = `${y} 年 ${Number(m)} 月`;
    const list = map.get(key) ?? [];
    list.push(item);
    map.set(key, list);
  }
  return [...map.entries()].map(([label, items]) => ({ label, items }));
}

/** 去掉导语里「此前报道的读数已被数据源修订」这类无实质变动的提示 */
function cleanSummary(r: Report): string {
  return r.summary.replace(/；[^；。]*此前报道的读数已被数据源修订/g, "");
}

/** 阅读线：标题顶端越过视口顶下方这么多像素，就算进入该章 */
const READ_LINE = 140;

const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * 一期的文章阅读页（v3）：
 * - 600px 居中阅读列，安静灰标题 + 正文叙述 + 虚线画框图表 + 文末 96px 短线脚注；
 * - 顶部只留极简返回链接与右上角主题切换，无多余工具按钮；
 * - 右侧边缘微缩横线目录（Minimap TOC），悬停或点击浮出目录卡跳转。
 */
export function IssuePage({
  report,
  chapterId,
  sectionId,
}: {
  report: Report;
  chapterId: string | null;
  sectionId: string | null;
}) {
  const chapters = useMemo(() => chaptersOf(report), [report]);
  const items = useMemo(() => tocItems(chapters, anchorId).filter((t) => t.level === 1), [chapters]);
  const anchors = useMemo(() => items.map((t) => t.id), [items]);
  const [active, setActive] = useState<string | null>(null);
  const [tocOpen, setTocOpen] = useState(false);
  const firstScroll = useRef(true);
  const minimapRef = useRef<HTMLElement>(null);

  const scrollToAnchor = useCallback((id: string | null, smooth: boolean) => {
    const behavior: ScrollBehavior = smooth && !reducedMotion() ? "smooth" : "auto";
    const el = id ? document.getElementById(id) : null;
    if (el) el.scrollIntoView({ block: "start", behavior });
    else window.scrollTo({ top: 0, behavior });
  }, []);

  useLayoutEffect(() => {
    const target = resolveTarget(chapters, chapterId, sectionId, anchorId);
    scrollToAnchor(target, !firstScroll.current);
    firstScroll.current = false;
  }, [chapters, chapterId, sectionId, scrollToAnchor]);

  useEffect(() => {
    let frame = 0;
    const measure = () => {
      frame = 0;
      const tops = anchors.flatMap((id) => {
        const el = document.getElementById(id);
        return el ? [{ id, top: el.getBoundingClientRect().top }] : [];
      });
      const doc = document.documentElement;
      const atBottom = window.scrollY > 0 && window.innerHeight + window.scrollY >= doc.scrollHeight - 2;
      setActive(activeAnchor(tops, READ_LINE, atBottom));
    };
    const on = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => {
      removeEventListener("scroll", on);
      removeEventListener("resize", on);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [anchors]);

  useEffect(() => {
    if (!tocOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTocOpen(false);
    };
    const onClickOut = (e: MouseEvent) => {
      if (minimapRef.current && !minimapRef.current.contains(e.target as Node)) {
        setTocOpen(false);
      }
    };
    addEventListener("keydown", onKey);
    addEventListener("mousedown", onClickOut);
    return () => {
      removeEventListener("keydown", onKey);
      removeEventListener("mousedown", onClickOut);
    };
  }, [tocOpen]);

  const onTocClick = (e: React.MouseEvent<HTMLAnchorElement>, id: string | null) => {
    setTocOpen(false);
    if (e.currentTarget.hash === location.hash) {
      e.preventDefault();
      scrollToAnchor(id, true);
    }
  };

  const idx = reports.findIndex((r) => r.date === report.date);
  const newer = idx > 0 ? reports[idx - 1] : undefined;
  const older = idx >= 0 ? reports[idx + 1] : undefined;
  const activeId = active ?? anchors[0] ?? null;

  return (
    <div className="page page-issue">
      <div className="corner-theme">
        <ThemeToggle />
      </div>

      {/* 右侧极简微缩横线目录（悬停或点击展开目录卡） */}
      {items.length > 1 ? (
        <aside
          className={`minimap${tocOpen ? " is-open" : ""}`}
          ref={minimapRef}
          aria-label="本期目录"
          onMouseEnter={() => setTocOpen(true)}
          onMouseLeave={() => setTocOpen(false)}
        >
          <button
            type="button"
            className="minimap-trigger"
            aria-expanded={tocOpen}
            aria-label="展开目录"
            onClick={() => setTocOpen((v) => !v)}
          >
            {items.map((t) => (
              <span key={t.id} className={`minimap-bar${activeId === t.id ? " is-active" : ""}`} />
            ))}
          </button>
          <nav className="minimap-panel" aria-label={`${shortTitle(report)}目录`}>
            <ol className="minimap-list">
              {items.map((t) => (
                <li key={t.id}>
                  <a
                    href={href.chapter(report.date, t.chapter)}
                    aria-current={activeId === t.id ? "location" : undefined}
                    onClick={(e) => onTocClick(e, t.id)}
                  >
                    {t.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
        </aside>
      ) : null}

      <main className="article" id="main">
        <div className="article-back-row">
          <a className="back-btn" href={href.home()} aria-label="返回全部日报" title="全部日报">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M10 3L5 8L10 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </a>
        </div>

        <header className="article-head">
          <h1 className="article-title">{shortTitle(report)}</h1>
          <p className="article-meta">
            {zhDay(report.date)} {zhWeekday(report.date)} · 关注清单日报
          </p>
          <p className="article-lead">
            <Rich text={cleanSummary(report)} />
          </p>
        </header>

        <div className="article-body">
          {chapters.map((c) => (
            <section key={c.id} className="article-section" aria-labelledby={anchorId(c.id)}>
              <h2 className="section-subhead" id={anchorId(c.id)}>
                {c.title}
              </h2>
              <div className="prose">
                {c.lead}
                {c.sections.map((s) => (
                  <div key={s.id} className="subsection">
                    {s.hideTitle ? (
                      <h3 id={anchorId(c.id, s.id)} className="sr-only">
                        {s.title}
                      </h3>
                    ) : (
                      <h3 id={anchorId(c.id, s.id)} className="sub-title">
                        {s.title}
                      </h3>
                    )}
                    {s.body}
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>

        <IssueFootnote report={report} />

        <nav className="pager" aria-label="其他期">
          {older ? (
            <a className="pager-prev" href={href.issue(older.date)}>
              ← {shortTitle(older)}
            </a>
          ) : (
            <span />
          )}
          {newer ? (
            <a className="pager-next" href={href.issue(newer.date)}>
              {shortTitle(newer)} →
            </a>
          ) : (
            <a className="pager-next" href={href.home()}>
              全部日报 →
            </a>
          )}
        </nav>
      </main>
    </div>
  );
}

/**
 * 极简首页（v3）：540px 居中纯文本目录，保留 Daily 橙色 Logo，按月份细线分组。
 */
export function HomePage() {
  const entries = homeEntries(reports);
  const groups = useMemo(() => groupByMonth(entries), [entries]);
  const today = todayInBeijing();

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="page page-home">
      <div className="corner-theme">
        <ThemeToggle />
      </div>

      <main className="home-col" id="main">
        <header className="home-intro">
          <Mark size={32} />
          <div className="home-greet-row">
            <h1 className="home-greeting">Hello, Linke</h1>
            <span className="home-clock">CST · {zhDay(today)}</span>
          </div>
          <p className="home-desc">
            关注清单日报。每天 08:40 自动整理市场情绪、协议收入、链上活跃与 DexScreener 新资料代币，像读一封晨报一样看完当日变化。
          </p>
        </header>

        {groups.length ? (
          <div className="home-groups">
            {groups.map((g) => (
              <section key={g.label} className="home-group" aria-label={g.label}>
                <hr className="group-rule" />
                <h2 className="group-title">{g.label}</h2>
                <ul className="issue-list">
                  {g.items.map((r) => (
                    <li key={r.date}>
                      <a className="issue-row" href={href.issue(r.date)}>
                        <span className="issue-row-left">
                          <span className={`issue-row-title${r.latest ? " is-latest" : ""}`}>
                            {shortTitle(r)} · {zhWeekday(r.date)}
                          </span>
                          {r.latest ? (
                            <span className="latest-dot-tag">
                              <span className="latest-dot" aria-hidden="true" />
                              最新
                            </span>
                          ) : null}
                        </span>
                        <span className="issue-row-meta">{keyFigure(r)}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        ) : (
          <p className="home-empty">还没有日报。</p>
        )}

        <footer className="home-footer">
          <hr className="footnote-rule" />
          <p className="footnote-text">
            共 {entries.length} 期 · 每日 08:40 北京时间自动更新 · 数据来自 Alternative.me、DefiLlama、TehcScreener 与 DexScreener。
          </p>
        </footer>
      </main>
    </div>
  );
}

export function NotFound({ what, back = "#/" }: { what: string; back?: string }) {
  return (
    <div className="page page-home">
      <div className="corner-theme">
        <ThemeToggle />
      </div>
      <main className="home-col" id="main">
        <header className="home-intro">
          <Mark size={32} />
          <h1 className="home-greeting">找不到这一页</h1>
          <p className="home-desc">{what}</p>
        </header>
        <p style={{ marginTop: 24 }}>
          <a className="issue-row-title" href={back}>
            ← 回到全部日报
          </a>
        </p>
      </main>
    </div>
  );
}
