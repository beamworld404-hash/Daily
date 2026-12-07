import { useState, type ReactNode } from "react";
import type { CheckStatus, ListedToken, Report } from "@/lib/types";
import { arrow, changePct, mmdd, moved, num, pct, usd, zhDay, zhWeekday } from "@/lib/format";
import { Ext, Rich } from "@/lib/rich";
import { Columns, Note, Pill, Table, Term } from "@/components/ui";
import { dirTone, fngTone, heatTone, toneClass, trenchTone } from "@/lib/tone";

/** 一章 = 全文页里的一个二级标题；一节 = 章下的三级标题。章、节都是左侧整期目录的一项 */
/** hideTitle：小节标题只给读屏与深链接用，不显示（如「今日要点」下唯一的「要点」） */
export type Section = { id: string; title: string; body: ReactNode; hideTitle?: boolean };
export type Chapter = {
  id: string;
  title: string;
  /** 一句话概括，全部由当期数据算出；全文页显示在章标题下（「今日要点」一章除外） */
  desc: string;
  pill?: string;
  lead?: ReactNode;
  sections: Section[];
};

const STATUS: Record<CheckStatus, string> = { ok: "成功", partial: "部分", skipped: "跳过", failed: "失败" };

function overview(r: Report): Chapter {
  const sections: Section[] = [
    {
      id: "highlights",
      title: "要点",
      hideTitle: true,
      body: (
        <ul className="bullets">
          {r.highlights.map((h, i) => (
            <li key={i}>
              <Rich text={h} />
            </li>
          ))}
        </ul>
      ),
    },
  ];
  if (r.notices?.length)
    sections.push({
      id: "notices",
      title: "修订与提示",
      body: r.notices.map((n, i) => (
        <Note key={i} title={n.title} tone={n.tone}>
          <p>
            <Rich text={n.text} />
          </p>
        </Note>
      )),
    });
  sections.push({
    id: "coverage",
    title: "覆盖范围",
    body: (
      <>
        <p>
          <Rich text={r.coverage} />
        </p>
        <p className="meta">
          出报时间 {r.issued_at}（北京时间）· {zhWeekday(r.date)}
        </p>
      </>
    ),
  });
  return {
    id: "overview",
    title: "今日要点",
    desc: `导语与 ${r.highlights.length} 条要点${r.notices?.length ? `，含 ${r.notices.length} 条提示` : ""}`,
    pill: r.notices?.[0]?.title,
    // 导语（r.summary）由全文页期首显示，这里不再重复
    sections,
  };
}

