"""出报脚本 deploy/fetch_report.py 的离线测试（不联网：用假 HTTP 返回固定载荷）。

运行：python3 -m unittest discover -s web/tests -v（在仓库根目录）
"""

from __future__ import annotations

import json
import shutil
import sys
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

WEB = Path(__file__).resolve().parents[1]
REPO = WEB.parent
sys.path.insert(0, str(WEB))
sys.path.insert(0, str(REPO / "deploy"))

import fetch_report as fr  # noqa: E402
from dailysite.validate import validate_report  # noqa: E402

SAMPLE = WEB / "content" / "reports" / "2026-11-12.json"
DAY = 86400
# 2026-11-12 00:00 UTC
T1112 = 1794441600


def chart(start_ts: int, values: list[float]) -> list[list]:
    return [[start_ts + i * DAY, v] for i, v in enumerate(values)]


def pair(chain: str, token: str, pair_addr: str, sym: str, liq: float | None, vol: float | None, created: int = 1794496000000) -> dict:
    p = {
        "chainId": chain,
        "dexId": "pumpswap",
        "url": f"https://dexscreener.com/{chain}/{pair_addr.lower()}",
        "pairAddress": pair_addr,
        "baseToken": {"address": token, "symbol": sym, "name": sym},
        "quoteToken": {"address": "So11111111111111111111111111111111111111112", "symbol": "SOL"},
        "volume": {} if vol is None else {"h24": vol},
        "pairCreatedAt": created,
    }
    if liq is not None:
        p["liquidity"] = {"usd": liq, "base": 1, "quote": 1}
    return p


