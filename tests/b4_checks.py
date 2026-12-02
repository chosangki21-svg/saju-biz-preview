#!/usr/bin/env python3
"""B4 검증: 업종 6종 조사(이/가) + 접기/펼치기 + 스크롤 길이(기준선 대비)."""
import json
import os
import sys
import threading
from http.server import ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "worker"))
import local_proxy as proxy  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = os.environ.get("SHOT_DIR", "/workspace/saju-shots/b4")
EXE = os.environ.get("CHROME_BIN") or "/workspace/.runtime/chrome-headless-shell-linux64/chrome-headless-shell"
PORT = int(os.environ.get("PORT", "8843"))
BASE_HEIGHTS = {"radar": 2268, "planner": 3102}

BIZ_CASES = [
    ("food", "음식점", "음식점이"),
    ("cafe", "카페", "카페가"),
    ("retail", "소매/매장", "소매/매장이"),
    ("factory", "제조/공장", "제조/공장이"),
    ("beauty", "미용/서비스", "미용/서비스가"),
    ("online", "온라인/기타", "온라인/기타가"),
]

SEED = """(biz) => {
  localStorage.setItem('sajangnim-jangsawun-b2', JSON.stringify({
    v:2,
    profile:{birth:'1982-01-02', birthRaw:'1982-01-02', birthCal:'solar', birthLeap:false,
      time:'1', gender:'m', biz: biz,
      region:{sido:'충청남도', sidoCd:'44', sigungu:'천안시 동남구', dong:'청당동',
        signguCd:'44131', adongCd:'44131580', signguNm:'천안시 동남구', adongNm:'청룡동',
        resolved:true, note:''}},
    data:{v:2, checks:{}, lastCheckId:null, visits:2, firstSeen:'2026-12-02', events:{},
      planner:{}, plannerOpen:{}, unlocks:{}, proAsk:false}
  }));
}"""


def main():
    os.makedirs(OUT, exist_ok=True)
    os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.chromelibs/usr/lib/x86_64-linux-gnu")
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), proxy.Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}"
    errors, cases, heights = [], [], {}
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=EXE if os.path.exists(EXE) else None)
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                            locale="ko-KR", timezone_id="Asia/Seoul")
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(f"[{m.type}] {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(f"[pageerror] {e}"))

        for key, label, want in BIZ_CASES:
            page.goto(base + "/", wait_until="load")
            page.evaluate(SEED, key)
            page.reload(wait_until="load")
            page.wait_for_timeout(1300)
            page.click('.tab[data-screen="radar"]')
            page.wait_for_timeout(1500)
            page.click('#radarBody [data-acc-toggle="comp"]')
            page.wait_for_timeout(250)
            txt = page.text_content("#acc-comp-body .r-sub") or ""
            txt = " ".join(txt.split())
            ok = want in txt and f"같은 {label}" in txt
            cases.append({"biz": key, "expect": want, "text": txt, "pass": ok})
            if key in ("cafe", "retail"):
                page.screenshot(path=f"{OUT}/radar-{key}-open.png")

        # 스크롤 길이: 레이더 접힘 / 개업 접힘
        page.evaluate(SEED, "cafe")
        page.reload(wait_until="load")
        page.wait_for_timeout(1300)
        for name in ("radar", "planner"):
            page.evaluate("window.scrollTo(0,0)")
            page.click(f'.tab[data-screen="{name}"]')
            page.wait_for_timeout(1500)
            h = page.evaluate("() => document.documentElement.scrollHeight")
            heights[name] = {"now": h, "before": BASE_HEIGHTS[name], "ratio": round(h / BASE_HEIGHTS[name], 3)}
            page.screenshot(path=f"{OUT}/{name}-collapsed.png", full_page=True)

        # 펼친 모습
        page.click('.tab[data-screen="radar"]')
        page.wait_for_timeout(1200)
        for tid in ("comp", "trade", "ind"):
            page.click(f'#radarBody [data-acc-toggle="{tid}"]')
            page.wait_for_timeout(150)
        page.screenshot(path=f"{OUT}/radar-expanded.png", full_page=True)
        page.click('.tab[data-screen="planner"]')
        page.wait_for_timeout(900)
        page.click('#plannerBody [data-pl-toggle="biz"]')
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/planner-expanded.png", full_page=True)
        b.close()
    srv.shutdown()

    res = {"cases": cases, "heights": heights, "console_errors": errors}
    with open(f"{OUT}/result.json", "w") as f:
        json.dump(res, f, ensure_ascii=False, indent=1)
    for c in cases:
        print(("PASS " if c["pass"] else "FAIL ") + c["biz"] + " | " + c["text"])
    for k, v in heights.items():
        print(f"{k}: {v['now']}px / before {v['before']}px = {v['ratio']:.0%}")
    print("console errors:", len(errors))
    for e in errors[:5]:
        print(" ", e)
    ok = all(c["pass"] for c in cases) and heights["radar"]["ratio"] <= 0.5 and not errors
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