function onchain(r: Report): Chapter | null {
  const { fng, revenue } = r;
  if (!fng && !revenue) return null;
  const sections: Section[] = [];
  const bits: string[] = [];
  if (fng) {
    const d = fng.previous ? fng.latest.value - fng.previous.value : null;
    bits.push(`Fear & Greed ${fng.latest.value}（${fng.latest.class_zh}）`);
    sections.push({
      id: "fng",
      title: "Fear & Greed Index",
      body: (
        <>
          <div className="figures">
            <div className="figure">
              <p className="figure-label">{mmdd(fng.latest.date)} 读数</p>
              <p className="figure-value">
                <span className={toneClass(fngTone(fng.latest.value))}>{fng.latest.value}</span>
                <span className="figure-unit">/ 100</span>
              </p>
              <p className={`figure-sub ${toneClass(fngTone(fng.latest.value))}`}>{fng.latest.class_zh}</p>
            </div>
            {fng.previous && d !== null ? (
              <div className="figure">
                <p className="figure-label">较 {mmdd(fng.previous.date)}</p>
                <p className={`figure-value ${toneClass(dirTone(d))}`}>{moved(d, "点")}</p>
                <p className="figure-sub">
                  前值{" "}
                  <span className={toneClass(fngTone(fng.previous.value))}>
                    {fng.previous.value}（{fng.previous.class_zh}）
                  </span>
                </p>
              </div>
            ) : null}
          </div>
          <p className="meta">来源：{fng.source}</p>
        </>
      ),
    });
  }
  if (revenue) {
    const ticks = revenue.dates.map(mmdd);
    for (const p of revenue.protocols) {
      const latest = p.values[p.values.length - 1];
      const prev = p.values[p.values.length - 2];
      bits.push(`${p.name} ${usd(latest)}`);
      const delta = prev ? changePct(latest, prev) : null;
      sections.push({
        id: `rev-${p.name.toLowerCase()}`,
        title: `${p.name} Daily Revenue`,
        body: (
          <>
            <p>
              UTC {revenue.dates[revenue.dates.length - 1]} Revenue{" "}
              <strong className={`term${delta !== null ? ` ${toneClass(dirTone(delta))}` : ""}`}>{usd(latest)}</strong>
              {delta !== null ? (
                <>
                  ，较前一日{" "}
                  <span className={toneClass(dirTone(delta))}>
                    {arrow(delta)} {pct(Math.abs(delta))}
                  </span>
                </>
              ) : null}
              {p.ath ? (
                <>
                  ，占历史最高 {usd(p.ath.usd)}（{p.ath.date}）的{" "}
                  <span className={toneClass(heatTone((latest / p.ath.usd) * 100))}>{pct((latest / p.ath.usd) * 100)}</span>
                </>
              ) : null}
              。
            </p>
            <Columns
              label={`${p.name} Daily Revenue`}
              format={usd}
              tone={delta !== null ? dirTone(delta) : undefined}
              points={revenue.dates.map((d, i) => ({ key: d, tick: ticks[i], value: p.values[i] }))}
            />
            {p.url ? (
              <p className="meta">
                <Ext href={p.url}>在 DefiLlama 查看 {p.name}</Ext>
              </p>
            ) : null}
          </>
        ),
      });
    }
    sections.push({
      id: "rev-notes",
      title: "Revenue 口径",
      body: (
        <>
          {revenue.caption ? <p>{revenue.caption}</p> : null}
          {revenue.notes?.length ? (
            <ul className="bullets">
              {revenue.notes.map((n, i) => (
                <li key={i}>
                  <Rich text={n} />
                </li>
              ))}
            </ul>
          ) : null}
          <p className="meta">来源：{revenue.source}</p>
        </>
      ),
    });
  }
  return { id: "onchain", title: "Sentiment & Revenue", desc: bits.join(" · "), sections };
}

