#!/usr/bin/env python3
"""B5 라이브(GitHub Pages) 확인: 390x844 화면 캡처 + 무입력 직행 + 콘솔 에러."""
import datetime
import json
import os
from playwright.sync_api import sync_playwright

LIVE = "https://chosangki21-svg.github.io/saju-biz-preview/"
OUT = os.environ.get("SHOT_DIR", "/workspace/saju-shots/b5-live")
EXE = os.environ.get("CHROME_BIN") or "/workspace/.runtime/chrome-headless-shell-linux64/chrome-headless-shell"
BUST = os.environ.get("BUST", "")


def norm(s):
    return " ".join((s or "").split())


def main():
    os.makedirs(OUT, exist_ok=True)
    os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.chromelibs/usr/lib/x86_64-linux-gnu")
    errors, out = [], {}
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=EXE if os.path.exists(EXE) else None)
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                            locale="ko-KR", timezone_id="Asia/Seoul")
        page = ctx.new_page()
        page.on("console", lambda m: errors.append(f"[{m.type}] {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(f"[pageerror] {e}"))
        q = ("?" + BUST) if BUST else ""

        page.goto(LIVE + q, wait_until="load")
        page.wait_for_timeout(1500)
        out["intro_title"] = norm(page.text_content("#screen-intro h1"))
        out["intro_cta"] = norm(page.text_content("#btnIntroStart"))
        out["intro_amulet"] = norm(page.text_content("#iaT1") + page.text_content("#iaT2"))
        page.screenshot(path=f"{OUT}/01-intro.png")

        page.click("#btnIntroStart")
        page.wait_for_timeout(700)
        out["home_screen"] = page.eval_on_selector(".screen.active", "el => el.id")
        out["setup_shown"] = page.eval_on_selector("#screen-setup", "el => el.classList.contains('active')")
        out["mode_note"] = norm(page.text_content("#modeNote"))
        out["amulet"] = norm(page.text_content("#amuletT1") + page.text_content("#amuletT2"))
        out["seal"] = page.text_content("#amuletSealA") + page.text_content("#amuletSealB")
        out["check"] = norm(page.text_content("#checkCard .check-txt"))
        page.screenshot(path=f"{OUT}/02-home-guest.png")

        page.click('#bizQuick [data-biz="cafe"]')
        page.wait_for_timeout(500)
        out["cafe_check"] = norm(page.text_content("#checkCard .check-txt"))
        page.screenshot(path=f"{OUT}/03-home-cafe.png")

        page.click('.tab[data-screen="radar"]')
        page.wait_for_timeout(600)
        out["radar_prompt"] = page.is_visible("#rd-sigungu")
        page.fill("#rd-sigungu", "천안시 동남구")
        page.fill("#rd-dong", "청당동")
        page.screenshot(path=f"{OUT}/04-radar-prompt.png")
        page.click("#rd-save")
        page.wait_for_timeout(3000)
        out["radar_open"] = norm(page.text_content("#radarBody"))[:120]
        page.screenshot(path=f"{OUT}/05-radar-open.png")

        page.goto(LIVE + "?d=2026-12-02&b=cafe&t=88&m=90&c=86&g=84&a=guests&v=1", wait_until="load")
        page.wait_for_timeout(1500)
        out["share_screen"] = page.eval_on_selector(".screen.active", "el => el.id")
        out["share_banner"] = norm(page.text_content("#shareBanner"))
        page.screenshot(path=f"{OUT}/06-share-home.png")
        page.click("#btnOpenShared")
        page.wait_for_timeout(500)
        out["shared_card_amulet"] = norm(page.text_content("#sharedAmuletSvg #amuletT1X") + page.text_content("#sharedAmuletSvg #amuletT2X"))
        page.screenshot(path=f"{OUT}/07-shared-card.png")

        # 날짜가 바뀌면 카드가 바뀌는지 (내일 시각으로)
        ctx2 = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                             locale="ko-KR", timezone_id="Asia/Seoul")
        p2 = ctx2.new_page()
        p2.on("console", lambda m: errors.append(f"[next][{m.type}] {m.text}") if m.type == "error" else None)
        p2.on("pageerror", lambda e: errors.append(f"[next][pageerror] {e}"))
        p2.clock.install(time=datetime.datetime(2026, 12, 3, 9, 0, 0))
        p2.goto(LIVE + q, wait_until="load")
        p2.wait_for_timeout(1200)
        p2.click("#btnIntroStart")
        p2.wait_for_timeout(500)
        out["next_day_amulet"] = norm(p2.text_content("#amuletT1") + " " + p2.text_content("#amuletT2"))
        p2.screenshot(path=f"{OUT}/08-next-day.png")
        ctx2.close()

        b.close()
    out["console_errors"] = errors
    print(json.dumps(out, ensure_ascii=False, indent=1))
    with open(f"{OUT}/result.json", "w") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
