#!/usr/bin/env python3
"""화면 확인용 스크린샷(뷰포트 단위). DATA_GO_KR_KEY=... python3 tests/shots.py"""
import os
import sys
import threading
from http.server import ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "worker"))
import local_proxy as proxy  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = os.environ.get("SHOT_DIR", "/workspace/saju-shots/view")


def main():
    os.makedirs(OUT, exist_ok=True)
    port = int(os.environ.get("PORT", "8799"))
    srv = ThreadingHTTPServer(("127.0.0.1", port), proxy.Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{port}"
    exe = "/workspace/.runtime/chrome-headless-shell-linux64/chrome-headless-shell"

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=exe)
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                            locale="ko-KR", timezone_id="Asia/Seoul")
        page = ctx.new_page()
        page.goto(base + "/?api=" + base, wait_until="networkidle")
        page.evaluate("""() => {
          const now = '2026-12-02';
          localStorage.setItem('sajangnim-jangsawun-b2', JSON.stringify({
            v:2,
            profile:{birth:'1982-01-02', birthRaw:'1982-01-02', birthCal:'solar', birthLeap:false,
              time:'1', gender:'m', biz:'cafe',
              region:{sido:'충청남도', sidoCd:'44', sigungu:'천안시 동남구', dong:'청당동',
                signguCd:'44131', adongCd:'44131580', signguNm:'천안시 동남구', adongNm:'청룡동',
                resolved:true, note:''}},
            data:{v:2, checks:{}, lastCheckId:null, visits:2, firstSeen:now, events:{}, planner:{}, unlocks:{}, proAsk:false}
          }));
        }""")
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(5000)
        page.screenshot(path=f"{OUT}/home-top.png")
        page.evaluate("window.scrollTo(0, 520)")
        page.wait_for_timeout(400)
        page.screenshot(path=f"{OUT}/home-mid.png")
        page.locator("#checkCard").scroll_into_view_if_needed()
        page.wait_for_timeout(400)
        page.screenshot(path=f"{OUT}/home-check.png")
        page.click("#checkRow")
        page.wait_for_timeout(700)
        page.locator("#checkCard").scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/home-reward.png")

        page.evaluate("window.scrollTo(0,0)")
        page.click('.tab[data-screen="radar"]')
        page.wait_for_timeout(6000)
        page.screenshot(path=f"{OUT}/radar-top.png")
        page.evaluate("window.scrollTo(0, 640)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/radar-mid.png")
        page.evaluate("window.scrollTo(0, 1300)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/radar-deep.png")

        page.evaluate("window.scrollTo(0,0)")
        page.click('.tab[data-screen="calendar"]')
        page.wait_for_timeout(1200)
        page.screenshot(path=f"{OUT}/calendar-top.png")
        page.locator("#calGrid .day[data-day]").nth(11).click()
        page.wait_for_timeout(600)
        page.locator("#calDetail").scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/calendar-detail.png")

        page.click('.tab[data-screen="planner"]')
        page.wait_for_timeout(700)
        page.screenshot(path=f"{OUT}/planner-top.png")
        page.evaluate("window.scrollTo(0, 700)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/planner-mid.png")

        page.click('.tab[data-screen="my"]')
        page.wait_for_timeout(700)
        page.screenshot(path=f"{OUT}/my-top.png")

        page.click("#btnMyEdit")
        page.wait_for_timeout(700)
        page.screenshot(path=f"{OUT}/setup-top.png")
        page.evaluate("window.scrollTo(0, 600)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/setup-bottom.png")

        b.close()
    srv.shutdown()
    print("shots:", OUT)


if __name__ == "__main__":
    main()