function trench(r: Report): Chapter | null {
  const t = r.tehc;
  if (!t) return null;
  const sections: Section[] = [];
  const bits: string[] = [];
  if (t.trench) {
    const tr = t.trench;
    bits.push(`Trench ${tr.score}（${tr.label_zh ?? tr.label}）`);
    sections.push({
      id: "trench",
      title: "Trench 热度",
      body: (
        <>
          <div className="figures">
            <div className="figure">
              <p className="figure-label">{mmdd(tr.date)} 分数</p>
              <p className="figure-value">
                <span className={toneClass(trenchTone(tr.score, tr.label))}>{tr.score}</span>
                <span className="figure-unit">/ 100</span>
              </p>
              <p className={`figure-sub ${toneClass(trenchTone(tr.score, tr.label))}`}>
                {tr.label_zh ?? tr.label}（{tr.label}）
              </p>
            </div>
          </div>
          {tr.note ? <p><Rich text={tr.note} /></p> : null}
          {tr.history?.length ? (
            <Columns
              label="Trench 分数"
              format={String}
              tone={trenchTone(tr.score, tr.label)}
              points={tr.history.map((h) => ({ key: h.date, tick: mmdd(h.date), value: h.score }))}
            />
          ) : null}
          {tr.components?.length ? (
            <>
              <Table
                caption="Trench Components"
                rows={tr.components}
                columns={[
                  { label: "Component", cell: (c) => termEn(c.name) },
                  { label: "Value", cell: (c) => (c.usd !== undefined ? usd(c.usd) : c.count !== undefined ? num(c.count) : "--"), num: true },
                  { label: "Percentile", cell: (c) => <span className={toneClass(heatTone(c.percentile))}>{c.percentile}</span>, num: true },
                ]}
              />
              {tr.components_note ? <p className="meta">{termEn(tr.components_note)}</p> : null}
            </>
          ) : null}
        </>
      ),
    });
  }
  if (t.launchpads) {
    const lp = t.launchpads;
    if (lp.total) bits.push(`Launchpads ${usd(lp.total.volume_usd)}`);
    sections.push({
      id: "launchpads",
      title: "Launchpads",
      body: (
        <>
          {lp.total ? (
            <p>
              Total Volume <strong className="term">{usd(lp.total.volume_usd)}</strong> · Launches {num(lp.total.launches)}
            </p>
          ) : null}
          <Table
            caption="Launchpads"
            rows={lp.rows}
            columns={[
              {
                label: "Launchpad",
                cell: (x) => {
                  const { chain, name } = splitPad(x.name);
                  return (
                    <span className="chain-cell" title={chain ? `${chain} / ${name}` : undefined}>
                      <TokenIcon symbol={name} src={llamaIconUrl(name, PAD_SLUGS)} />
                      {name}
                    </span>
                  );
                },
              },
              { label: "Volume", cell: (x) => usd(x.volume_usd), num: true },
              { label: "Launches", cell: (x) => num(x.launches), num: true },
            ]}
          />
          {lp.caption ? <p className="meta">{lp.caption}</p> : null}
        </>
      ),
    });
  }
  if (t.bots) {
    const b = t.bots;
    if (b.total) bits.push(`Bots ${usd(b.total.volume_usd)}`);
    sections.push({
      id: "bots",
      title: "Trading Bots",
      body: (
        <>
          {b.total ? (
            <p>
              Total Volume <strong className="term">{usd(b.total.volume_usd)}</strong> · Fees {usd(b.total.fees_usd)}
            </p>
          ) : null}
          <Table
            caption="Trading Bots"
            rows={b.rows}
            columns={[
              {
                label: "Bot",
                cell: (x) => (
                  <span className="chain-cell">
                    <TokenIcon symbol={x.name} src={botIconUrl(x.name)} />
                    {x.name}
                  </span>
                ),
              },
              { label: "Volume", cell: (x) => usd(x.volume_usd), num: true },
              { label: "Fees", cell: (x) => usd(x.fees_usd), num: true },
            ]}
          />
          {b.warning ? (
            <Note title="口径不同" tone="warning">
              <p>
                <Rich text={b.warning} />
              </p>
            </Note>
          ) : null}
          {b.caption ? <p className="meta">{b.caption}</p> : null}
        </>
      ),
    });
  }
  if (t.chains) {
    const rows = t.chains.rows;
    // 日期与多数不一致的链单独标注
    const counts = new Map<string, number>();
    for (const c of rows) if (c.date) counts.set(c.date, (counts.get(c.date) ?? 0) + 1);
    const major = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    sections.push({
      id: "chains",
      title: "Chains",
      body: (
        <>
          <Table
            caption="Chains"
            rows={rows}
            columns={[
              {
                label: "Chain",
                cell: (c) => (
                  <>
                    <span className="chain-cell">
                      <TokenIcon symbol={c.name} src={chainIconUrl(c.name)} />
                      {c.name}
                    </span>
                    {c.date && major && c.date !== major ? (
                      <>
                        {" "}
                        <Pill tone="muted">截至 {mmdd(c.date)}</Pill>
                      </>
                    ) : null}
                  </>
                ),
              },
              { label: "DEX Volume", cell: (c) => usd(c.dex_volume_usd), num: true },
              { label: "Active Wallets", cell: (c) => num(c.wallets), num: true },
            ]}
          />
          {t.chains.caption ? <p className="meta">{t.chains.caption}</p> : null}
        </>
      ),
    });
  }
  if (t.caption || t.source)
    sections.push({
      id: "tehc-source",
      title: "数据状态",
      body: (
        <>
          {t.caption ? <p>{t.caption}</p> : null}
          {t.source ? <p className="meta">来源：{t.source}</p> : null}
        </>
      ),
    });
  return { id: "trench", title: "Trench & On-chain", desc: bits.join(" · "), sections };
}

