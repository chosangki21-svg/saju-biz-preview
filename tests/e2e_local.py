#!/usr/bin/env python3
"""로컬 E2E: 실제 공공데이터 프록시 + 사장님 장사운 B2 화면 확인.

DATA_GO_KR_KEY=... python3 tests/e2e_local.py
스크린샷은 ../saju-shots/ 에 남긴다.
"""
import json
import os
import sys
import threading
import time
from http.server import ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "worker"))
import local_proxy as proxy  # noqa: E402

from playwright.sync_api import sync_playwright  # noqa: E402

OUT = os.environ.get("SHOT_DIR", "/workspace/saju-shots")
os.makedirs(OUT, exist_ok=True)


def start_server(port):
    srv = ThreadingHTTPServer(("127.0.0.1", port), proxy.Handler)
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    return srv


def main():
    port = int(os.environ.get("PORT", "8787"))
    srv = start_server(port)
    base = f"http://127.0.0.1:{port}"
    errors = []
    console = []
    with sync_playwright() as pw:
        exe = os.environ.get("CHROME_BIN") or "/workspace/.runtime/chrome-headless-shell-linux64/chrome-headless-shell"
        os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.chromelibs/usr/lib/x86_64-linux-gnu")
        browser = pw.chromium.launch(executable_path=exe if os.path.exists(exe) else None)
        page = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        page.on("console", lambda m: (console.append(m.text), errors.append(m.text) if m.type == "error" else None))
        page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))

        page.goto(base + "/?api=" + base, wait_until="networkidle")
        page.wait_for_timeout(500)
        print("1 intro:", page.locator("#screen-intro").is_visible(), "| title:", page.title())
        page.screenshot(path=f"{OUT}/01-intro.png", full_page=True)

        page.click("#btnIntroStart")
        page.wait_for_timeout(300)
        print("2 setup:", page.locator("#screen-setup").is_visible())
        page.screenshot(path=f"{OUT}/02-setup-empty.png", full_page=True)

        page.fill("#st-birth", "1982-01-02")
        page.dispatch_event("#st-birth", "change")
        page.select_option("#st-time", "1")
        page.click('#st-gender .seg-btn[data-gender="m"]')
        page.click('#ob-biz .biz-btn[data-biz="cafe"]')
        page.select_option("#st-sido", "44")
        page.fill("#st-sigungu", "천안시 동남구")
        page.fill("#st-dong", "청당동")
        page.click("#btnRegionCheck")
        try:
            page.wait_for_function("document.querySelector('#st-region-status').textContent.includes('기준으로 확인')", timeout=25000)
        except Exception as e:
            print("   region wait failed:", e)
        print("3 region:", page.inner_text("#st-region-status"))
        page.screenshot(path=f"{OUT}/03-setup-filled.png", full_page=True)

        page.click("#btnSetupSave")
        page.wait_for_timeout(4500)
        print("4 home:", page.locator("#screen-home").is_visible())
        print("  radar mini:", " ".join(page.inner_text("#radarMini").split())[:160])
        page.screenshot(path=f"{OUT}/04-home.png", full_page=True)

        # 오늘의 가게 체크 → 보상
        page.click("#checkRow")
        page.wait_for_timeout(700)
        print("5 reward:", page.locator("#rwTomorrow").count(), page.locator("#rwJae").count())
        page.screenshot(path=f"{OUT}/05-home-checked.png", full_page=True)

        page.click("#rwTomorrow")
        page.wait_for_timeout(500)
        print("6 tomorrow sheet:", page.locator("#sheet.open").count())
        page.screenshot(path=f"{OUT}/06-tomorrow.png")
        page.click("#sheetClose")
        page.wait_for_timeout(300)

        page.click("#rwJae")
        page.wait_for_timeout(400)
        print("7 ad modal:", page.locator("#adModal.open").count(), page.inner_text("#adCount"))
        page.screenshot(path=f"{OUT}/07-ad.png")
        page.wait_for_timeout(3400)
        print("  ad done enabled:", page.is_enabled("#adDone"), page.inner_text("#adCount"))
        page.click("#adDone")
        page.wait_for_timeout(700)
        print("8 jae sheet:", page.locator("#sheet.open").count())
        page.screenshot(path=f"{OUT}/08-jae-amulet.png")
        page.click("#sheetClose")
        page.wait_for_timeout(300)

        # 달력 + 근거
        page.click('.tab[data-screen="calendar"]')
        page.wait_for_timeout(800)
        page.locator("#calGrid .day[data-day]").nth(9).click()
        page.wait_for_timeout(700)
        print("9 calendar reasons:", page.locator(".reason").count())
        page.screenshot(path=f"{OUT}/09-calendar.png", full_page=True)

        # 레이더
        page.click('.tab[data-screen="radar"]')
        page.wait_for_timeout(4000)
        print("10 radar cards:", page.locator("#radarBody .r-card").count())
        page.screenshot(path=f"{OUT}/10-radar.png", full_page=True)

        page.locator('#radarBody [data-deep="comp"]').click()
        page.wait_for_timeout(400)
        page.wait_for_timeout(3400)
        page.click("#adDone")
        try:
            page.wait_for_selector("#deepDetail .r-bar", timeout=25000)
        except Exception as e:
            print("   deep wait failed:", e)
        page.wait_for_timeout(600)
        print("11 deep detail:", page.locator("#deepDetail .r-bar").count(), "|", " ".join(page.inner_text("#deepDetail").split())[:90])
        page.screenshot(path=f"{OUT}/11-radar-deep.png", full_page=True)

        # 개업 체크리스트
        page.click('.tab[data-screen="planner"]')
        page.wait_for_timeout(600)
        page.locator('#plannerBody input[type=checkbox]').first.check()
        page.wait_for_timeout(400)
        print("12 planner:", " ".join(page.inner_text(".pl-progress").split())[:80])
        page.screenshot(path=f"{OUT}/12-planner.png", full_page=True)

        # MY
        page.click('.tab[data-screen="my"]')
        page.wait_for_timeout(600)
        print("13 my:", " ".join(page.inner_text("#mySub").split()))
        page.screenshot(path=f"{OUT}/13-my.png", full_page=True)

        # 새로고침 → 바로 홈
        page.reload(wait_until="networkidle")
        page.wait_for_timeout(1500)
        print("14 reload → home:", page.locator("#screen-home").is_visible())

        # 음력 입력 확인
        page.click('.tab[data-screen="my"]')
        page.wait_for_timeout(400)
        page.click("#btnMyEdit")
        page.wait_for_timeout(400)
        page.click('#st-cal .seg-btn[data-cal="lunar"]')
        page.fill("#st-birth", "1982-01-02")
        page.dispatch_event("#st-birth", "change")
        page.wait_for_timeout(300)
        print("15 lunar hint:", page.inner_text("#st-birth-hint"))
        page.click("#btnSetupSave")
        page.wait_for_timeout(2500)
        prof = page.evaluate("JSON.parse(localStorage.getItem('sajangnim-jangsawun-b2')).profile")
        print("16 lunar→solar:", prof["birthRaw"], prof["birthCal"], "→", prof["birth"],
              "| region:", prof["region"]["signguCd"], prof["region"]["adongCd"])
        page.click('.tab[data-screen="my"]')
        page.wait_for_timeout(600)
        page.screenshot(path=f"{OUT}/14-lunar-my.png", full_page=True)

        # 다크모드 에뮬레이션 (삼성 인터넷 강제 다크 대응 확인)
        dark = browser.new_page(viewport={"width": 390, "height": 844}, color_scheme="dark", device_scale_factor=2)
        dark.goto(base + "/?api=" + base, wait_until="networkidle")
        dark.wait_for_timeout(2500)
        bg = dark.evaluate("getComputedStyle(document.body).backgroundColor")
        print("17 dark-mode body bg:", bg)
        dark.screenshot(path=f"{OUT}/15-dark.png", full_page=True)
        dark.close()

        browser.close()
    srv.shutdown()
    print("console errors:", json.dumps(errors, ensure_ascii=False)[:800])
    print("done. shots in", OUT)


if __name__ == "__main__":
    main()