def payloads(fomo_1110: float = 299969) -> dict[str, object]:
    # DefiLlama：以 11-12 期已发布的 10-28…11-10 为底，追加 11-11、11-12；11-13 是“今天 UTC”（未完整），必须被排除
    rev = {p["name"]: p["values"] for p in json.loads(SAMPLE.read_text(encoding="utf-8"))["revenue"]["protocols"]}
    fomo = rev["FOMO"][:-1] + [fomo_1110, 341767, 350000, 5]
    gmgn = rev["GMGN"] + [229169, 210000, 7]
    start = T1112 - 15 * DAY  # 2026-10-28
    toks = [
        ("solana", "AAAApump", "PAIRA", "AAA", 50000, 900000),
        ("solana", "BBBBpump", "PAIRB", "BBB", 2000, 500000),
        ("solana", "CCCCpump", "PAIRC", "CCC", None, 800000),  # 无流动性 → 不入选
        ("solana", "DDDDpump", "PAIRD", "DDD", 500, 100000),  # 低于门槛
        ("robinhood", "0xEeee", "0xPAIRE", "EEE", 30000, 700000),
        ("robinhood", "0xFfff", "0xPAIRF", "FFF", 10000, 300000),
        ("robinhood", "0xGggg", "0xPAIRG", "GGG", 10000, 200000),
    ]
    profiles = [{"chainId": c, "tokenAddress": a, "url": f"https://dexscreener.com/{c}/{a}"} for c, a, *_ in toks]
    # 图标：AAA 正常，EEE 指向外站（应被丢弃），其余没有上传
    profiles[0]["icon"] = "https://dd.dexscreener.com/ds-data/tokens/solana/AAAApump.png"
    profiles[4]["icon"] = "https://evil.example.com/x.png"
    sol = [pair(c, a, p, s, l, v) for c, a, p, s, l, v in toks if c == "solana"]
    rh = [pair(c, a, p, s, l, v) for c, a, p, s, l, v in toks if c == "robinhood"]
    # 同一代币第二个交易对，流动性更低，不应被选中
    sol.append(pair("solana", "AAAApump", "PAIRA2", "AAA", 100, 9_999_999))
    arctic_posts = {
        "data": [
            {
                "id": "1",
                "title": "New &amp; shiny",
                "author": "alice",
                "permalink": "/r/Monad/comments/1/new/",
                "created_utc": T1112 + 3 * 3600 + 47 * 60 + 37,  # 2026-11-12 03:47:37 UTC（窗口内）
                "num_comments": 4,
                "score": 12,
                "domain": "v.redd.it",
                "is_video": True,
                "selftext": "Monad just published a **deep dive** on [quantum safety](https://example.com). Give it time!",
            },
            {
                "id": "3",
                "title": "Spam removed",
                "author": "spammer",
                "permalink": "/r/Monad/comments/3/spam/",
                "created_utc": T1112 + 4 * 3600,
                "num_comments": 0,
                "score": 0,
                "selftext": "[removed]",
            },
            {
                "id": "2",
                "title": "Old post",
                "author": "bob",
                "permalink": "/r/Monad/comments/2/old/",
                "created_utc": T1112 - 6 * 3600,  # 2026-11-11 18:00 UTC（窗口前）
                "num_comments": 1,
                "score": 3,
                "selftext": "Earlier discussion.",
            },
        ]
    }
    arctic_comments_1 = {
        "data": [
            {"author": "AutoModerator", "score": 99, "body": "Reminder to follow rules."},
            {"author": "carol", "score": 5, "body": "Solid engineering work, much clearer than the usual hype https://i.redd.it/x.png"},
            {"author": "dave", "score": 1, "body": "First!"},
        ]
    }
    return {
        fr.FNG_URL: {"data": [
            {"value": "28", "value_classification": "Fear", "timestamp": str(T1112)},
            {"value": "29", "value_classification": "Fear", "timestamp": str(T1112 - DAY)},
        ]},
        fr.CMC_ALTSEASON.format(start=T1112 + DAY + 40 * 60 - fr.ROTATION_DAYS * DAY, end=T1112 + DAY + 40 * 60): {
            "data": {"points": [
                {"altcoinIndex": "55", "timestamp": str(T1112)},
                {"altcoinIndex": "57", "timestamp": str(T1112 + DAY)},
            ]}
        },
        fr.CMC_DOM_HIST: {
            "data": {"quotes": [
                {"timestamp": "2026-11-11T03:05:00.000Z", "btcDominance": 56.10},
                {"timestamp": "2026-11-12T03:05:00.000Z", "btcDominance": 55.40},
            ]}
        },
        fr.CMC_DOM_NOW: {
            "data": {"dominance": [{"mcProportion": 55.24, "mcChangePct30d": -4.77}]}
        },
        fr.LLAMA_URL.format(slug="fomo"): {"totalDataChart": chart(start, fomo) + [[T1112 - 400 * DAY, 1844534]]},
        fr.LLAMA_URL.format(slug="gmgn"): {"totalDataChart": chart(start, gmgn)},
        fr.TEHC + "/status": {"synced_at": "2026-11-12 14:22:41.3462+00"},
        fr.TEHC + "/trench": {
            "today": {"day": "2026-11-11", "score": 38, "band": "cold", "components": {
                "pad_volume": {"value": 1.1e9, "percentile": 34},
                "tokens_launched": {"value": 69110, "percentile": 53},
                "pad_revenue": {"value": 966029.5, "percentile": 23},
            }},
            "history": [{"day": f"2026-11-{d:02d}", "score": s} for d, s in ((6, 29), (7, 26), (8, 24), (9, 31), (10, 31), (11, 38))],
            "method": {"weights": {"pad_volume": 0.2, "tokens_launched": 0.1, "pad_revenue": 0.15}},
        },
        fr.TEHC + "/launchpads?window=1d": {"window": "1d", "through": "2026-11-11", "pads": [
            {"chain": "solana", "pad": "pumpfun", "display_name": "pumpfun", "tokens_launched": 42369, "volume_usd": 4.0e8}]},
        fr.TEHC + "/bots?window=1d": {"window": "1d", "through": "2026-11-11", "days": ["2026-11-11"], "series": [
            {"name": "fomo", "display_name": "fomo", "volume_usd": [69806340.55], "fees_usd": [287200.5]},
            {"name": "gmgn", "display_name": "GMGN", "volume_usd": [30000000.0], "fees_usd": [317500.0]}]},
        fr.TEHC + "/chains": {"chains": [
            {"chain": "solana", "display_name": "Solana", "through": "2026-11-11", "latest": {"dex_volume_usd": 3.1e9, "active_wallets": 964718}},
            {"chain": "elysium", "display_name": "Elysium", "through": "2026-11-12", "latest": {"dex_volume_usd": 6.2e7, "active_wallets": 45980}}]},
        fr.REDDIT_API: arctic_posts,
        fr.REDDIT_COMMENTS_API.format(id="1"): arctic_comments_1,
        f"{fr.GH_API}/orgs/{fr.GH_ORG}/repos?per_page=100&type=public": [
            {"name": "games", "html_url": "https://github.com/rarefriends/games", "private": False,
             "created_at": "2026-10-16T20:00:18Z", "pushed_at": "2026-10-26T06:50:36Z"}],
        f"{fr.GH_API}/repos/{fr.GH_ORG}/games/pulls?state=all&sort=updated&direction=desc&per_page=30": [],
        fr.DS_PROFILES: profiles,
        fr.DS_TOKENS.format(chain="robinhood", addrs="0xEeee,0xFfff,0xGggg"): rh,
        fr.DS_TOKENS.format(chain="solana", addrs="AAAApump,BBBBpump,CCCCpump,DDDDpump"): sol,
    }