/** 代币榜列表：Defined（旧期）与 DexScreener（新期）共用 */
function tokenList(tokens: (ListedToken & { dex?: string; pair_created_at?: string })[]) {
  return (
    <ol className="entries">
      {tokens.map((t, i) => (
        <li key={t.url} className="entry">
          <div className="entry-head">
            <span className="entry-rank">{i + 1}</span>
            <TokenIcon symbol={t.symbol} src={t.icon} />
            <Ext href={t.url} className="entry-title">
              {t.symbol}
            </Ext>
            {t.chain ? <span className="entry-chain">{t.chain}</span> : null}
            {t.status ? <Pill tone={t.status === "新上" ? "accent" : "muted"}>{t.status}</Pill> : null}
          </div>
          <p className="entry-meta">
            Liquidity {usd(t.liquidity_usd)} · 24h Volume {usd(t.volume_24h_usd)}
            {t.dex ? ` · ${t.dex}` : ""}
            {t.pair_created_at ? ` · Pair created ${t.pair_created_at}` : ""}
          </p>
          <p className="entry-body">{t.narrative ? <Rich text={t.narrative} /> : "暂无可核实的项目资料。"}</p>
        </li>
      ))}
    </ol>
  );
}

/**
 * Trench 分项名的英文显示。分项名来自出报脚本（中文），数据里保持中文，
 * 因为脚本按名字与上一期比较「新增分项」；这里只在显示时换成 crypto 术语，旧期同样生效。
 */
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

/**
 * 链图标：引用 DexScreener 的链图标（https://dd.dexscreener.com/ds-data/chains/{链}.png）。
 * TehcScreener 给的是显示名，这里换成 DexScreener 的链 id；没对上或加载失败时由 TokenIcon 显示首字母占位。
 */
const CHAIN_IDS: Record<string, string> = { hyperevm: "hyperevm" };
function chainIconUrl(name: string): string | undefined {
  const key = name.trim().toLowerCase();
  const id = CHAIN_IDS[key] ?? key;
  return /^[a-z0-9-]+$/.test(id) ? `https://dd.dexscreener.com/ds-data/chains/${id}.png` : undefined;
}

/**
 * Trading Bots 表的图标：引用 DefiLlama 的协议图标（https://icons.llamao.fi/icons/protocols/{slug}?w=48&h=48）。
 * TehcScreener 给的是显示名；名字与 DefiLlama slug 不同的在 BOT_SLUGS 里对照（未逐个核实，对不上时显示首字母占位）。
 * fomo、gmgn 与收入章取数用的 DefiLlama slug 一致。
 */
const BOT_SLUGS: Record<string, string> = { "pumpfun app": "pump.fun", terminal: "padre" };
/** 发射台同理（未逐个核实）；名字里的链前缀先由 splitPad 去掉 */
const PAD_SLUGS: Record<string, string> = { pumpfun: "pump.fun", letsbonk: "letsbonk.fun" };
function llamaIconUrl(name: string, slugs: Record<string, string>): string | undefined {
  const key = name.trim().toLowerCase();
  const slug = slugs[key] ?? key.replace(/\s+/g, "-");
  return /^[a-z0-9.-]+$/.test(slug) ? `https://icons.llamao.fi/icons/protocols/${slug}?w=48&h=48` : undefined;
}
const botIconUrl = (name: string) => llamaIconUrl(name, BOT_SLUGS);

