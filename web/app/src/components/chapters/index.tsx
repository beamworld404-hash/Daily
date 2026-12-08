import type { ReactNode } from "react";
import type { CheckStatus, ListedToken, Report } from "@/lib/types";
import { changePct, mmdd, moved, num, pct, usd, zhDay } from "@/lib/format";
import { Ext, Rich } from "@/lib/rich";
import {
  Columns,
  Figure,
  HorizontalBarChart,
  LinePlot,
  Note,
  Pill,
  RevenuePlot,
  SentimentGauge,
  Term,
  type BarRow,
} from "@/components/ui";
import { dirTone, fngTone, heatTone, toneClass, trenchTone } from "@/lib/tone";

/** 一章 = 文章页里的一个轻标题区块；一节 = 章下的子锚点 */
export type Section = { id: string; title: string; body: ReactNode; hideTitle?: boolean };
export type Chapter = {
  id: string;
  title: string;
  desc: string;
  dateLabel?: string;
  pill?: string;
  lead?: ReactNode;
  sections: Section[];
};

const STATUS: Record<CheckStatus, string> = { ok: "成功", partial: "部分", skipped: "跳过", failed: "失败" };

/** 过滤「从 $421.29K 修订为 $421.29K」这种四舍五入后数字完全相同的无意义修订提示 */
export function isMeaningfulNotice(n: { title: string; text: string }): boolean {
  if (n.title !== "数据修订") return true;
  const m = n.text.match(/从上一期报道的\s*(\$[\d.,]+[KMB]?)\s*修订为\s*(\$[\d.,]+[KMB]?)/);
  if (m && m[1] === m[2]) return false;
  return true;
}

/**
 * 链图标：引用 DexScreener 的链图标（https://dd.dexscreener.com/ds-data/chains/{链}.png）。
 */
const CHAIN_IDS: Record<string, string> = { hyperevm: "hyperevm" };
function chainIconUrl(name: string): string | undefined {
  const key = name.trim().toLowerCase();
  const id = CHAIN_IDS[key] ?? key;
  return /^[a-z0-9-]+$/.test(id) ? `https://dd.dexscreener.com/ds-data/chains/${id}.png` : undefined;
}

const CHAIN_COLORS: Record<string, string> = {
  solana: "#7c3aed",
  base: "#2563eb",
  robinhood: "#16a34a",
  hyperevm: "#0d9488",
  arc: "#ea580c",
  ethereum: "#4f46e5",
  bsc: "#ca8a04",
};

/**
 * 协议 / 机器人 / 发射台图标：引用 DefiLlama 图标（https://icons.llamao.fi/icons/protocols/{slug}?w=48&h=48）。
 */
const BOT_SLUGS: Record<string, string> = { "pumpfun app": "pump.fun", terminal: "padre" };
const PAD_SLUGS: Record<string, string> = {
  pumpfun: "pump.fun",
  letsbonk: "letsbonk.fun",
  ponsfamily: "pons",
  pons: "pons",
  stonk: "stonkfun",
  boop: "boop.fun",
  flap: "flap-sh",
};
function llamaIconUrl(name: string, slugs: Record<string, string> = {}): string | undefined {
  const key = name.trim().toLowerCase();
  const slug = slugs[key] ?? key.replace(/\s+/g, "-");
  return /^[a-z0-9.-]+$/.test(slug) ? `https://icons.llamao.fi/icons/protocols/${slug}?w=48&h=48` : undefined;
}

/** DexScreener 代币图标：优先使用 JSON 里记录的 icon，历史期缺省时回退到 DexScreener 官方链+地址图床 */
function tokenIconUrl(t: { icon?: string; chain?: string; address?: string }): string | undefined {
  if (t.icon) return t.icon;
  if (t.chain && t.address && /^[a-z0-9-]+$/i.test(t.chain) && /^[a-z0-9]+$/i.test(t.address)) {
    return `https://dd.dexscreener.com/ds-data/tokens/${t.chain.toLowerCase()}/${t.address}.png`;
  }
  return undefined;
}

/** TehcScreener 发射台名形如「solana / pumpfun」：拆出链与发射台名 */
function splitPad(full: string): { chain: string | null; name: string } {
  const i = full.indexOf(" / ");
  return i > 0 ? { chain: full.slice(0, i), name: full.slice(i + 3) } : { chain: null, name: full };
}

/** Trench 分项名英文显示 */
const TERM_EN: [string, string][] = [
  ["发射台成交额", "Launchpad Volume"],
  ["发射台收入", "Launchpad Revenue"],
  ["机器人成交额", "Bot Volume"],
  ["机器人手续费", "Bot Fees"],
  ["新发射", "New Launches"],
  ["发射台", "Launchpads"],
  ["机器人", "Bots"],
];
const termEn = (text: string) => TERM_EN.reduce((t, [zh, en]) => t.replaceAll(zh, en), text);

/** ── 第 1 章：市场情绪与轮动（Fear & Greed 光谱刻度条 + 山寨季 / BTC.D 双折线图） ── */
function altSeasonZh(v: number): string {
  if (v >= 75) return "山寨季";
  if (v <= 25) return "BTC 季";
  return "中性";
}

