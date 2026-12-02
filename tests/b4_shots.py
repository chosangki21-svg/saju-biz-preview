#!/usr/bin/env python3
"""B4 화면 샷 (390x844): 레이더·개업 접힘/펼침 + 분석(일간 조사)."""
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
PORT = int(os.environ.get("PORT", "8844"))
SEED = """() => {
  localStorage.setItem('sajangnim-jangsawun-b2', JSON.stringify({
    v:2,
    profile:{birth:'1982-01-02', birthRaw:'1982-01-02', birthCal:'solar', birthLeap:false,
      time:'1', gender:'m', biz:'cafe',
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
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=EXE if os.path.exists(EXE) else None)
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                            locale="ko-KR", timezone_id="Asia/Seoul")
        page = ctx.new_page()
        page.goto(base + "/", wait_until="load")
        page.evaluate(SEED)
        page.reload(wait_until="load")
        page.wait_for_timeout(1400)

        page.click('.tab[data-screen="radar"]')
        page.wait_for_timeout(1500)
        page.screenshot(path=f"{OUT}/01-radar-collapsed.png")
        page.evaluate("window.scrollTo(0, 520)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/02-radar-collapsed-bottom.png")
        page.evaluate("window.scrollTo(0, 0)")
        page.click('#radarBody [data-acc-toggle="comp"]')
        page.wait_for_timeout(350)
        page.evaluate("window.scrollTo(0, 300)")
        page.wait_for_timeout(250)
        page.screenshot(path=f"{OUT}/03-radar-comp-open.png")
        page.click('#radarBody [data-acc-toggle="deep"]')
        page.wait_for_timeout(400)
        page.locator('[data-deep="comp"]').scroll_into_view_if_needed()
        page.wait_for_timeout(250)
        page.screenshot(path=f"{OUT}/04-radar-deep-open.png")

        page.click('.tab[data-screen="planner"]')
        page.wait_for_timeout(900)
        page.screenshot(path=f"{OUT}/05-planner-collapsed.png")
        page.click('#plannerBody [data-pl-toggle="biz"]')
        page.wait_for_timeout(350)
        page.screenshot(path=f"{OUT}/06-planner-expanded.png")
        page.evaluate("window.scrollTo(0, 900)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/07-planner-mid.png")

        page.click('.tab[data-screen="home"]')
        page.wait_for_timeout(700)
        page.click("#btnMore")
        page.wait_for_timeout(800)
        page.evaluate("window.scrollTo(0, 700)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/08-analysis.png")
        b.close()
    srv.shutdown()
    print("shots:", OUT)


if __name__ == "__main__":
    main()
