#!/usr/bin/env python3
"""B3 화면 확인: 390x844 Chromium, 콘솔 에러/폰트 크기 수집.
샷: SHOT_DIR=/workspace/saju-shots/b3 python3 tests/b3_shots.py
"""
import json
import os
import sys
import threading
from http.server import ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "worker"))
import local_proxy as proxy  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = os.environ.get("SHOT_DIR", "/workspace/saju-shots/b3")
EXE = os.environ.get("CHROME_BIN") or "/workspace/.runtime/chrome-headless-shell-linux64/chrome-headless-shell"
PORT = int(os.environ.get("PORT", "8821"))

SEED = """() => {
  localStorage.setItem('sajangnim-jangsawun-b2', JSON.stringify({
    v:2,
    profile:{birth:'1982-01-02', birthRaw:'1982-01-02', birthCal:'solar', birthLeap:false,
      time:'1', gender:'m', biz:'cafe',
      region:{sido:'충청남도', sidoCd:'44', sigungu:'천안시 동남구', dong:'청당동',
        signguCd:'44131', adongCd:'44131580', signguNm:'천안시 동남구', adongNm:'청룡동',
        resolved:true, note:''}},
    data:{v:2, checks:{}, lastCheckId:null, visits:2, firstSeen:'2026-12-02', events:{}, planner:{}, unlocks:{}, proAsk:false}
  }));
}"""


def main():
    os.makedirs(OUT, exist_ok=True)
    os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.chromelibs/usr/lib/x86_64-linux-gnu")
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), proxy.Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}"
    errors, warnings = [], []

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=EXE if os.path.exists(EXE) else None)
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                            locale="ko-KR", timezone_id="Asia/Seoul")
        page = ctx.new_page()
        page.on("console", lambda m: (errors if m.type == "error" else warnings).append(f"[{m.type}] {m.text}"))
        page.on("pageerror", lambda e: errors.append(f"[pageerror] {e}"))

        # 인트로
        page.goto(base + "/", wait_until="load")
        page.wait_for_timeout(900)
        page.screenshot(path=f"{OUT}/01-intro.png")
        page.click("#btnIntroStart")
        page.wait_for_timeout(500)
        page.screenshot(path=f"{OUT}/02-setup-empty.png")
        page.evaluate("window.scrollTo(0, 700)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/02b-setup-bottom.png")

        # 프로필 저장 후 홈
        page.evaluate(SEED)
        page.reload(wait_until="load")
        page.wait_for_timeout(1600)
        page.evaluate("window.scrollTo(0,0)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/03-home-top.png")
        page.evaluate("window.scrollTo(0, 620)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/04-home-mid.png")
        page.evaluate("window.scrollTo(0,0)")
        page.wait_for_timeout(200)
        page.locator("#checkCard").scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/05-home-check.png")
        page.click("#checkRow")
        page.wait_for_timeout(600)
        page.locator("#checkCard").scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/06-home-reward.png")

        # 달력
        page.evaluate("window.scrollTo(0,0)")
        page.click('.tab[data-screen="calendar"]')
        page.wait_for_timeout(900)
        page.screenshot(path=f"{OUT}/07-calendar-top.png")
        page.locator("#calGrid .day[data-day]").nth(11).click()
        page.wait_for_timeout(500)
        page.locator("#calDetail").scroll_into_view_if_needed()
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/08-calendar-detail.png")
        page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/08b-calendar-list.png")

        # 레이더
        page.evaluate("window.scrollTo(0,0)")
        page.click('.tab[data-screen="radar"]')
        page.wait_for_timeout(1600)
        page.screenshot(path=f"{OUT}/09-radar-top.png")
        page.evaluate("window.scrollTo(0, 640)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/10-radar-mid.png")
        page.evaluate("window.scrollTo(0, 1250)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/11-radar-deep.png")

        # 개업 · 내 정보 · 분석
        page.click('.tab[data-screen="planner"]')
        page.wait_for_timeout(600)
        page.screenshot(path=f"{OUT}/12-planner-top.png")
        page.evaluate("window.scrollTo(0, 700)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/13-planner-mid.png")
        page.click('.tab[data-screen="my"]')
        page.wait_for_timeout(600)
        page.screenshot(path=f"{OUT}/14-my-top.png")
        page.evaluate("window.scrollTo(0, 900)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/15-my-mid.png")
        page.click('.tab[data-screen="home"]')
        page.wait_for_timeout(500)
        page.click("#btnMore")
        page.wait_for_timeout(700)
        page.screenshot(path=f"{OUT}/16-analysis-top.png")
        page.evaluate("window.scrollTo(0, 800)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/17-analysis-mid.png")

        # 서체 크기 실측 (홈·셋업·달력·레이더)
        metrics = page.evaluate("""() => {
          const pick = (sel) => Array.from(document.querySelectorAll(sel))
            .filter(el => el.offsetParent !== null)
            .map(el => ({sel, txt:(el.textContent||'').trim().slice(0,28),
              size:parseFloat(getComputedStyle(el).fontSize),
              color:getComputedStyle(el).color}));
          window.scrollTo(0,0);
          return {
            body: getComputedStyle(document.body).fontSize,
            home: [...pick('.oneline p'), ...pick('.s-num b'), ...pick('.s-name'),
                   ...pick('.check-txt'), ...pick('.card p'), ...pick('.li span:last-child'),
                   ...pick('.r-line'), ...pick('.r-src'), ...pick('.hint'), ...pick('.title-block h1')],
            buttons: [...pick('.btn-primary'), ...pick('.btn-ghost')]
          };
        }""")
        with open(f"{OUT}/metrics.json", "w") as f:
            json.dump({"body": metrics["body"], "home": metrics["home"], "buttons": metrics["buttons"]}, f, ensure_ascii=False, indent=1)

        # 셋업/달력/레이더 최소 글씨
        extra = {}
        for name, actions in [
            ("setup", ["#btnMyEdit"]),
            ("calendar", ['.tab[data-screen="calendar"]']),
            ("radar", ['.tab[data-screen="radar"]']),
        ]:
            for sel in actions:
                page.evaluate("window.scrollTo(0,0)")
                try:
                    page.click(sel, timeout=4000)
                except Exception as e:
                    extra.setdefault(name, []).append(f"click fail: {e}")
                page.wait_for_timeout(900)
            extra[name] = page.evaluate("""() => {
              const all = Array.from(document.querySelectorAll('.screen.active *'))
                .filter(el => el.offsetParent !== null && el.children.length === 0 && (el.textContent||'').trim());
              const sizes = all.map(el => ({t:(el.textContent||'').trim().slice(0,30), s:parseFloat(getComputedStyle(el).fontSize)}));
              sizes.sort((a,b)=>a.s-b.s);
              return sizes.slice(0,8);
            }""")
        with open(f"{OUT}/metrics-screens.json", "w") as f:
            json.dump(extra, f, ensure_ascii=False, indent=1)

        # 다크모드(강제 반전) 에뮬레이션
        page.emulate_media(color_scheme="dark")
        page.goto(base + "/", wait_until="load")
        page.wait_for_timeout(900)
        page.screenshot(path=f"{OUT}/18-dark-intro.png")
        bg = page.evaluate("getComputedStyle(document.body).backgroundColor")
        b.close()
    srv.shutdown()
    print("shots:", OUT)
    print("bg dark:", bg)
    print("console errors:", len(errors))
    for e in errors[:20]:
        print(" ", e)


if __name__ == "__main__":
    main()