function sentiment(r: Report): Chapter | null {
  const fng = r.fng;
  const rot = r.rotation;
  if (!fng && !rot) return null;

  const alt = rot?.altcoin_season;
  const dom = rot?.btc_dominance;
  const hasRot = Boolean(alt || dom);

  const d = fng?.previous ? fng.latest.value - fng.previous.value : null;
  const intro = fng ? (
    <p>
      今日 {fng.source} 恐惧贪婪指数报{" "}
      <span className={toneClass(fngTone(fng.latest.value))}>
        {fng.latest.value}（{fng.latest.class_zh}）
      </span>
      {fng.previous && d !== null ? (
        <>
          ，较 {mmdd(fng.previous.date)} 的 {fng.previous.value}{" "}
          <span className={toneClass(dirTone(d))}>{moved(d, "点")}</span>
        </>
      ) : null}
      。
    </p>
  ) : null;
  const caption = fng
    ? `${fng.source} 恐惧贪婪指数 · ${mmdd(fng.latest.date)} 读数 ${fng.latest.value} / 100${
        fng.previous && d !== null ? `（前值 ${fng.previous.value}，${moved(d, "点")}）` : ""
      }`
    : undefined;

  const altDelta = alt?.previous ? alt.value - alt.previous.value : null;
  const domAvg = dom?.history.length
    ? dom.history.reduce((s, p) => s + p.value, 0) / dom.history.length
    : null;
  const rotIntro = hasRot ? (
    <p>
      资金轮动上，{rot?.source ?? "CoinMarketCap"}
      {alt ? (
        <>
          {" "}
          山寨季指数报{" "}
          <span className={toneClass(alt.value >= 75 ? "up" : alt.value <= 25 ? "cold" : "mild")}>
            {alt.value}（{altSeasonZh(alt.value)}）
          </span>
          {altDelta !== null && altDelta !== 0 ? (
            <>
              ，较前日 <span className={toneClass(dirTone(altDelta))}>{moved(altDelta, "点")}</span>
            </>
          ) : null}
        </>
      ) : null}
      {alt && dom ? "；" : " "}
      {dom ? (
        <>
          BTC 市占率报 <strong className="term">{dom.value.toFixed(2)}%</strong>
          {dom.change_30d !== undefined ? (
            <>
              ，近 30 日{" "}
              <span className={toneClass(dirTone(dom.change_30d))}>
                {dom.change_30d >= 0 ? "上升" : "下降"} {Math.abs(dom.change_30d).toFixed(2)} 个百分点
              </span>
            </>
          ) : null}
        </>
      ) : null}
      。
    </p>
  ) : null;

  const rotDays = Math.max(alt?.history.length ?? 0, dom?.history.length ?? 0);
  const dateStr = fng?.latest.date ?? alt?.date ?? dom?.date;

  return {
    id: "sentiment",
    title: hasRot ? "市场情绪与轮动" : "市场情绪",
    desc: [
      fng ? `Fear & Greed ${fng.latest.value}（${fng.latest.class_zh}）` : null,
      alt ? `Altcoin Season ${alt.value}` : null,
      dom ? `BTC.D ${dom.value.toFixed(1)}%` : null,
    ]
      .filter(Boolean)
      .join(" · "),
    dateLabel: dateStr ? `UTC ${mmdd(dateStr)}` : undefined,
    sections: [
      {
        id: "fng",
        title: hasRot ? "市场情绪与资金轮动" : "恐惧与贪婪指数",
        hideTitle: true,
        body: (
          <>
            {intro}
            {fng ? (
              <Figure caption={caption}>
                <SentimentGauge value={fng.latest.value} labelZh={fng.latest.class_zh} previous={fng.previous} />
              </Figure>
            ) : null}
            {rotIntro}
            {hasRot ? (
              <Figure
                caption={`${rot?.source ?? "CoinMarketCap"} 近 ${rotDays} 日山寨季指数（0–100，≥75 为山寨季）与 BTC 市占率走势`}
              >
                <div className="rev-dual">
                  {alt ? (
                    <LinePlot
                      title="Altcoin Season"
                      url="https://coinmarketcap.com/charts/altcoin-season-index/"
                      latestText={`${alt.value} / 100`}
                      deltaText={altDelta !== null ? `${altDelta > 0 ? "↑" : altDelta < 0 ? "↓" : "→"}${Math.abs(altDelta)}` : undefined}
                      deltaTone={altDelta !== null ? dirTone(altDelta) : undefined}
                      points={alt.history.map((h) => ({ key: h.date, tick: mmdd(h.date), value: h.value }))}
                      format={(v) => String(Math.round(v))}
                      colorVar="var(--line-alt)"
                      domain={[0, 100]}
                      refLines={[
                        { value: 75, label: "75 山寨季" },
                        { value: 25, label: "25 BTC 季" },
                      ]}
                      tableLabel="指数"
                    />
                  ) : null}
                  {dom ? (
                    <LinePlot
                      title="BTC Dominance"
                      url="https://coinmarketcap.com/charts/bitcoin-dominance/"
                      latestText={`${dom.value.toFixed(2)}%`}
                      deltaText={
                        dom.change_30d !== undefined
                          ? `30d ${dom.change_30d > 0 ? "↑" : dom.change_30d < 0 ? "↓" : "→"}${Math.abs(dom.change_30d).toFixed(2)}%`
                          : undefined
                      }
                      deltaTone={dom.change_30d !== undefined ? dirTone(dom.change_30d) : undefined}
                      points={dom.history.map((h) => ({ key: h.date, tick: mmdd(h.date), value: h.value }))}
                      format={(v) => `${v.toFixed(2)}%`}
                      yTickFormat={(v) => `${v.toFixed(1)}%`}
                      colorVar="var(--line-btc)"
                      refLines={domAvg !== null ? [{ value: domAvg, label: `均值 ${domAvg.toFixed(1)}%` }] : []}
                      tableLabel="市占率"
                    />
                  ) : null}
                </div>
              </Figure>
            ) : null}
          </>
        ),
      },
    ],
  };
}

