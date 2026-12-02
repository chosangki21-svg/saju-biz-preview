#!/usr/bin/env python3
"""B5 E2E (390x844, 로컬): 무입력 직행·업종 1탭·공유 링크·점진 입력·부적 변화·PNG·콘솔 에러.

시나리오
 ① 첫 화면 → [오늘 부적 바로 보기] → 입력 폼 없이 부적 + 가게 체크
 ② 업종 1탭 전환 (새로고침 후에도 유지)
 ③ 카톡 공유 링크(?share=1, ?d=&b=&t=...) → 폼 없이 부적
 ④ '내 생일 맞춤 풀이'·'동네 레이더 동네 선택' 점진 입력
 ⑤ 콘솔 에러 0건
 ⑥ 부적이 날짜마다 바뀌는지 (7일), 같은 날은 그대로인지
 ⑦ PNG 저장에 그날 부적이 들어가는지
"""
import datetime
import json
import os
import sys
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = os.environ.get("SHOT_DIR", "/workspace/saju-shots/b5")
EXE = os.environ.get("CHROME_BIN") or "/workspace/.runtime/chrome-headless-shell-linux64/chrome-headless-shell"
PORT = int(os.environ.get("PORT", "8856"))


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def log_message(self, *a):
        pass


def norm(s):
    return " ".join((s or "").split())