/** TehcScreener 发射台名形如「solana / pumpfun」：拆出链与发射台名，页面只显示发射台名（链放在悬停提示里） */
function splitPad(full: string): { chain: string | null; name: string } {
  const i = full.indexOf(" / ");
  return i > 0 ? { chain: full.slice(0, i), name: full.slice(i + 3) } : { chain: null, name: full };
}

/**
 * 代币图标：直接引用 DexScreener 图床地址（不带 referrer、懒加载）。
 * 没有图标或加载失败时，显示按代币名首字母生成的占位圆标，不留空白。
 */
function TokenIcon({ symbol, src }: { symbol: string; src?: string }) {
  const [failed, setFailed] = useState(false);
  if (src && !failed)
    return (
      <img
        className="token-icon"
        src={src}
        alt=""
        width={20}
        height={20}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
      />
    );
  const ch = Array.from(symbol.trim())[0]?.toUpperCase() ?? "?";
  // 同一个代币名每次得到同一种颜色
  let h = 0;
  for (const c of symbol) h = (h * 31 + c.codePointAt(0)!) % 360;
  return (
    <span className="token-icon token-icon-fallback" style={{ ["--h" as string]: h }} aria-hidden="true">
      {ch}
    </span>
  );
}

function defined(r: Report): Chapter | null {
  const d = r.defined;
  if (!d) return null;
  const sections: Section[] = [{ id: "tokens", title: "榜单", body: tokenList(d.tokens) }];
  if (d.changes) sections.push({ id: "changes", title: "与上一榜对比", body: <p><Rich text={d.changes} /></p> });
  sections.push({
    id: "defined-method",
    title: "取榜方法",
    body: (
      <>
        {d.caption ? <p>{d.caption}</p> : null}
        {d.method ? <p>{d.method}</p> : null}
        <p className="meta">抓取时间 {d.fetched_at}</p>
      </>
    ),
  });
  return {
    id: "defined",
    title: "Defined New Pairs",
    desc: `前 ${d.tokens.length}：${d.tokens.map((t) => t.symbol).join("、")}`,
    lead: <p>{d.title}</p>,
    sections,
  };
}

/** DexScreener 官方 API 榜（替代 Defined）。章标题按实际榜义，不叫「新池」 */
function dexscreener(r: Report): Chapter | null {
  const d = r.dexscreener;
  if (!d) return null;
  const sections: Section[] = [{ id: "tokens", title: "榜单", body: tokenList(d.tokens) }];
  if (d.changes) sections.push({ id: "changes", title: "与上一榜对比", body: <p><Rich text={d.changes} /></p> });
  sections.push({
    id: "dexscreener-method",
    title: "取榜方法",
    body: (
      <>
        <p>{d.caption}</p>
        <p>{d.method}</p>
        <p className="meta">抓取时间 {d.fetched_at}</p>
      </>
    ),
  });
  return {
    id: "dexscreener",
    title: "DexScreener Token Profiles",
    desc: `前 ${d.tokens.length}：${d.tokens.map((t) => t.symbol).join("、")}`,
    lead: <p>{d.title}</p>,
    sections,
  };
}

function community(r: Report): Chapter | null {
  const { reddit, github } = r;
  if (!reddit && !github) return null;
  const sections: Section[] = [];
  const bits: string[] = [];
  if (reddit) {
    bits.push(`${reddit.subreddit} ${reddit.posts.length} 篇新帖`);
    sections.push({
      id: "reddit",
      title: reddit.subreddit,
      body: (
        <>
          {reddit.summary ? <p>{reddit.summary}</p> : null}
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
          ) : (
            <p>新帖 RSS 里没有新帖。</p>
          )}
          {reddit.note ? <p className="meta">{reddit.note}</p> : null}
          <p className="meta">
            {reddit.since ? `自 ${reddit.since} 起 · ` : ""}
            <Ext href={reddit.url}>打开 {reddit.subreddit}</Ext>
          </p>
        </>
      ),
    });
  }
  if (github) {
    bits.push(`${github.org} ${github.updated ? "有更新" : "暂无更新"}`);
    sections.push({
      id: "github",
      title: `GitHub · ${github.org}`,
      body: (
        <>
          <p>
            <Rich text={github.text} />
          </p>
          <p className="meta">
            <Ext href={github.url}>打开 {github.org}</Ext>
          </p>
        </>
      ),
    });
  }
  return { id: "community", title: "社区与开发", desc: bits.join(" · "), sections };
}