/** ── 第 2 章：协议日收入（FOMO / GMGN 双柱图） ── */
function revenueChapter(r: Report): Chapter | null {
  const rev = r.revenue;
  if (!rev || !rev.protocols.length) return null;
  const ticks = rev.dates.map(mmdd);
  const latestDate = rev.dates[rev.dates.length - 1];
  const firstDate = rev.dates[0];

  const summaryParts = rev.protocols.map((p, idx) => {
    const latest = p.values[p.values.length - 1];
    const prev = p.values[p.values.length - 2];
    const delta = prev ? changePct(latest, prev) : null;
    const athPct = p.ath ? (latest / p.ath.usd) * 100 : null;
    return (
      <span key={p.name}>
        {idx > 0 ? "；" : ""}
        {p.name} 收入 <strong className="term">{usd(latest)}</strong>
        {delta !== null ? (
          <>
            ，较前日{" "}
            <span className={toneClass(dirTone(delta))}>
              {delta >= 0 ? "上升" : "下降"} {pct(Math.abs(delta))}
            </span>
          </>
        ) : null}
        {p.ath && athPct !== null ? (
          <>
            ，占历史最高（{usd(p.ath.usd)}）的{" "}
            <span className={toneClass(heatTone(athPct))}>{pct(athPct)}</span>
          </>
        ) : null}
      </span>
    );
  });

  const meaningfulNotes = (rev.notes ?? []).filter(
    (n) => !/从上一期报道的\s*(\$[\d.,]+[KMB]?)\s*修订为\s*\1/.test(n),
  );

  return {
    id: "onchain",
    title: "协议日收入",
    desc: rev.protocols.map((p) => `${p.name} ${usd(p.values[p.values.length - 1])}`).join(" · "),
    dateLabel: `UTC ${mmdd(latestDate)} 结算`,
    sections: [
      {
        id: "revenue",
        title: "协议日收入",
        hideTitle: true,
        body: (
          <>
            <p>
              DefiLlama 最新完整日（UTC {mmdd(latestDate)}）显示，{summaryParts}。
            </p>
            <Figure
              caption={`${rev.source} 近 ${rev.dates.length} 日日收入（UTC ${mmdd(firstDate)} 至 ${mmdd(latestDate)}）· 彩色柱为最新完整日`}
            >
              <div className="rev-dual">
                {rev.protocols.map((p) => {
                  const latest = p.values[p.values.length - 1];
                  const prev = p.values[p.values.length - 2];
                  const delta = prev ? changePct(latest, prev) : null;
                  const tone = delta !== null ? dirTone(delta) : undefined;
                  return (
                    <RevenuePlot
                      key={p.name}
                      name={p.name}
                      iconSrc={llamaIconUrl(p.name)}
                      url={p.url}
                      latestText={usd(latest)}
                      deltaText={delta !== null ? `${delta > 0 ? "↑" : delta < 0 ? "↓" : "→"}${Math.abs(delta).toFixed(1)}%` : undefined}
                      tone={tone}
                      format={usd}
                      points={rev.dates.map((d, i) => ({ key: d, tick: ticks[i], value: p.values[i] }))}
                    />
                  );
                })}
              </div>
            </Figure>
            {meaningfulNotes.length ? (
              <p className="prose-note">
                {meaningfulNotes.map((n, i) => (
                  <span key={i}>
                    {i > 0 ? " " : ""}
                    <Rich text={n} />
                  </span>
                ))}
              </p>
            ) : null}
          </>
        ),
      },
    ],
  };
}