class FakeHttp(fr.Http):
    def __init__(self, data: dict, fail: set[str] = frozenset()):
        super().__init__(raw_dir=None, sleep=lambda s: None)
        self.data, self.fail = data, fail

    def get(self, source, url, name, accept="application/json", tries=3):
        if any(url.startswith(f) for f in self.fail) or url not in self.data:
            self.log.append(fr.Req(source, url, 503, "HTTP 503"))
            raise fr.FetchError(f"{url} 失败（HTTP 503）")
        self.log.append(fr.Req(source, url, 200))
        body = self.data[url]
        return body if isinstance(body, bytes) else json.dumps(body).encode()


class FetchReportTests(unittest.TestCase):
    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.content = self.tmp / "reports"
        self.content.mkdir()
        shutil.copy(SAMPLE, self.content / SAMPLE.name)
        # 固定“现在”为 2026-11-13 00:40 UTC（08:40 北京时间）
        self._dt = fr.datetime

        class FixedDT(datetime):
            @classmethod
            def now(cls, tz=None):
                return datetime(2026, 11, 13, 0, 40, 0, tzinfo=timezone.utc).astimezone(tz)

        fr.datetime = FixedDT

    def tearDown(self):
        fr.datetime = self._dt
        shutil.rmtree(self.tmp)

    def build(self, data=None, fail=frozenset()):
        http = FakeHttp(data or payloads(), set(fail))
        return fr.run_fetch("2026-11-13", http, content=self.content), http

    def test_full_report_is_valid_and_has_no_x_or_defined(self):
        rep, _ = self.build()
        self.assertEqual(validate_report(rep, "2026-11-13"), [])
        self.assertNotIn("x_digest", rep)
        self.assertNotIn("defined", rep)
        self.assertEqual(rep["edition"], "早报")
        self.assertEqual(rep["issued_at"], "2026-11-13 08:40")
        x = [c for c in rep["methods"]["checklist"] if "X" in c["text"]]
        self.assertEqual([c["status"] for c in x], ["skipped"])
        self.assertNotIn("defined.fi", json.dumps(rep, ensure_ascii=False))

    def test_revenue_uses_complete_days_and_reports_revision(self):
        rep, _ = self.build()
        rev = rep["revenue"]
        self.assertEqual(rev["dates"][-1], "2026-11-12")  # 今天 UTC 11-13 不算完整日
        self.assertEqual(len(rev["dates"]), fr.REVENUE_DAYS)
        fomo = rev["protocols"][0]
        self.assertEqual(fomo["name"], "FOMO")
        self.assertEqual(fomo["values"][-3], 299969)  # 11-10 用修订后的值
        self.assertEqual(fomo["ath"], {"usd": 1844534, "date": "2025-10-08"})
        text = json.dumps(rep["notices"], ensure_ascii=False)
        self.assertIn("FOMO 的 UTC 11-10", text)
        self.assertIn("$300.01K", text)
        self.assertIn("$299.97K", text)

    def test_no_revision_notice_when_unchanged(self):
        rep, _ = self.build(payloads(fomo_1110=300012))
        self.assertNotIn("数据修订", [n["title"] for n in rep.get("notices", [])])

    def test_trench_history_change_is_disclosed(self):
        rep, _ = self.build()
        tr = rep["tehc"]["trench"]
        self.assertEqual((tr["date"], tr["score"], tr["label_zh"]), ("2026-11-11", 38, "冷"))
        self.assertEqual(tr["history"][-1], {"date": "2026-11-11", "score": 38})
        self.assertIn("11-10 由 37 变为 31", tr["note"])
        self.assertIn("Trench 历史已变化", [n["title"] for n in rep["notices"]])
        self.assertIn("日期不一致", rep["tehc"]["chains"]["caption"])

    def test_dexscreener_ranking_links_and_first_switch(self):
        rep, _ = self.build()
        ds = rep["dexscreener"]
        self.assertEqual([t["symbol"] for t in ds["tokens"]], ["AAA", "EEE", "BBB", "FFF", "GGG"])
        a = ds["tokens"][0]
        self.assertEqual(a["url"], "https://dexscreener.com/solana/paira")  # 流动性最高的那个交易对
        self.assertEqual(a["volume_24h_usd"], 900000)
        for t in ds["tokens"]:
            self.assertTrue(t["url"].startswith(f"https://dexscreener.com/{t['chain']}/"))
            self.assertIsNone(t["narrative"])
            self.assertNotIn("status", t)  # 第一期切换：不标新上 / 名次变化
        icons = {t["symbol"]: t.get("icon") for t in ds["tokens"]}
        self.assertEqual(icons["AAA"], "https://dd.dexscreener.com/ds-data/tokens/solana/AAAApump.png")
        self.assertIsNone(icons["EEE"])  # 非 DexScreener 图床地址不收
        self.assertIsNone(icons["BBB"])  # 没上传图标
        self.assertIn("不做新上 / 掉出对比", ds["changes"])
        self.assertIn("/token-profiles/latest/v1", ds["caption"])
        self.assertIn("不是「新池」榜", ds["caption"])
        self.assertIn("接口未给流动性", ds["method"])
        self.assertIn("新池榜数据源更换", [n["title"] for n in rep["notices"]])

    def test_dexscreener_compares_with_previous_dexscreener_issue(self):
        rep, _ = self.build()
        (self.content / "2026-11-13.json").write_text(json.dumps(rep, ensure_ascii=False), encoding="utf-8")
        prev = fr.find_prev(self.content, "2026-11-14")
        self.assertEqual(prev.date, "2026-11-13")
        self.assertEqual(fr.sh_str(prev.since), "2026-11-13 08:40:00")
        data = payloads()
        # 下一期：BBB 掉出，HHH 新上
        data[fr.DS_PROFILES] = [p for p in data[fr.DS_PROFILES] if p["tokenAddress"] != "BBBBpump"] + [
            {"chainId": "solana", "tokenAddress": "HHHHpump"}]
        data.pop(fr.DS_TOKENS.format(chain="solana", addrs="AAAApump,BBBBpump,CCCCpump,DDDDpump"))
        data[fr.DS_TOKENS.format(chain="solana", addrs="AAAApump,CCCCpump,DDDDpump,HHHHpump")] = [
            pair("solana", "AAAApump", "PAIRA", "AAA", 50000, 900000), pair("solana", "HHHHpump", "PAIRH", "HHH", 9000, 650000)]
        ds, _ = fr.build_dexscreener(data[fr.DS_PROFILES],
                                     {"solana": data[fr.DS_TOKENS.format(chain="solana", addrs="AAAApump,CCCCpump,DDDDpump,HHHHpump")],
                                      "robinhood": data[fr.DS_TOKENS.format(chain="robinhood", addrs="0xEeee,0xFfff,0xGggg")]},
                                     datetime(2026, 11, 14, tzinfo=timezone.utc), prev.report, [])
        st = {t["symbol"]: t.get("status") for t in ds["tokens"]}
        self.assertEqual(st["HHH"], "新上")
        self.assertEqual(st["AAA"], "仍第 1")
        self.assertIn("掉出 BBB", ds["changes"])
        self.assertIn("同口径榜", ds["changes"])

    def test_dexscreener_filters_mainstream_and_diversifies_chains(self):
        # 5 个高成交 Solana 币（含 2 个主流币 WBTC/BTC）+ Base 2 个 + BSC 1 个
        # 预期：WBTC/BTC/WETH/USDC 被过滤，且 Solana 最多占 2 个名额，其余由 Base/BSC 补足
        profiles = [
            {"chainId": "solana", "tokenAddress": "S1pump"},
            {"chainId": "solana", "tokenAddress": "S2pump"},
            {"chainId": "solana", "tokenAddress": "S3pump"},
            {"chainId": "solana", "tokenAddress": "S4pump"},
            {"chainId": "solana", "tokenAddress": "S5pump"},
            {"chainId": "base", "tokenAddress": "0xB1"},
            {"chainId": "base", "tokenAddress": "0xB2"},
            {"chainId": "base", "tokenAddress": "0xB3"},
            {"chainId": "bsc", "tokenAddress": "0xC1"},
        ]
        pairs = {
            "solana": [
                pair("solana", "S1pump", "PS1", "WBTC", 40000, 2_000_000),  # 主流币过滤
                pair("solana", "S2pump", "PS2", "SOLA", 30000, 1_500_000),
                pair("solana", "S3pump", "PS3", "SOLB", 25000, 1_200_000),
                pair("solana", "S4pump", "PS4", "SOLC", 20000, 1_100_000),  # 超过单链上限 2
                pair("solana", "S5pump", "PS5", "$BTC", 50000, 900_000),   # 带 $ 主流币过滤
            ],
            "base": [
                pair("base", "0xB1", "0xPB1", "WETH", 80000, 950_000),     # 主流币过滤
                pair("base", "0xB2", "0xPB2", "BASE1", 30000, 600_000),
                pair("base", "0xB3", "0xPB3", "BASE2", 20000, 400_000),
            ],
            "bsc": [
                {**pair("bsc", "0xC1", "0xPC1", "BSC1", 25000, 500_000),
                 "info": {"imageUrl": "https://cdn.dexscreener.com/cms/images/bsc1-icon"}},
            ],
        }
        ds, stats = fr.build_dexscreener(profiles, pairs, datetime(2026, 12, 7, tzinfo=timezone.utc), None, [])
        self.assertEqual(stats["mainstream"], 3)
        self.assertEqual([t["symbol"] for t in ds["tokens"]], ["SOLA", "SOLB", "BASE1", "BSC1", "BASE2"])
        sol_count = sum(1 for t in ds["tokens"] if t["chain"] == "solana")
        self.assertEqual(sol_count, 2)
        bsc_tok = next(t for t in ds["tokens"] if t["symbol"] == "BSC1")
        self.assertEqual(bsc_tok.get("icon"), "https://cdn.dexscreener.com/cms/images/bsc1-icon")
        self.assertIn("主流币 / 稳定币已过滤 3 个", ds["method"])

    def test_failed_source_is_marked_and_section_omitted(self):
        rep, _ = self.build(fail={fr.DS_API, fr.TEHC})
        self.assertNotIn("dexscreener", rep)
        self.assertNotIn("tehc", rep)
        st = {c["text"]: c["status"] for c in rep["methods"]["checklist"]}
        self.assertEqual(st["DexScreener 最新代币资料"], "failed")
        self.assertEqual(st["TehcScreener"], "failed")
        self.assertIn("部分数据源失败", [n["title"] for n in rep["notices"]])
        self.assertEqual(validate_report(rep, "2026-11-13"), [])

    def test_all_numeric_sources_failed_raises(self):
        with self.assertRaises(fr.FetchError):
            self.build(fail={fr.DS_API, fr.TEHC, "https://api.llama.fi", "https://api.alternative.me"})

    def test_reddit_window_and_github_quiet(self):
        rep, _ = self.build()
        posts = rep["reddit"]["posts"]
        self.assertEqual([p["title"] for p in posts], ["New & shiny"])  # 窗口前旧帖与 [removed] 删帖均被过滤
        p0 = posts[0]
        self.assertEqual(p0["author"], "u/alice")
        self.assertEqual(p0["comments"], 4)
        self.assertEqual(p0["score"], 12)
        self.assertEqual(p0["kind"], "视频")
        self.assertEqual(p0["excerpt"], "Monad just published a deep dive on quantum safety. Give it time!")
        self.assertEqual(p0["top_comment"]["author"], "u/carol")  # 跳过 AutoModerator，取最高赞真人热评
        self.assertEqual(p0["top_comment"]["score"], 5)
        self.assertNotIn("https://", p0["top_comment"]["excerpt"])
        self.assertEqual(p0["url"], "https://www.reddit.com/r/Monad/comments/1/new/")
        self.assertIn("围绕「New & shiny」展开", rep["reddit"]["summary"])
        self.assertFalse(rep["github"]["updated"])
        self.assertIn("暂无新更新", rep["github"]["text"])

    def test_coverage_window_starts_at_previous_fetch(self):
        rep, _ = self.build()
        self.assertIn("2026-11-12 08:33:11", rep["coverage"])
        self.assertTrue(rep["methods"]["properties"][0]["value"].startswith("2026-11-13 08:40:00"))

    def test_usd_matches_frontend_rounding(self):
        self.assertEqual(fr.usd(300012), "$300.01K")
        self.assertEqual(fr.usd(299969), "$299.97K")
        self.assertEqual(fr.usd(1844534), "$1.84M")
        self.assertEqual(fr.usd(999.5), "$999.50")
        self.assertEqual(fr.usd(1005), "$1.01K")  # 0.5 进位（不是银行家舍入）

    def test_rotation_parses_altseason_and_btc_dominance(self):
        rep, _ = self.build()
        rot = rep["rotation"]
        self.assertEqual(rot["source"], "CoinMarketCap")
        self.assertEqual(rot["altcoin_season"]["value"], 57)
        self.assertEqual(rot["altcoin_season"]["previous"]["value"], 55)
        self.assertEqual(rot["btc_dominance"]["value"], 55.24)
        self.assertEqual(rot["btc_dominance"]["change_30d"], -4.77)
        self.assertEqual(len(rot["btc_dominance"]["history"]), 3)
        self.assertEqual(validate_report(rep, "2026-11-13"), [])


class CliGuardTests(unittest.TestCase):
    def test_real_run_refuses_other_dates(self):
        self.assertEqual(fr.main(["--date", "2000-01-01"]), 2)

    def test_bad_date_format(self):
        self.assertEqual(fr.main(["--date", "2026/11/13", "--dry-run"]), 2)


if __name__ == "__main__":
    unittest.main()
