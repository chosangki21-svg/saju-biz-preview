#!/usr/bin/env python3
"""B3 기능 회귀: 정보 입력→홈→체크 보상→광고→금전운→달력 근거→레이더 심화→개업→내 정보.
콘솔 에러 0건까지 확인한다.  CHROME_BIN 환경변수 사용.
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

OUT = os.environ.get("SHOT_DIR", "/workspace/saju-shots/b3-e2e")
EXE = os.environ.get("CHROME_BIN") or "/workspace/.runtime/chrome-headless-shell-linux64/chrome-headless-shell"
PORT = int(os.environ.get("PORT", "8831"))


def main():
    os.makedirs(OUT, exist_ok=True)
    os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.chromelibs/usr/lib/x86_64-linux-gnu")
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), proxy.Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}"
    errors, steps = [], []

    def step(name, fn):
        try:
            fn()
            steps.append((name, "PASS", ""))
            print("PASS", name)
        except Exception as e:
            steps.append((name, "FAIL", str(e)[:300]))
            print("FAIL", name, str(e)[:200])

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=EXE if os.path.exists(EXE) else None)
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                            locale="ko-KR", timezone_id="Asia/Seoul")
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(f"[{m.type}] {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(f"[pageerror] {e}"))
        page.goto(base + "/", wait_until="load")
        page.wait_for_timeout(700)

        step("인트로 보임", lambda: page.wait_for_selector("#screen-intro.active", timeout=4000))
        # B5: 인트로 CTA는 바로 부적으로 간다. 전체 입력 폼은 내 정보에서 연다.
        page.click("#btnIntroStart")
        page.wait_for_selector("#screen-home.active", timeout=5000)
        page.wait_for_timeout(400)
        page.click('.tab[data-screen="my"]')
        page.wait_for_timeout(400)
        page.click("#btnMyEdit")
        page.wait_for_timeout(300)

        def fill_setup():
            page.wait_for_selector("#screen-setup.active")
            page.fill("#st-birth", "1982-01-02")
            page.select_option("#st-time", "1")
            page.click('#ob-biz .biz-btn[data-biz="cafe"]')
            page.select_option("#st-sido", "44")
            page.fill("#st-sigungu", "천안시 동남구")
            page.fill("#st-dong", "청당동")
            page.screenshot(path=f"{OUT}/setup-filled.png")
        step("정보 입력", fill_setup)

        def save_to_home():
            page.click("#btnSetupSave")
            page.wait_for_timeout(1200)
            page.click('.tab[data-screen="home"]')
            page.wait_for_selector("#screen-home.active", timeout=6000)
            page.wait_for_timeout(700)
        step("저장 후 홈", save_to_home)
        step("점수 3개", lambda: page.wait_for_function("document.querySelectorAll('#homeScores .s-card').length===3", timeout=3000))
        step("체크 카드", lambda: page.wait_for_selector("#checkRow", timeout=3000))

        def do_check():
            page.locator("#checkRow").scroll_into_view_if_needed()
            page.click("#checkRow")
            page.wait_for_selector("#rwTomorrow", timeout=3000)
            page.screenshot(path=f"{OUT}/home-reward.png")
        step("체크→보상 열림", do_check)

        def tomorrow():
            page.click("#rwTomorrow")
            page.wait_for_selector("#sheet.open", timeout=3000)
            assert "내일" in page.text_content("#sheetTitle")
            page.click("#sheetClose")
            page.wait_for_timeout(300)
        step("내일 운세 시트", tomorrow)

        def jae():
            page.locator("#rwJae").scroll_into_view_if_needed()
            page.click("#rwJae")
            page.wait_for_selector("#adModal.open", timeout=3000)
            page.click("#adDone", timeout=6000)
            page.wait_for_timeout(400)
            assert "금전운" in page.text_content("#sheetTitle")
            page.screenshot(path=f"{OUT}/jae.png")
            page.click("#sheetClose")
            page.wait_for_timeout(300)
        step("광고→금전운 부적", jae)

        def calendar():
            page.click('.tab[data-screen="calendar"]')
            page.wait_for_selector("#screen-calendar.active")
            page.wait_for_timeout(500)
            page.locator("#calGrid .day[data-day]").nth(11).click()
            page.wait_for_timeout(400)
            assert "왜 이 날인가" in page.text_content("#calDetail")
            page.locator("#btnCalWhy").scroll_into_view_if_needed()
            page.click("#btnCalWhy")
            page.wait_for_selector("#sheet.open")
            page.screenshot(path=f"{OUT}/cal-why.png")
            page.click("#sheetClose")
            page.wait_for_timeout(300)
            page.screenshot(path=f"{OUT}/calendar-detail.png")
        step("달력·길일 근거", calendar)

        def radar():
            page.click('.tab[data-screen="radar"]')
            page.wait_for_selector("#screen-radar.active")
            page.wait_for_timeout(1200)
            assert "같은 업종" in page.text_content("#radarBody")
            # 상세는 기본 접힘 — 심화 버튼이 보이지 않아야 한다
            assert not page.locator('[data-deep="comp"]').is_visible(), "심화 버튼이 기본으로 보임"
            assert page.locator("#acc-comp-body").is_hidden(), "같은 업종 상세가 기본으로 펼쳐짐"
            page.screenshot(path=f"{OUT}/radar-collapsed.png")
            # 눌러서 바로 펼쳐지는지
            page.click("#radarBody [data-acc-toggle=\"comp\"]")
            page.wait_for_timeout(300)
            assert page.locator("#acc-comp-body").is_visible(), "같은 업종 상세가 펼쳐지지 않음"
            assert page.get_attribute("#radarBody [data-acc-toggle=\"comp\"]", "aria-expanded") == "true"
            page.click("#radarBody [data-acc-toggle=\"comp\"]")
            page.wait_for_timeout(250)
            assert page.locator("#acc-comp-body").is_hidden(), "같은 업종 상세가 다시 접히지 않음"
            page.screenshot(path=f"{OUT}/radar-accordion.png")
            page.click("#radarBody [data-acc-toggle=\"deep\"]")
            page.wait_for_timeout(350)
            page.locator('[data-deep="comp"]').scroll_into_view_if_needed()
            page.click('[data-deep="comp"]')
            page.wait_for_selector("#adModal.open", timeout=3000)
            page.click("#adDone", timeout=6000)
            page.wait_for_timeout(600)
            assert page.locator("#deepDetail").text_content().strip() != ""
            page.screenshot(path=f"{OUT}/radar-deep-open.png")
        step("레이더·접기/펼치기·심화", radar)

        def planner():
            page.click('.tab[data-screen="planner"]')
            page.wait_for_selector("#screen-planner.active")
            assert page.locator("#pl-biz-detail").is_hidden(), "단계 설명이 기본으로 펼쳐짐"
            page.screenshot(path=f"{OUT}/planner-collapsed.png")
            page.click("#plannerBody [data-pl-toggle=\"biz\"]")
            page.wait_for_timeout(300)
            assert page.locator("#pl-biz-detail").is_visible(), "단계 설명이 펼쳐지지 않음"
            page.click("#plannerBody [data-pl-toggle=\"biz\"]")
            page.wait_for_timeout(250)
            assert page.locator("#pl-biz-detail").is_hidden(), "단계 설명이 다시 접히지 않음"
            page.locator(".pl-todo input").first.check()
            page.wait_for_timeout(400)
            assert "1/21" in page.text_content("#plannerBody")
        step("개업 체크 진행·설명 접기", planner)

        def my():
            page.click('.tab[data-screen="my"]')
            page.wait_for_selector("#screen-my.active")
            page.click("#btnMyEdit")
            page.wait_for_selector("#screen-setup.active")
            assert page.input_value("#st-dong") == "청당동"
        step("내 정보→수정", my)

        def menu_bell():
            page.goto(base + "/?x=1", wait_until="load")
            page.wait_for_timeout(900)
            page.click("#btnMenu")
            page.wait_for_selector("#sheet.open")
            assert "사장님 장사운" in page.text_content("#sheetTitle")
            page.click("#sheetClose")
            page.wait_for_timeout(200)
            page.click("#btnBell")
            page.wait_for_selector("#sheet.open")
            assert "알림" in page.text_content("#sheetTitle")
            page.click("#sheetClose")
            page.wait_for_timeout(500)
        step("메뉴·알림 시트", menu_bell)

        def share_sheet():
            page.click("#btnSaveAmuletTop", force=True)
            page.wait_for_selector("#sheet.open")
            assert "저장" in page.text_content("#sheetTitle")
            page.screenshot(path=f"{OUT}/share-sheet.png")
            page.click("#sheetClose")
            page.wait_for_timeout(400)
        step("부적 저장/공유 시트", share_sheet)

        # 다크모드 에뮬레이션 — 배경 안 뒤집히는지
        def dark():
            page.emulate_media(color_scheme="dark")
            page.reload(wait_until="load")
            page.wait_for_timeout(800)
            bg = page.evaluate("getComputedStyle(document.body).backgroundColor")
            assert bg == "rgb(251, 247, 239)", bg
            page.screenshot(path=f"{OUT}/dark-home.png")
        step("다크모드 방어", dark)
        b.close()
    srv.shutdown()

    with open(f"{OUT}/result.json", "w") as f:
        json.dump({"steps": steps, "console_errors": errors}, f, ensure_ascii=False, indent=1)
    fails = [s for s in steps if s[1] == "FAIL"]
    print(f"\n{len(steps)-len(fails)}/{len(steps)} passed, console errors: {len(errors)}")
    for e in errors[:10]:
        print(" ", e)
    sys.exit(1 if fails or errors else 0)


if __name__ == "__main__":
    main()