/** ── 第 3 章：Trench 热度与分项 ── */
function trenchSection(r: Report): Chapter | null {
  const tr = r.tehc?.trench;
  if (!tr) return null;
  const tone = trenchTone(tr.score, tr.label);
  const hist = tr.history ?? [];
  const prev = hist.length >= 2 ? hist[hist.length - 2] : undefined;
  const diff = prev ? tr.score - prev.score : null;

  const comps = [...(tr.components ?? [])].sort((a, b) => b.percentile - a.percentile);
  const belowHalf = comps.filter((c) => c.percentile < 50).length;
  const coldest = comps.length ? comps[comps.length - 1] : undefined;

  const compRows: BarRow[] = comps.map((c) => ({
    key: c.name,
    label: termEn(c.name),
    ratio: c.percentile / 100,
    colorTone: c.percentile <= 10 ? "down" : heatTone(c.percentile),
    valueText: c.usd !== undefined ? usd(c.usd) : c.count !== undefined ? num(c.count) : "--",
    subText: `${c.percentile}%`,
    subTone: c.percentile <= 10 ? "down" : heatTone(c.percentile),
  }));

  return {
    id: "trench",
    title: "Trench 热度与分项",
    desc: `Trench ${tr.score}（${tr.label_zh ?? tr.label}）`,
    dateLabel: `UTC ${mmdd(tr.date)} 结算`,
    sections: [
      {
        id: "trench",
        title: "Trench 热度",
        hideTitle: true,
        body: (
          <>
            <p>
              TehcScreener Trench 指数（{mmdd(tr.date)}）为{" "}
              <span className={toneClass(tone)}>
                {tr.score}（{tr.label_zh ?? tr.label}）
              </span>
              {prev && diff !== null ? (
                <>
                  ，较 {mmdd(prev.date)} 的 {prev.score}{" "}
                  <span className={toneClass(dirTone(diff))}>{moved(diff, "分")}</span>
                </>
              ) : null}
              。
              {comps.length ? (
                <>
                  五项构成中，{belowHalf} 项位于历史中位数以下
                  {coldest ? `，其中 ${termEn(coldest.name)} 处于 ${coldest.percentile}% 分位` : ""}。
                </>
              ) : null}
            </p>
            <Figure
              caption={`Trench 近 ${hist.length || 1} 日走势${comps.length ? `与 ${comps.length} 项指标历史分位（竖线为 50% 历史中位数）` : ""}`}
            >
              <div className="fig-subhead">
                <span>近 {hist.length || 1} 日综合分数</span>
                <span className={toneClass(tone)}>
                  {tr.score} / 100 · {tr.label_zh ?? tr.label}
                  {diff !== null ? `（${moved(diff, "分")}）` : ""}
                </span>
              </div>
              {hist.length ? (
                <Columns
                  label="Trench 分数"
                  format={String}
                  tone={tone}
                  showAllValues
                  points={hist.map((h) => ({ key: h.date, tick: mmdd(h.date), value: h.score }))}
                />
              ) : null}
              {compRows.length ? (
                <>
                  <hr className="fig-rule" />
                  <HorizontalBarChart title="分项历史分位（0% – 100%）" rows={compRows} medianLine compact />
                </>
              ) : null}
            </Figure>
          </>
        ),
      },
    ],
  };
}

