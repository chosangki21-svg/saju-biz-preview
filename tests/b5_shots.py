#!/usr/bin/env python3
"""최종 보고용 스크린샷 — 390x844 뷰포트(표시 영역) 기준으로만 캡처.

full_page 캡처는 화면 밖에 숨어 있는 하단 시트까지 찍혀 실제 화면과 달라지므로 쓰지 않는다.
"""
import datetime
import os
from playwright.sync_api import sync_playwright

LIVE = "https://chosangki21-svg.github.io/saju-biz-preview/"
OUT = os.environ.get("SHOT_DIR", "/workspace/handoffs/🏮-장사운-b5-라이브-최종-점검/shots/report")
EXE = "/workspace/.runtime/chrome-headless-shell-linux64/chrome-headless-shell"


def shoot(page, name, y=None):
    if y is not None:
        page.evaluate(f"window.scrollTo(0,{y})")
        page.wait_for_timeout(350)
    page.screenshot(path=f"{OUT}/{name}.png")


def main():
    os.makedirs(OUT, exist_ok=True)
    os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.chromelibs/usr/lib/x86_64-linux-gnu")
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=EXE if os.path.exists(EXE) else None)
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                            locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="light")
        ctx.clock.install(time=datetime.datetime(2026, 12, 3, 15, 55, 0))
        p = ctx.new_page()
        p.goto(LIVE + "?r=1", wait_until="load")
        p.wait_for_timeout(1000)
        shoot(p, "01-intro")

        p.click("#btnIntroStart")
        p.wait_for_timeout(700)
        shoot(p, "02-home-top")
        p.click('#bizQuick [data-biz="cafe"]')
        p.wait_for_timeout(500)
        shoot(p, "03-home-cafe")
        shoot(p, "04-home-checkle", 700)
        shoot(p, "05-home-share", 2400)

        p.click("#btnSaveAmuletTop")
        p.wait_for_timeout(600)
        shoot(p, "06-share-sheet")
        p.click("#sheetClose")
        p.wait_for_timeout(300)

        # 날짜별 부적 (12-04, 12-12)
        for dd, nm in ((4, "07-amulet-1204"), (12, "08-amulet-1212")):
            c = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                              locale="ko-KR", timezone_id="Asia/Seoul")
            c.clock.install(time=datetime.datetime(2026, 12, dd, 9, 0, 0))
            q = c.new_page()
            q.goto(LIVE + f"?cb={dd}", wait_until="load")
            q.wait_for_timeout(800)
            q.click("#btnIntroStart")
            q.wait_for_timeout(600)
            q.screenshot(path=f"{OUT}/{nm}.png")
            c.close()

        # 생일·동네 입력 → 사주·레이더
        p.click(".tab[data-screen='my']")
        p.wait_for_timeout(400)
        p.click("#btnMyEdit")
        p.wait_for_timeout(500)
        p.evaluate("window.scrollTo(0,0)")
        p.wait_for_timeout(300)
        shoot(p, "09-setup")
        p.fill("#st-birth", "1982-01-02")
        p.click('#ob-biz [data-biz="cafe"]')
        p.select_option("#st-sido", label="충청남도")
        p.fill("#st-sigungu", "천안시 동남구")
        p.fill("#st-dong", "청당동")
        p.click("#btnRegionCheck")
        try:
            p.wait_for_function("() => /확인했습니다|저장됨|못했어요/.test(document.querySelector('#st-region-status').innerText)", timeout=25000)
        except Exception:
            pass
        p.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        p.wait_for_timeout(400)
        shoot(p, "10-setup-region")
        p.click("#btnSetupSave")
        p.wait_for_timeout(1500)
        p.click(".tab[data-screen='home']")
        p.wait_for_timeout(700)
        p.evaluate("window.scrollTo(0,0)")
        p.wait_for_timeout(400)
        shoot(p, "11-home-personal")

        p.click(".tab[data-screen='radar']")
        p.wait_for_timeout(1000)
        try:
            p.wait_for_function("() => /공공데이터 기준|예시/.test(document.querySelector('#radarBody').innerText)", timeout=30000)
        except Exception:
            pass
        p.wait_for_timeout(600)
        shoot(p, "12-radar")
        for acc in ("comp", "trade", "ind"):
            el = p.query_selector(f"[data-acc-toggle='{acc}']")
            if el:
                el.click()
                p.wait_for_timeout(250)
        shoot(p, "13-radar-open", 300)
        shoot(p, "14-radar-open2", 1200)

        p.click(".tab[data-screen='calendar']")
        p.wait_for_timeout(900)
        p.evaluate("window.scrollTo(0,0)")
        p.wait_for_timeout(300)
        shoot(p, "15-calendar")
        shoot(p, "16-calendar-detail", 700)

        p.click(".tab[data-screen='planner']")
        p.wait_for_timeout(600)
        t = p.query_selector("[data-pl-toggle='pos']")
        if t:
            t.click()
            p.wait_for_timeout(300)
        p.evaluate("window.scrollTo(0,0)")
        p.wait_for_timeout(300)
        shoot(p, "17-planner")
        shoot(p, "18-planner-open", 900)

        p.click(".tab[data-screen='my']")
        p.wait_for_timeout(600)
        p.evaluate("window.scrollTo(0,0)")
        p.wait_for_timeout(300)
        shoot(p, "19-my")

        p.click(".tab[data-screen='home']")
        p.wait_for_timeout(400)
        p.click("#btnMore")
        p.wait_for_timeout(900)
        p.evaluate("window.scrollTo(0,0)")
        p.wait_for_timeout(300)
        shoot(p, "20-analysis")
        p.click("#btnAnBack")
        p.wait_for_timeout(500)
        shoot(p, "21-back-to-home")
        ctx.close()

        # 다크모드 강제
        c2 = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                           locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark")
        c2.clock.install(time=datetime.datetime(2026, 12, 3, 15, 55, 0))
        d = c2.new_page()
        d.goto(LIVE + "?dark=1", wait_until="load")
        d.wait_for_timeout(900)
        d.screenshot(path=f"{OUT}/22-dark-intro.png")
        d.click("#btnIntroStart")
        d.wait_for_timeout(700)
        d.screenshot(path=f"{OUT}/23-dark-home.png")
        c2.close()

        # 작은 화면(360) 확인
        c3 = b.new_context(viewport={"width": 360, "height": 780}, device_scale_factor=2,
                           locale="ko-KR", timezone_id="Asia/Seoul")
        c3.clock.install(time=datetime.datetime(2026, 12, 3, 15, 55, 0))
        s = c3.new_page()
        s.goto(LIVE + "?w=360", wait_until="load")
        s.wait_for_timeout(800)
        s.screenshot(path=f"{OUT}/24-360-intro.png")
        s.click("#btnIntroStart")
        s.wait_for_timeout(600)
        s.screenshot(path=f"{OUT}/25-360-home.png")
        c3.close()
        b.close()
    print("done", OUT)


if __name__ == "__main__":
    main()
