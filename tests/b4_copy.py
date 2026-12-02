#!/usr/bin/env python3
"""화면별 사용자 노출 문구 전수 덤프 — 오타·조사 점검용."""
import os
import sys
import threading
from http.server import ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "worker"))
import local_proxy as proxy  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = "/workspace/tmp/copy-dump.txt"
EXE = os.environ.get("CHROME_BIN") or "/workspace/.runtime/chrome-headless-shell-linux64/chrome-headless-shell"
PORT = int(os.environ.get("PORT", "8845"))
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

buf = []


def dump(page, title):
    buf.append("\n===== " + title + " =====")
    buf.append(page.inner_text("body"))


def main():
    os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.chromelibs/usr/lib/x86_64-linux-gnu")
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), proxy.Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}"
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=EXE if os.path.exists(EXE) else None)
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                            locale="ko-KR", timezone_id="Asia/Seoul")
        page = ctx.new_page()

        page.goto(base + "/?d=2026-12-01&b=cafe&t=88&m=90&c=84&g=86&h=1&v=1", wait_until="load")
        page.wait_for_timeout(800)
        dump(page, "공유 링크로 들어온 화면")

        page.goto(base + "/", wait_until="load")
        page.wait_for_timeout(700)
        dump(page, "첫 화면")
        page.click("#btnIntroStart")
        page.wait_for_timeout(400)
        dump(page, "정보 입력")

        page.evaluate(SEED)
        page.reload(wait_until="load")
        page.wait_for_timeout(1500)
        dump(page, "홈")
        page.click("#checkRow")
        page.wait_for_timeout(500)
        dump(page, "홈(체크 후)")

        for tid in ("rwTomorrow", "rwJae"):
            if page.locator("#" + tid).count():
                page.click("#" + tid)
                page.wait_for_timeout(400)
                if page.locator("#adModal.open").count():
                    page.wait_for_timeout(3400)
                    page.click("#adDone")
                    page.wait_for_timeout(500)
                dump(page, "시트:" + tid)
                page.click("#sheetClose")
                page.wait_for_timeout(250)

        page.click('.tab[data-screen="calendar"]')
        page.wait_for_timeout(700)
        page.locator("#calGrid .day[data-day]").nth(11).click()
        page.wait_for_timeout(500)
        dump(page, "달력")
        page.click("#btnCalWhy")
        page.wait_for_timeout(400)
        dump(page, "달력:길일 기준")
        page.click("#sheetClose")
        page.wait_for_timeout(250)

        page.click('.tab[data-screen="radar"]')
        page.wait_for_timeout(1600)
        dump(page, "레이더(접힘)")
        for tid in ("comp", "trade", "ind", "deep"):
            page.click(f'#radarBody [data-acc-toggle="{tid}"]')
            page.wait_for_timeout(200)
        page.wait_for_timeout(500)
        dump(page, "레이더(전부 펼침)")

        page.click('.tab[data-screen="planner"]')
        page.wait_for_timeout(700)
        dump(page, "개업(접힘)")
        for tid in ("biz", "lease", "sign", "pos", "fire", "hygiene", "open"):
            page.click(f'#plannerBody [data-pl-toggle="{tid}"]')
            page.wait_for_timeout(120)
        page.wait_for_timeout(300)
        dump(page, "개업(전부 펼침)")

        page.click('.tab[data-screen="my"]')
        page.wait_for_timeout(700)
        dump(page, "내 정보")

        page.click('.tab[data-screen="home"]')
        page.wait_for_timeout(500)
        page.click("#btnMore")
        page.wait_for_timeout(700)
        dump(page, "분석")
        page.click('.tab[data-screen="home"]')
        page.wait_for_timeout(400)
        page.click("#btnMenu")
        page.wait_for_timeout(400)
        dump(page, "메뉴")
        page.click("#sheetClose")
        page.wait_for_timeout(250)
        page.click("#btnBell")
        page.wait_for_timeout(400)
        dump(page, "알림")
        page.click("#sheetClose")
        page.wait_for_timeout(250)
        page.click("#btnSaveAmuletTop", force=True)
        page.wait_for_timeout(500)
        dump(page, "저장·공유 시트")
        page.click("#sheetClose")
        b.close()
    srv.shutdown()
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("\n".join(buf))
    print("wrote", OUT)


if __name__ == "__main__":
    main()