/** ── 第 4 章：发射台、机器人与公链（全水平条形图 + 真实图标） ── */
function ecosystemChapter(r: Report): Chapter | null {
  const t = r.tehc;
  if (!t || (!t.launchpads && !t.bots && !t.chains)) return null;

  const lp = t.launchpads;
  const bots = t.bots;
  const chains = t.chains;

  const lpTop = lp?.rows.slice(0, 5) ?? [];
  const lpMax = lpTop[0]?.volume_usd || 1;
  const lpRows: BarRow[] = lpTop.map((row, idx) => {
    const { chain, name } = splitPad(row.name);
    return {
      key: row.name,
      label: name,
      title: chain ? `${chain} / ${name}` : name,
      iconSymbol: name,
      iconSrc: llamaIconUrl(name, PAD_SLUGS),
      ratio: row.volume_usd / lpMax,
      color: idx === 0 ? "var(--bar-lead)" : "var(--bar-muted)",
      valueText: usd(row.volume_usd),
      subText: `${num(row.launches)} 发射`,
    };
  });

  const botTop = bots?.rows.slice(0, 5) ?? [];
  const botMax = botTop[0]?.volume_usd || 1;
  const botRows: BarRow[] = botTop.map((row, idx) => {
    const low = row.name.toLowerCase();
    const color =
      low === "fomo"
        ? "var(--accent)"
        : low === "gmgn"
          ? "var(--ok)"
          : idx === 0
            ? "var(--bar-lead)"
            : idx === 1
              ? "var(--bar-second)"
              : "var(--bar-muted)";
    return {
      key: row.name,
      label: row.name,
      iconSymbol: row.name,
      iconSrc: llamaIconUrl(row.name, BOT_SLUGS),
      ratio: row.volume_usd / botMax,
      color,
      valueText: usd(row.volume_usd),
      subText: `${usd(row.fees_usd)} 费`,
    };
  });

  const chainList = chains?.rows.slice(0, 5) ?? [];
  const chainMax = chainList[0]?.dex_volume_usd || 1;
  const dateCounts = new Map<string, number>();
  for (const c of chainList) if (c.date) dateCounts.set(c.date, (dateCounts.get(c.date) ?? 0) + 1);
  const majorChainDate = [...dateCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];

  const chainRows: BarRow[] = chainList.map((c) => {
    const key = c.name.trim().toLowerCase();
    return {
      key: c.name,
      label: c.name,
      iconSymbol: c.name,
      iconSrc: chainIconUrl(c.name),
      badge: c.date && majorChainDate && c.date !== majorChainDate ? `截至 ${mmdd(c.date)}` : undefined,
      ratio: c.dex_volume_usd / chainMax,
      color: CHAIN_COLORS[key] ?? "var(--bar-muted)",
      valueText: usd(c.dex_volume_usd),
      subText: `${num(c.wallets)} 钱包`,
    };
  });

  const topPad = lpTop[0];
  const topPadShare = lp?.total?.volume_usd && topPad ? (topPad.volume_usd / lp.total.volume_usd) * 100 : null;
  const topChains = chainList.slice(0, 2);
  const ecoDate =
    majorChainDate ??
    lp?.caption?.match(/\d{4}-\d{2}-\d{2}/)?.[0] ??
    bots?.caption?.match(/\d{4}-\d{2}-\d{2}/)?.[0];

  return {
    id: "ecosystem",
    title: "发射台、机器人与公链",
    desc: [
      lp?.total ? `Launchpads ${usd(lp.total.volume_usd)}` : null,
      bots?.total ? `Bots ${usd(bots.total.volume_usd)}` : null,
    ]
      .filter(Boolean)
      .join(" · "),
    dateLabel: ecoDate ? `UTC ${mmdd(ecoDate)} 结算` : undefined,
    sections: [
      {
        id: "eco",
        title: "发射台、机器人与公链",
        hideTitle: true,
        body: (
          <>
            <p>
              {lp?.total ? (
                <>
                  发射台 24h 总成交 <strong className="term">{usd(lp.total.volume_usd)}</strong>（
                  {num(lp.total.launches)} 次新发射）
                  {topPad && topPadShare !== null
                    ? `，${splitPad(topPad.name).name} 占 ${topPadShare.toFixed(1)}%`
                    : ""}
                  ；
                </>
              ) : null}
              {bots?.total ? (
                <>
                  交易机器人总成交 <strong className="term">{usd(bots.total.volume_usd)}</strong>、手续费{" "}
                  {usd(bots.total.fees_usd)}。
                </>
              ) : null}
              {topChains.length ? (
                <>
                  公链 DEX 成交额仍由{" "}
                  {topChains.map((c, i) => (
                    <span key={c.name}>
                      {i > 0 ? " 与 " : ""}
                      {c.name}（{usd(c.dex_volume_usd)}）
                    </span>
                  ))}{" "}
                  领跑。
                </>
              ) : null}
            </p>

            {lpRows.length || botRows.length ? (
              <Figure
                caption={`发射台前 ${lpRows.length} 与交易机器人前 ${botRows.length} 24h 成交额分布${
                  bots?.warning ? " · 机器人手续费与 DefiLlama 口径不同" : ""
                }`}
              >
                {lpRows.length ? (
                  <HorizontalBarChart
                    title={`发射台成交额（Launchpads Top ${lpRows.length}）`}
                    meta={lp?.total ? `合计 ${usd(lp.total.volume_usd)} · ${num(lp.total.launches)} 新发射` : undefined}
                    rows={lpRows}
                  />
                ) : null}
                {lpRows.length && botRows.length ? <hr className="fig-rule" /> : null}
                {botRows.length ? (
                  <HorizontalBarChart
                    title={`交易机器人成交额（Trading Bots Top ${botRows.length}）`}
                    meta={bots?.total ? `合计 ${usd(bots.total.volume_usd)} · ${usd(bots.total.fees_usd)} 手续费` : undefined}
                    rows={botRows}
                  />
                ) : null}
              </Figure>
            ) : null}

            {chainRows.length ? (
              <Figure
                caption={`主要公链 24h DEX 成交额与活跃钱包数（TehcScreener${
                  majorChainDate ? ` · 截至 ${mmdd(majorChainDate)}` : ""
                }）`}
              >
                <HorizontalBarChart title={`公链 DEX 成交额（Chains Top ${chainRows.length}）`} meta="按 24h 成交额排序" rows={chainRows} />
              </Figure>
            ) : null}
          </>
        ),
      },
    ],
  };
}

/** 主流币 / 稳定币 / 封装原生资产符号（过滤后不纳入新代币热门榜） */
const MAINSTREAM_SYMBOLS = new Set([
  "BTC", "WBTC", "CBBTC", "TBTC", "BTCB", "FBTC", "LBTC", "BITCOIN",
  "ETH", "WETH", "STETH", "WSTETH", "CBETH", "RETH", "WEETH", "EZETH", "METH", "ETHEREUM",
  "SOL", "WSOL", "MSOL", "JITOSOL", "BSOL", "JUPSOL", "INF", "SOLANA",
  "BNB", "WBNB", "SLISBNB",
  "USDC", "USDT", "DAI", "USDE", "SUSDE", "USDS", "FDUSD", "TUSD", "BUSD", "PYUSD", "FRAX", "CRVUSD", "GHO", "EURC", "EURT", "USD1",
  "XRP", "ADA", "DOGE", "TRX", "TON", "AVAX", "WAVAX", "LINK", "DOT", "MATIC", "WMATIC", "POL", "WPOL",
  "LTC", "BCH", "UNI", "SUI", "APT", "ARB", "OP", "HYPE", "WHYPE", "MON", "WMON",
  "NEAR", "ATOM", "XLM", "ETC", "ICP", "FIL", "AAVE", "MKR", "SHIB", "PEPE",
]);