function xDigest(r: Report): Chapter | null {
  const x = r.x_digest;
  if (!x) return null;
  const accounts = x.accounts ?? [];
  const tools = x.tools ?? [];
  const sections: Section[] = [];
  if (x.mainline) sections.push({ id: "mainline", title: "主线", body: <p><Rich text={x.mainline} /></p> });
  for (const [i, a] of accounts.entries())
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
              <Term
                key={j}
                name={it.url ? <Ext href={it.url}>{it.title}</Ext> : it.title}
              >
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
                {it.truncated ? <> <Pill tone="muted">原文截断</Pill></> : null}
                {it.unverified ? <> <Pill>未核实</Pill></> : null}
              </Term>
            ))}
          </ul>
          {a.note ? <p className="meta">{a.note}</p> : null}
        </>
      ),
    });
  if (tools.length)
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
  return {
    id: "x",
    title: "X 关注摘要",
    desc: `${accounts.length} 个账号${tools.length ? `、${tools.length} 条工具线索` : ""}，时间线抽样`,
    lead: x.caption ? <p>{x.caption}</p> : undefined,
    sections,
  };
}

function methods(r: Report): Chapter {
  const m = r.methods;
  const counts = m.checklist.reduce<Record<string, number>>((acc, c) => ({ ...acc, [c.status]: (acc[c.status] ?? 0) + 1 }), {});
  const sections: Section[] = [
    {
      id: "checklist",
      title: "取数清单",
      body: (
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
      ),
    },
  ];
  if (m.properties?.length)
    sections.push({
      id: "run",
      title: "本次运行",
      body: (
        <ul className="bullets">
          {m.properties.map((p, i) => (
            <Term key={i} name={p.label}>
              {p.value}
            </Term>
          ))}
        </ul>
      ),
    });
  if (m.sources?.length)
    sections.push({
      id: "sources",
      title: "来源说明",
      body: (
        <ul className="bullets">
          {m.sources.map((s, i) => (
            <Term key={i} name={s.title}>
              <Rich text={s.detail} />
            </Term>
          ))}
        </ul>
      ),
    });
  if (m.links?.length)
    sections.push({
      id: "links",
      title: "链接",
      body: (
        <ul className="bullets">
          {m.links.map((l) => (
            <li key={l.url}>
              <Ext href={l.url}>{l.title}</Ext>
              {l.site ? <span className="inline-meta"> · {l.site}</span> : null}
            </li>
          ))}
        </ul>
      ),
    });
  const order: CheckStatus[] = ["ok", "partial", "skipped", "failed"];
  return {
    id: "methods",
    title: "取数与来源",
    desc: `${m.checklist.length} 项取数：${order.filter((s) => counts[s]).map((s) => `${STATUS[s]} ${counts[s]}`).join("，")}`,
    sections,
  };
}

/** 某一期的章节，按阅读顺序；缺省模块自动跳过 */
export function chaptersOf(r: Report): Chapter[] {
  return [overview(r), onchain(r), trench(r), defined(r), dexscreener(r), community(r), xDigest(r), methods(r)].filter(
    (c): c is Chapter => c !== null,
  );
}

export const issueTitle = (r: Report) => `${zhDay(r.date)} ${r.edition}`;