def main():
    os.makedirs(OUT, exist_ok=True)
    os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.chromelibs/usr/lib/x86_64-linux-gnu")
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}"
    errors, out = [], {}

    def new_ctx(b, tz="Asia/Seoul"):
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                            locale="ko-KR", timezone_id=tz)
        return ctx

    def watch(page, tag):
        page.on("console", lambda m: errors.append(f"[{tag}][{m.type}] {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(f"[{tag}][pageerror] {e}"))

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=EXE if os.path.exists(EXE) else None)

        # ---------- 1) 첫 화면 → 부적 직행 ----------
        ctx = new_ctx(b)
        page = ctx.new_page(); watch(page, "home")
        page.goto(base + "/", wait_until="load"); page.wait_for_timeout(700)
        out["1_intro_title"] = norm(page.text_content("#screen-intro h1"))
        out["1_intro_cta"] = norm(page.text_content("#btnIntroStart"))
        page.screenshot(path=f"{OUT}/01-intro.png")

        page.click("#btnIntroStart"); page.wait_for_timeout(500)
        out["1_screen"] = page.eval_on_selector(".screen.active", "el => el.id")
        out["1_setup_shown"] = page.eval_on_selector("#screen-setup", "el => el.classList.contains('active')")
        out["1_tabbar"] = page.eval_on_selector("#tabbar", "el => el.classList.contains('show')")
        out["1_mode_note"] = norm(page.text_content("#modeNote"))
        out["1_check"] = norm(page.text_content("#checkCard .check-txt"))
        out["1_amulet"] = norm(page.text_content("#amuletT1") + page.text_content("#amuletT2"))
        out["1_birth_cta"] = norm(page.text_content("#birthCta"))
        page.screenshot(path=f"{OUT}/02-home-guest.png")

        # ---------- 2) 업종 1탭 ----------
        out["2_checks"] = {}
        for biz in ("food", "cafe", "retail", "factory", "beauty", "online"):
            page.click(f'#bizQuick [data-biz="{biz}"]'); page.wait_for_timeout(250)
            out["2_checks"][biz] = norm(page.text_content("#checkCard .check-txt"))
        out["2_pressed"] = page.eval_on_selector('#bizQuick [data-biz="online"]', "el => el.getAttribute('aria-pressed')")
        out["2_ribbon"] = norm(page.text_content("#homeRibbon"))
        page.screenshot(path=f"{OUT}/03-home-cafe.png")
        page.reload(wait_until="load"); page.wait_for_timeout(900)
        out["2_kept_after_reload"] = norm(page.text_content("#homeRibbon"))
        out["2_kept_check"] = norm(page.text_content("#checkCard .check-txt"))
        ctx.close()

        # ---------- 3) 공유 링크 ----------
        ctx = new_ctx(b)
        page = ctx.new_page(); watch(page, "share")
        page.goto(base + "/?share=1", wait_until="load"); page.wait_for_timeout(700)
        out["3_share1_screen"] = page.eval_on_selector(".screen.active", "el => el.id")
        page.goto(base + "/?d=2026-12-02&b=cafe&t=88&m=90&c=86&g=84&a=guests&v=1", wait_until="load")
        page.wait_for_timeout(700)
        out["3_shared_screen"] = page.eval_on_selector(".screen.active", "el => el.id")
        out["3_banner"] = norm(page.text_content("#shareBanner"))
        out["3_biz_applied"] = norm(page.text_content("#homeRibbon"))
        page.screenshot(path=f"{OUT}/04-share-home.png")
        page.click("#btnOpenShared"); page.wait_for_timeout(400)
        out["3_card_screen"] = page.eval_on_selector(".screen.active", "el => el.id")
        out["3_card_amulet"] = norm(page.text_content("#sharedAmuletSvg #amuletT1X") + page.text_content("#sharedAmuletSvg #amuletT2X"))
        page.screenshot(path=f"{OUT}/05-shared-card.png")
        page.click("#btnSharedStart"); page.wait_for_timeout(400)
        out["3_back_screen"] = page.eval_on_selector(".screen.active", "el => el.id")

        # 업종을 고르지 않은 공통 부적 링크(b가 빈 값)
        page.goto(base + "/?d=2026-12-02&b=&t=70&m=70&c=70&g=70&a=calm&v=1", wait_until="load")
        page.wait_for_timeout(700)
        out["3_common_link_screen"] = page.eval_on_selector(".screen.active", "el => el.id")
        out["3_common_link_banner"] = norm(page.text_content("#shareBanner"))
        ctx.close()

        # ---------- 4) 점진 입력: 동네 → 생일 ----------
        ctx = new_ctx(b)
        page = ctx.new_page(); watch(page, "progressive")
        page.goto(base + "/", wait_until="load"); page.wait_for_timeout(600)
        page.click("#btnIntroStart"); page.wait_for_timeout(400)
        page.click('.tab[data-screen="radar"]'); page.wait_for_timeout(400)
        out["4_radar_ask"] = norm(page.text_content("#radarBody"))[:70]
        out["4_region_form"] = page.is_visible("#rd-sigungu")
        page.fill("#rd-sigungu", "천안시 동남구")
        page.fill("#rd-dong", "청당동")
        page.screenshot(path=f"{OUT}/06-radar-prompt.png")
        page.click("#rd-save"); page.wait_for_timeout(1600)
        out["4_radar_open"] = norm(page.text_content("#radarBody"))[:120]
        page.screenshot(path=f"{OUT}/07-radar-open.png")
        page.click('.tab[data-screen="home"]'); page.wait_for_timeout(400)
        page.click("#birthCta [data-birth-open]"); page.wait_for_timeout(300)
        out["4_birth_sheet"] = page.is_visible("#bs-birth")
        page.fill("#bs-birth", "1982-01-02")
        page.screenshot(path=f"{OUT}/08-birth-sheet.png")
        page.click("#bs-save"); page.wait_for_timeout(500)
        out["4_sheet_closed"] = page.eval_on_selector("#sheet", "el => !el.classList.contains('open')")
        out["4_mode_personal"] = norm(page.text_content("#modeNote"))
        out["4_birth_cta_after"] = norm(page.text_content("#birthCta"))
        page.screenshot(path=f"{OUT}/09-home-personal.png")
        page.click('.tab[data-screen="my"]'); page.wait_for_timeout(400)
        out["4_my"] = norm(page.text_content("#myBody"))[:200]
        ctx.close()

        # ---------- 4b) 생일 없는 달력 ----------
        ctx = new_ctx(b)
        page = ctx.new_page(); watch(page, "guestcal")
        page.goto(base + "/", wait_until="load"); page.wait_for_timeout(600)
        page.click("#btnIntroStart"); page.wait_for_timeout(400)
        page.click('.tab[data-screen="calendar"]'); page.wait_for_timeout(500)
        out["4b_cal_note"] = norm(page.text_content("#calNote"))
        out["4b_cal_days"] = page.eval_on_selector_all("#calGrid .day:not(.empty)", "els => els.length")
        page.screenshot(path=f"{OUT}/10-calendar-guest.png")
        ctx.close()

        # ---------- 6) 날짜별 부적 변화 ----------
        variants = []
        for day in range(1, 8):
            ctx = new_ctx(b)
            page = ctx.new_page(); watch(page, f"day{day}")
            page.clock.install(time=datetime.datetime(2026, 12, day, 9, 0, 0))
            page.goto(base + "/", wait_until="load"); page.wait_for_timeout(500)
            page.click("#btnIntroStart"); page.wait_for_timeout(400)
            variants.append({
                "date": f"2026-12-{day:02d}",
                "t": norm(page.text_content("#amuletT1") + " " + page.text_content("#amuletT2")),
                "seal": page.text_content("#amuletSealA") + page.text_content("#amuletSealB"),
                "sub": norm(page.text_content("#amuletSubA") + " " + page.text_content("#amuletSubB")),
                "color": page.eval_on_selector("#gRed stop", "el => el.getAttribute('stop-color')"),
                "band": norm(page.text_content("#homeRibbon"))
            })
            if day == 2:
                page.screenshot(path=f"{OUT}/11-day-1202.png")
            ctx.close()
        out["6_variants"] = variants
        out["6_distinct_titles"] = len({v["t"] for v in variants})
        out["6_distinct_colors"] = len({v["color"] for v in variants})

        # 같은 날 두 번 → 같은 부적
        ctx = new_ctx(b)
        page = ctx.new_page(); watch(page, "same-day")
        page.clock.install(time=datetime.datetime(2026, 12, 2, 9, 0, 0))
        page.goto(base + "/", wait_until="load"); page.wait_for_timeout(500)
        page.click("#btnIntroStart"); page.wait_for_timeout(300)
        a1 = norm(page.text_content("#amuletT1") + page.text_content("#amuletT2"))
        page.reload(wait_until="load"); page.wait_for_timeout(700)
        if page.is_visible("#btnIntroStart"):
            page.click("#btnIntroStart"); page.wait_for_timeout(300)
        a2 = norm(page.text_content("#amuletT1") + page.text_content("#amuletT2"))
        out["6_same_day_stable"] = (a1 == a2, a1, a2)

        # ---------- 7) PNG 저장 ----------
        try:
            if not page.is_visible("#btnPngMain"):
                page.click(".tab[data-screen=\"home\"]"); page.wait_for_timeout(300)
            page.locator("#btnPngMain").scroll_into_view_if_needed(); page.wait_for_timeout(200)
            with page.expect_download(timeout=20000) as dl:
                page.click("#btnPngMain")
            path = f"{OUT}/b5-amulet.png"
            dl.value.save_as(path)
            out["7_png"] = {"path": path, "bytes": os.path.getsize(path)}
        except Exception as e:
            out["7_png"] = {"error": str(e)}
        ctx.close()

        b.close()

    out["5_console_errors"] = errors
    print(json.dumps(out, ensure_ascii=False, indent=1))
    with open(f"{OUT}/result.json", "w") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