function isMainstreamSymbol(symbol: string): boolean {
  const norm = symbol.trim().replace(/^\$+/, "").toUpperCase();
  return MAINSTREAM_SYMBOLS.has(norm);
}

const CHAIN_SHORT: Record<string, string> = {
  solana: "SOL",
  ethereum: "ETH",
  base: "BASE",
  bsc: "BSC",
  arbitrum: "ARB",
  optimism: "OP",
  polygon: "POL",
  avalanche: "AVAX",
  sui: "SUI",
  ton: "TON",
  hyperevm: "HYPER",
  elysium: "ELY",
  robinhood: "RH",
};

function shortChain(chain?: string): string | undefined {
  if (!chain) return undefined;
  const k = chain.trim().toLowerCase();
  return CHAIN_SHORT[k] ?? k.toUpperCase().slice(0, 6);
}

/** ── 代币榜水平条形图（DexScreener 与旧期 Defined 共用） ── */
function tokenBoardChapter(
  id: "dexscreener" | "defined",
  title: string,
  board: {
    title: string;
    fetched_at: string;
    caption?: string;
    changes?: string;
    tokens: (ListedToken & { address?: string; dex?: string; pair_created_at?: string })[];
    method?: string;
  },
): Chapter | null {
  const tokens = board.tokens.filter((t) => !isMainstreamSymbol(t.symbol)).slice(0, 5);
  if (!tokens.length) return null;
  const filteredOut = board.tokens.length - tokens.length;

  const maxVol = Math.max(...tokens.map((t) => t.volume_24h_usd), 1);
  const orangeRamp = ["#ff5800", "#fb923c", "#fb923c", "#fdba74", "#fdba74"];
  const allNew = tokens.length > 0 && tokens.every((t) => t.status === "新上");
  const chains = [...new Set(tokens.map((t) => t.chain).filter(Boolean))];
  const dexes = [...new Set(tokens.map((t) => t.dex).filter(Boolean))];
  const top1 = tokens[0];

  const rows: BarRow[] = tokens.map((t, i) => ({
    key: t.url,
    label: `${i + 1}  ${t.symbol}`,
    href: t.url,
    title: [t.chain?.toUpperCase(), t.dex, t.pair_created_at ? `创建于 ${t.pair_created_at}` : null]
      .filter(Boolean)
      .join(" · "),
    iconSymbol: t.symbol,
    iconSrc: tokenIconUrl(t),
    badge: shortChain(t.chain) ?? (!allNew && t.status ? t.status : undefined),
    ratio: t.volume_24h_usd / maxVol,
    color: orangeRamp[Math.min(i, orangeRamp.length - 1)],
    valueText: usd(t.volume_24h_usd),
    subText: `Liq ${usd(t.liquidity_usd)}`,
  }));

  const narratives = tokens.filter((t) => t.narrative);

  const fetchedShort = board.fetched_at.match(/\d{4}-(\d{2}-\d{2}\s+\d{2}:\d{2})/)?.[1];

  return {
    id,
    title,
    desc: `前 ${tokens.length}：${tokens.map((t) => t.symbol).join("、")}`,
    dateLabel: fetchedShort ? `实时 ${fetchedShort}` : undefined,
    sections: [
      {
        id: "tokens",
        title: "榜单",
        hideTitle: true,
        body: (
          <>
            <p>
              已过滤主流币，按 24h 成交额列出 {tokens.length} 个热门新代币
              {chains.length === 1 ? `（本期入榜均在 ${chains[0]}）` : chains.length > 1 ? `，覆盖 ${chains.join("、")} 等多链` : ""}
              {dexes.length === 1 && chains.length === 1 ? ` · ${dexes[0]}` : ""}
              {allNew ? "，均为本期新上榜" : ""}
              {top1 ? `。榜首 ${top1.symbol} 成交额 ${usd(top1.volume_24h_usd)}，池子流动性 ${usd(top1.liquidity_usd)}` : ""}。
            </p>
            <Figure
              caption={`${board.title}（${board.fetched_at}）· 已过滤主流币${filteredOut ? `（隐藏 ${filteredOut} 个）` : ""}，右列为池子流动性`}
            >
              <HorizontalBarChart
                title={`24h 成交额排行（多链，已去主流币）`}
                meta={chains.length > 1 ? `覆盖 ${chains.length} 条链` : allNew ? "均为本期新上榜" : undefined}
                rows={rows}
              />
              {narratives.length ? (
                <>
                  <hr className="fig-rule" />
                  <ul className="narratives">
                    {narratives.map((t) => (
                      <Term key={t.url} name={<Ext href={t.url}>{t.symbol}</Ext>}>
                        <Rich text={t.narrative!} />
                      </Term>
                    ))}
                  </ul>
                </>
              ) : null}
              {board.changes || board.method ? (
                <details className="chart-table">
                  <summary>取榜口径与变动说明</summary>
                  <div className="method-body">
                    {board.changes ? <p><Rich text={board.changes} /></p> : null}
                    {board.caption ? <p>{board.caption}</p> : null}
                    {board.method ? <p>{board.method}</p> : null}
                  </div>
                </details>
              ) : null}
            </Figure>
          </>
        ),
      },
    ],
  };
}

