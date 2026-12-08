import { useState, type ReactNode } from "react";
import { useTheme } from "@/lib/theme";
import type { Tone } from "@/lib/tone";
import { fngTone, toneClass } from "@/lib/tone";
import { Ext } from "@/lib/rich";
import { mmdd, moved } from "@/lib/format";
// 站点 logo（小于 4 KB，构建时由 Vite 内联为 data URI，不产生额外请求）
import logoUrl from "@/assets/logo.svg";
export { logoUrl };

/** 描边胶囊标签 */
export function Pill({ children, tone = "accent" }: { children: ReactNode; tone?: "accent" | "muted" }) {
  return <span className={`pill pill-${tone}`}>{children}</span>;
}

/** 正文里的「名称 — 说明」条目，名称加重 */
export function Term({ name, children }: { name: ReactNode; children?: ReactNode }) {
  return (
    <li>
      <span className="term">{name}</span>
      {children ? <> — {children}</> : null}
    </li>
  );
}

export type Column<T> = {
  label: string;
  cell: (row: T) => ReactNode;
  num?: boolean;
};

/** 数据表：窄屏横向滚动，数字列右对齐等宽 */
export function Table<T>({ rows, columns, caption }: { rows: T[]; columns: Column<T>[]; caption?: string }) {
  return (
    <div className="table-wrap" role="region" aria-label={caption} tabIndex={0}>
      <table>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.label} scope="col" className={c.num ? "num" : undefined}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {columns.map((c) => (
                <td key={c.label} className={c.num ? "num" : undefined}>
                  {c.cell(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** 小提示框：修订、口径冲突等 */
export function Note({ title, tone = "info", children }: { title?: string; tone?: "info" | "warning" | "danger"; children: ReactNode }) {
  return (
    <aside className={`note note-${tone}`}>
      {title ? <p className="note-title">{title}</p> : null}
      <div className="note-body">{children}</div>
    </aside>
  );
}

/**
 * 文章插图画框：12px 圆角 + 极淡虚线框，下方居中 12px 灰字图注。
 */
export function Figure({ caption, children }: { caption?: ReactNode; children: ReactNode }) {
  return (
    <figure className="fig">
      <div className="fig-frame">{children}</div>
      {caption ? <figcaption className="fig-caption">{caption}</figcaption> : null}
    </figure>
  );
}

/**
 * 项目 / 公链 / 代币圆形图标：优先直接引用外部图标地址（不带 referrer、懒加载），
 * 没有图标或加载失败时显示按名称固定着色的首字母圆标，避免空白灰圆。
 */
export function TokenIcon({ symbol, src, size = 18 }: { symbol: string; src?: string; size?: number }) {
  const [failed, setFailed] = useState(false);
  if (src && !failed) {
    return (
      <img
        className="token-icon"
        src={src}
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size }}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    );
  }
  const ch = Array.from(symbol.trim())[0]?.toUpperCase() ?? "?";
  let h = 0;
  for (const c of symbol) h = (h * 31 + c.codePointAt(0)!) % 360;
  return (
    <span
      className="token-icon token-icon-fallback"
      style={{ ["--h" as string]: h, width: size, height: size }}
      aria-hidden="true"
    >
      {ch}
    </span>
  );
}

/**
 * 恐惧与贪婪 0–100 光谱刻度条：五段语义区间，标出今日圆点与昨日灰竖线。
 */
export function SentimentGauge({
  value,
  labelZh,
  previous,
}: {
  value: number;
  labelZh: string;
  previous?: { date: string; value: number };
}) {
  const clamped = Math.max(0, Math.min(100, value));
  const prevClamped = previous ? Math.max(0, Math.min(100, previous.value)) : null;
  const delta = previous ? value - previous.value : null;
  const tone = fngTone(value);
  return (
    <div className={`gauge gauge-${tone}`}>
      <div className="gauge-head">
        <div className="gauge-readout">
          <span className={`gauge-num ${toneClass(tone)}`}>{value}</span>
          <span className={`gauge-label ${toneClass(tone)}`}>/ 100 · {labelZh}</span>
        </div>
        {previous && delta !== null ? (
          <span className="gauge-delta">
            较 {mmdd(previous.date)}（{previous.value}）{moved(delta, "点")}
          </span>
        ) : null}
      </div>
      <div className="gauge-track-wrap" aria-hidden="true">
        <div className="gauge-segments">
          <span className="gauge-seg gauge-seg-xfear" style={{ flex: 25 }} />
          <span className="gauge-seg gauge-seg-fear" style={{ flex: 20 }} />
          <span className="gauge-seg gauge-seg-neutral" style={{ flex: 10 }} />
          <span className="gauge-seg gauge-seg-greed" style={{ flex: 20 }} />
          <span className="gauge-seg gauge-seg-xgreed" style={{ flex: 25 }} />
        </div>
        {prevClamped !== null ? (
          <span className="gauge-prev-tick" style={{ left: `${prevClamped}%` }} title={`前值 ${previous?.value}`} />
        ) : null}
        <span className="gauge-dot" style={{ left: `${clamped}%` }} />
      </div>
      <div className="gauge-scale" aria-hidden="true">
        <span>0 极度恐惧</span>
        <span>25 恐惧</span>
        <span>50 中性</span>
        <span>75 贪婪</span>
        <span>100</span>
      </div>
    </div>
  );
}

/** 向上取整一个干净的纵轴刻度上限（例如 775K → 800K、204K → 250K） */
function niceMax(v: number): number {
  if (v <= 0) return 1;
  const mag = 10 ** Math.floor(Math.log10(v));
  const norm = v / mag;
  const step = norm <= 1.2 ? 1.2 : norm <= 1.5 ? 1.5 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 4 ? 4 : norm <= 5 ? 5 : norm <= 8 ? 8 : 10;
  return step * mag;
}

/** 简短纵轴刻度文字（如 800K / 400K / 0） */
function shortTick(v: number): string {
  if (v === 0) return "0";
  if (v >= 1e9) return `${Number((v / 1e9).toFixed(1))}B`;
  if (v >= 1e6) return `${Number((v / 1e6).toFixed(1))}M`;
  if (v >= 1e3) return `${Math.round(v / 1e3)}K`;
  return String(Math.round(v));
}

/**
 * 带纵轴刻度、网格线与峰值标注的柱状图（用于协议日收入双图并排展示）。
 */
export function RevenuePlot({
  name,
  iconSrc,
  url,
  latestText,
  deltaText,
  points,
  format,
  tone,
}: {
  name: string;
  iconSrc?: string;
  url?: string;
  latestText: string;
  deltaText?: string;
  points: { key: string; tick: string; value: number }[];
  format: (v: number) => string;
  tone?: Tone;
}) {
  const peak = points.reduce((best, p, i) => (p.value > best.value ? { value: p.value, idx: i } : best), { value: -1, idx: -1 });
  const yMax = niceMax(Math.max(peak.value, 1));
  const last = points.length - 1;
  const midIdx = Math.floor(last / 2);

  return (
    <div className={`rev-plot${tone ? ` chart-tone-${tone}` : ""}`}>
      <div className="rev-plot-head">
        <span className="rev-plot-brand">
          <TokenIcon symbol={name} src={iconSrc} size={18} />
          {url ? (
            <Ext href={url} className="rev-plot-name">
              {name}
            </Ext>
          ) : (
            <span className="rev-plot-name">{name}</span>
          )}
        </span>
        <span className="rev-plot-stat">
          <span className={`rev-plot-val${tone ? ` ${toneClass(tone)}` : ""}`}>{latestText}</span>
          {deltaText ? <span className={`rev-plot-delta${tone ? ` ${toneClass(tone)}` : ""}`}>{deltaText}</span> : null}
        </span>
      </div>

      <div className="rev-grid">
        <div className="rev-yaxis" aria-hidden="true">
          <span>{shortTick(yMax)}</span>
          <span>{shortTick(yMax / 2)}</span>
          <span>0</span>
        </div>
        <div className="rev-canvas">
          <div className="rev-bars" aria-hidden="true">
            <span className="rev-gridline rev-gridline-top" />
            <span className="rev-gridline rev-gridline-mid" />
            {points.map((p, i) => {
              const isLast = i === last;
              const isPeak = i === peak.idx && !isLast;
              const pctH = Math.max(3, (p.value / yMax) * 100);
              return (
                <div className="rev-slot" key={p.key} title={`${p.key}  ${format(p.value)}`}>
                  {isPeak ? <span className="rev-peak-tag">{format(p.value)}</span> : null}
                  <span
                    className={`rev-bar${isLast ? " is-latest" : isPeak ? " is-peak" : ""}`}
                    style={{ height: `${pctH}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="rev-xaxis" aria-hidden="true">
            <span>{points[0]?.tick ?? ""}</span>
            <span>{points[midIdx]?.tick ?? ""}</span>
            <span className="is-latest">{points[last]?.tick ?? ""}</span>
          </div>
        </div>
      </div>

      <details className="chart-table">
        <summary>{name} 逐日数值</summary>
        <Table
          caption={`${name} Daily Revenue`}
          rows={points}
          columns={[
            { label: "日期", cell: (p) => p.key },
            { label: "收入", cell: (p) => format(p.value), num: true },
          ]}
        />
      </details>
    </div>
  );
}

/**
 * 紧凑多日柱状图（用于 Trench 近 5 日趋势，每根柱顶直接标数值）。
 */
export function Columns({
  points,
  format,
  label,
  tone,
  showAllValues = false,
}: {
  points: { key: string; tick: string; value: number }[];
  format: (v: number) => string;
  label: string;
  tone?: Tone;
  showAllValues?: boolean;
}) {
  const max = Math.max(...points.map((p) => p.value), 0) || 1;
  const last = points.length - 1;
  return (
    <div className={`col-chart${tone ? ` chart-tone-${tone}` : ""}`}>
      <div className="col-plot" aria-hidden="true">
        {points.map((p, i) => {
          const isLast = i === last;
          return (
            <div className="col-slot" key={p.key} title={`${p.key}  ${format(p.value)}`}>
              {showAllValues || isLast ? (
                <span className={`col-val${isLast ? " is-latest" : ""}`}>{format(p.value)}</span>
              ) : null}
              <span
                className={`col-bar${isLast ? " is-latest" : ""}`}
                style={{ height: `${Math.max(8, (p.value / max) * 100)}%` }}
              />
            </div>
          );
        })}
      </div>
      <div className="col-axis" aria-hidden="true">
        {points.map((p, i) => (
          <span key={p.key} className={i === last ? "is-latest" : undefined}>
            {showAllValues || i === last || (i % 3 === 0 && last - i >= 2) ? p.tick : ""}
          </span>
        ))}
      </div>
      <details className="chart-table">
        <summary>{label}：逐日数值</summary>
        <Table
          caption={label}
          rows={points}
          columns={[
            { label: "日期", cell: (p) => p.key },
            { label: "数值", cell: (p) => format(p.value), num: true },
          ]}
        />
      </details>
    </div>
  );
}

export type BarRow = {
  key: string;
  label: string;
  href?: string;
  title?: string;
  iconSymbol?: string;
  iconSrc?: string;
  badge?: string;
  ratio: number; // 0..1
  color?: string;
  colorTone?: Tone;
  valueText: string;
  subText?: string;
  subTone?: Tone;
};

/**
 * 水平条形图：左图标+名称，中比例条（可选 50% 中位数参考线），右主值+次值。
 */
export function HorizontalBarChart({
  title,
  meta,
  rows,
  medianLine = false,
  compact = false,
}: {
  title: string;
  meta?: string;
  rows: BarRow[];
  medianLine?: boolean;
  compact?: boolean;
}) {
  return (
    <div className={`hbar-block${compact ? " hbar-compact" : ""}`}>
      <div className="hbar-head">
        <span className="hbar-title">{title}</span>
        {meta ? <span className="hbar-meta">{meta}</span> : null}
      </div>
      <ul className="hbar-list">
        {rows.map((r) => {
          const pctW = Math.max(3, Math.min(100, r.ratio * 100));
          return (
            <li key={r.key} className="hbar-row" title={r.title}>
              <span className="hbar-name-cell">
                {r.iconSymbol ? <TokenIcon symbol={r.iconSymbol} src={r.iconSrc} size={18} /> : null}
                {r.href ? (
                  <Ext href={r.href} className="hbar-label hbar-link">
                    {r.label}
                  </Ext>
                ) : (
                  <span className="hbar-label">{r.label}</span>
                )}
                {r.badge ? <Pill tone="muted">{r.badge}</Pill> : null}
              </span>
              <span className="hbar-track" aria-hidden="true">
                {medianLine ? <span className="hbar-median" /> : null}
                <span
                  className={`hbar-fill${r.colorTone ? ` hbar-tone-${r.colorTone}` : ""}`}
                  style={{
                    width: `${pctW}%`,
                    ...(r.color ? { background: r.color } : {}),
                  }}
                />
              </span>
              <span className="hbar-val">{r.valueText}</span>
              {r.subText !== undefined ? (
                <span className={`hbar-sub${r.subTone ? ` ${toneClass(r.subTone)}` : ""}`}>{r.subText}</span>
              ) : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/**
 * 极简纯 SVG 折线图（用于近 90 日山寨季指数与 BTC 市占率双图并排展示，零外部图表依赖）。
 */
export function LinePlot({
  title,
  url,
  latestText,
  deltaText,
  deltaTone,
  points,
  format,
  yTickFormat,
  colorVar,
  domain,
  refLines = [],
  tableLabel = "数值",
}: {
  title: string;
  url?: string;
  latestText: string;
  deltaText?: string;
  deltaTone?: Tone;
  points: { key: string; tick: string; value: number }[];
  format: (v: number) => string;
  yTickFormat?: (v: number) => string;
  colorVar: string;
  domain?: [number, number];
  refLines?: { value: number; label: string }[];
  tableLabel?: string;
}) {
  if (!points.length) return null;
  const W = 260;
  const H = 112;
  const padTop = 12;
  const padBottom = 10;
  const padLeft = 2;
  const padRight = 6;
  const plotW = W - padLeft - padRight;
  const plotH = H - padTop - padBottom;

  const allVals = [...points.map((p) => p.value), ...refLines.map((r) => r.value)];
  let yMin: number;
  let yMax: number;
  if (domain) {
    [yMin, yMax] = domain;
  } else {
    const rawMin = Math.min(...allVals);
    const rawMax = Math.max(...allVals);
    const pad = Math.max((rawMax - rawMin) * 0.16, 0.6);
    yMin = Math.max(0, rawMin - pad);
    yMax = rawMax + pad;
  }
  const span = Math.max(yMax - yMin, 1e-6);
  const n = points.length;
  const xAt = (i: number) => (n === 1 ? padLeft + plotW / 2 : padLeft + (i / (n - 1)) * plotW);
  const yAt = (v: number) => padTop + (1 - (v - yMin) / span) * plotH;

  const lineD = points.map((p, i) => `${i === 0 ? "M" : "L"}${xAt(i).toFixed(1)} ${yAt(p.value).toFixed(1)}`).join(" ");
  const baseY = (padTop + plotH).toFixed(1);
  const areaD = `${lineD} L${xAt(n - 1).toFixed(1)} ${baseY} L${xAt(0).toFixed(1)} ${baseY} Z`;
  const lastXPct = (xAt(n - 1) / W) * 100;
  const lastYPct = (yAt(points[n - 1].value) / H) * 100;
  const midIdx = Math.floor((n - 1) / 2);
  const gradId = `lp-${title.replace(/[^a-z0-9]/gi, "").toLowerCase()}`;
  const fmtY = yTickFormat ?? format;
  const recent = points.slice(-14);

  return (
    <div className="line-plot">
      <div className="rev-plot-head">
        <span className="rev-plot-brand">
          <span className="line-plot-swatch" style={{ background: colorVar }} aria-hidden="true" />
          {url ? (
            <Ext href={url} className="rev-plot-name">
              {title}
            </Ext>
          ) : (
            <span className="rev-plot-name">{title}</span>
          )}
        </span>
        <span className="rev-plot-stat">
          <span className="rev-plot-val">{latestText}</span>
          {deltaText ? <span className={`rev-plot-delta${deltaTone ? ` ${toneClass(deltaTone)}` : ""}`}>{deltaText}</span> : null}
        </span>
      </div>

      <div className="rev-grid">
        <div className="rev-yaxis" aria-hidden="true">
          <span>{fmtY(yMax)}</span>
          <span>{fmtY((yMax + yMin) / 2)}</span>
          <span>{fmtY(yMin)}</span>
        </div>
        <div className="rev-canvas">
          <div className="line-plot-stage" role="img" aria-label={`${title} 近 ${n} 日走势，最新 ${latestText}`}>
            <svg className="line-plot-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={colorVar} stopOpacity="0.16" />
                  <stop offset="100%" stopColor={colorVar} stopOpacity="0" />
                </linearGradient>
              </defs>
              {refLines.map((rf) => {
                const ry = yAt(rf.value);
                return (
                  <line
                    key={rf.label}
                    x1={padLeft}
                    x2={W - padRight}
                    y1={ry}
                    y2={ry}
                    className="line-plot-ref"
                    vectorEffect="non-scaling-stroke"
                  />
                );
              })}
              <path d={areaD} fill={`url(#${gradId})`} />
              <path
                d={lineD}
                fill="none"
                stroke={colorVar}
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            {refLines.map((rf) => {
              const ryPct = (yAt(rf.value) / H) * 100;
              return (
                <span key={rf.label} className="line-plot-ref-label" style={{ top: `${ryPct}%` }} aria-hidden="true">
                  {rf.label}
                </span>
              );
            })}
            <span
              className="line-plot-dot"
              style={{ left: `${lastXPct}%`, top: `${lastYPct}%`, background: colorVar }}
              aria-hidden="true"
            />
          </div>
          <div className="rev-xaxis" aria-hidden="true">
            <span>{points[0]?.tick ?? ""}</span>
            <span>{points[midIdx]?.tick ?? ""}</span>
            <span className="is-latest">{points[n - 1]?.tick ?? ""}</span>
          </div>
        </div>
      </div>

      <details className="chart-table">
        <summary>{title} 近 {recent.length} 日数值</summary>
        <Table
          caption={`${title} 近期数值`}
          rows={recent}
          columns={[
            { label: "日期", cell: (p) => p.key },
            { label: tableLabel, cell: (p) => format(p.value), num: true },
          ]}
        />
      </details>
    </div>
  );
}

/** 右上角极简半圆明暗切换按钮 */
export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const dark = theme === "dark";
  return (
    <button
      type="button"
      className="icon-btn"
      onClick={toggle}
      aria-label={dark ? "切换到浅色" : "切换到深色"}
      title={dark ? "浅色" : "深色"}
    >
      <svg width="18" height="18" viewBox="0 0 20 20" fill="none" aria-hidden="true">
        <circle cx="10" cy="10" r="6.5" stroke="currentColor" strokeWidth="1.4" />
        <path d={dark ? "M10 3.5A6.5 6.5 0 0 0 10 16.5V3.5Z" : "M10 3.5A6.5 6.5 0 0 1 10 16.5V3.5Z"} fill="currentColor" />
      </svg>
    </button>
  );
}

/** 站点标记：首页 32px，点回首页 */
export function Mark({ size = 32 }: { size?: number }) {
  return (
    <a className="mark" href="#/" aria-label="关注清单日报首页" style={{ width: size, height: size }}>
      <img src={logoUrl} alt="" width={size} height={size} />
    </a>
  );
}