/** ── 社区与开发（GitHub / Reddit） ── */
function communityChapter(r: Report): Chapter | null {
  const { reddit, github } = r;
  if (!reddit && !github) return null;
  return {
    id: "community",
    title: "社区与开发",
    desc: [
      reddit ? `${reddit.subreddit} ${reddit.posts.length} 篇新帖` : null,
      github ? `${github.org} ${github.updated ? "有更新" : "暂无更新"}` : null,
    ]
      .filter(Boolean)
      .join(" · "),
    dateLabel: r.issued_at.length >= 16 ? `至 ${r.issued_at.slice(5, 16)}` : undefined,
    sections: [
      {
        id: "community-body",
        title: "社区与开发",
        hideTitle: true,
        body: (
          <>
            {github ? (
              <p>
                开发动态：GitHub <Ext href={github.url}>{github.org}</Ext> <Rich text={github.text} />
              </p>
            ) : null}
            {reddit ? (
              <>
                <p>
                  社区动态：<Ext href={reddit.url}>{reddit.subreddit}</Ext>{" "}
                  {reddit.summary ?? (reddit.posts.length ? `本窗口有 ${reddit.posts.length} 篇新帖。` : "新帖 RSS 暂无新帖。")}
                </p>
                {reddit.posts.length ? (
                  <ul className="bullets">
                    {reddit.posts.map((p) => (
                      <li key={p.url}>
                        <Ext href={p.url}>{p.title}</Ext>
                        <span className="inline-meta">
                          {" "}
                          · {p.author} · 评论 {p.comments ?? "--"}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </>
            ) : null}
          </>
        ),
      },
    ],
  };
}

/** ── X 关注摘要（兼容含 x_digest 的历史期次） ── */
function xDigestChapter(r: Report): Chapter | null {
  const x = r.x_digest;
  if (!x) return null;
  const accounts = x.accounts ?? [];
  const tools = x.tools ?? [];
  const sections: Section[] = [];
  if (x.mainline) {
    sections.push({
      id: "mainline",
      title: "主线",
      hideTitle: true,
      body: (
        <p>
          <Rich text={x.mainline} />
        </p>
      ),
    });
  }
  for (const [i, a] of accounts.entries()) {
    sections.push({
      id: `acc-${i + 1}`,
      title: a.name,
      body: (
        <>
          <p className="meta">
            <Ext href={`https://x.com/${a.handle}`}>@{a.handle}</Ext>
          </p>
          <ul className="bullets">
            {a.items.map((it, j) => (
              <Term key={j} name={it.url ? <Ext href={it.url}>{it.title}</Ext> : it.title}>
                <Rich text={it.detail} />
                {it.links?.length ? (
                  <span className="inline-meta">
                    {" "}
                    ·{" "}
                    {it.links.map((l, k) => (
                      <span key={l.url}>
                        {k ? "、" : ""}
                        <Ext href={l.url}>{l.label}</Ext>
                      </span>
                    ))}
                  </span>
                ) : null}
                {it.truncated ? (
                  <>
                    {" "}
                    <Pill tone="muted">原文截断</Pill>
                  </>
                ) : null}
                {it.unverified ? (
                  <>
                    {" "}
                    <Pill>未核实</Pill>
                  </>
                ) : null}
              </Term>
            ))}
          </ul>
          {a.note ? <p className="meta">{a.note}</p> : null}
        </>
      ),
    });
  }
  if (tools.length) {
    sections.push({
      id: "tools",
      title: "工具与项目",
      body: (
        <ul className="bullets">
          {tools.map((t, i) => (
            <Term key={i} name={t.title}>
              <Rich text={t.detail} />
              {t.links?.length ? (
                <span className="inline-meta">
                  {" "}
                  ·{" "}
                  {t.links.map((l, k) => (
                    <span key={l.url}>
                      {k ? "、" : ""}
                      <Ext href={l.url}>{l.label}</Ext>
                    </span>
                  ))}
                </span>
              ) : null}
            </Term>
          ))}
        </ul>
      ),
    });
  }
  return {
    id: "x",
    title: "X 关注摘要",
    desc: `${accounts.length} 个账号`,
    sections,
  };
}

/** 某一期的文章章节（按阅读顺序；缺省模块自动跳过） */
export function chaptersOf(r: Report): Chapter[] {
  return [
    sentiment(r),
    revenueChapter(r),
    trenchSection(r),
    ecosystemChapter(r),
    r.defined ? tokenBoardChapter("defined", "Defined 新池", r.defined) : null,
    r.dexscreener ? tokenBoardChapter("dexscreener", "DexScreener 热门代币", r.dexscreener) : null,
    communityChapter(r),
    xDigestChapter(r),
  ].filter((c): c is Chapter => c !== null);
}

/** 文末 96px 短线脚注与可折叠完整取数清单 */
export function IssueFootnote({ report }: { report: Report }) {
  const m = report.methods;
  const failed = m.checklist.filter((c) => c.status === "failed").map((c) => c.text);
  const skippedX = m.checklist.some((c) => c.status === "skipped" && /X/.test(c.text));
  const sources = (m.sources ?? []).map((s) => s.title).filter((s) => s !== "X");
  const notices = (report.notices ?? []).filter(isMeaningfulNotice).filter((n) => n.title !== "部分数据源失败");

  const summaryBits: string[] = [];
  if (failed.length) summaryBits.push(`${failed.join("、")}本次拉取失败已省略`);
  if (skippedX) summaryBits.push("本期不含 X 关注时间线摘要");
  if (sources.length) summaryBits.push(`数据取自 ${sources.join("、")}`);

  return (
    <footer className="footnote" id="methods">
      {notices.length ? (
        <div className="footnote-notices">
          {notices.map((n, i) => (
            <Note key={i} title={n.title} tone={n.tone}>
              <p>
                <Rich text={n.text} />
              </p>
            </Note>
          ))}
        </div>
      ) : null}
      <hr className="footnote-rule" />
      <p className="footnote-text">
        注：{summaryBits.join("；")}，出报时间 {report.issued_at}（北京时间）。
      </p>
      <details className="footnote-details">
        <summary>取数清单与原始来源</summary>
        <div className="footnote-panel">
          <ul className="checklist">
            {m.checklist.map((c, i) => (
              <li key={i} className={`check check-${c.status}`}>
                <span className="check-status">{STATUS[c.status]}</span>
                <div>
                  <p className="check-text">{c.text}</p>
                  {c.meta ? <p className="check-meta">{c.meta}</p> : null}
                </div>
              </li>
            ))}
          </ul>
          {m.links?.length ? (
            <p className="footnote-links">
              {m.links.map((l, i) => (
                <span key={l.url}>
                  {i > 0 ? " · " : ""}
                  <Ext href={l.url}>{l.title}</Ext>
                </span>
              ))}
            </p>
          ) : null}
        </div>
      </details>
    </footer>
  );
}

/** 文章顶部导语：把情绪、协议收入、Trench 核心数自然串成一句，不堆砌各源错位日期（各节右标展示精确结算日） */
export function ArticleLead({ report }: { report: Report }) {
  const parts: ReactNode[] = [];
  const fng = report.fng;
  if (fng) {
    const d = fng.previous ? fng.latest.value - fng.previous.value : null;
    parts.push(
      <span key="fng">
        恐惧贪婪指数报{" "}
        <span className={toneClass(fngTone(fng.latest.value))}>
          {fng.latest.value}（{fng.latest.class_zh}）
        </span>
        {d !== null && d !== 0 ? (
          <>
            ，较前日 <span className={toneClass(dirTone(d))}>{moved(d, "点")}</span>
          </>
        ) : null}
      </span>,
    );
  }
  const rev = report.revenue;
  if (rev?.protocols.length) {
    parts.push(
      <span key="rev">
        最新已结算日协议收入{" "}
        {rev.protocols.map((p, i) => {
          const latest = p.values[p.values.length - 1];
          return (
            <span key={p.name}>
              {i > 0 ? "、" : ""}
              {p.name} <strong className="term">{usd(latest)}</strong>
            </span>
          );
        })}
      </span>,
    );
  }
  const tr = report.tehc?.trench;
  if (tr) {
    const tone = trenchTone(tr.score, tr.label);
    const hist = tr.history ?? [];
    const prev = hist.length >= 2 ? hist[hist.length - 2] : undefined;
    const diff = prev ? tr.score - prev.score : null;
    parts.push(
      <span key="trench">
        Trench 链上热度{" "}
        <span className={toneClass(tone)}>
          {tr.score}（{tr.label_zh ?? tr.label}）
        </span>
        {diff !== null && diff !== 0 ? (
          <>
            ，较前日 <span className={toneClass(dirTone(diff))}>{moved(diff, "分")}</span>
          </>
        ) : null}
      </span>,
    );
  }
  if (!parts.length) {
    return <Rich text={report.summary.replace(/；[^；。]*此前报道的读数已被数据源修订/g, "")} />;
  }
  return (
    <>
      {parts.map((node, i) => (
        <span key={i}>
          {i > 0 ? "；" : ""}
          {node}
        </span>
      ))}
      。
    </>
  );
}

export const issueTitle = (r: Report) => `${zhDay(r.date)} ${r.edition}`;
