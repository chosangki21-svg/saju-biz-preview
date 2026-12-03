#!/usr/bin/env python3
"""로컬(localhost:8000) 검증 — 수정분 확인용. 브라우저는 실브라우저(390x844)."""
import datetime
import json
import os
import threading
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.environ.get("SHOT_DIR", "/workspace/handoffs/🏮-장사운-b5-라이브-최종-점검/shots/local")
EXE = "/workspace/.runtime/chrome-headless-shell-linux64/chrome-headless-shell"


class Q(SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    h = partial(Q, directory=ROOT)
    srv = ThreadingHTTPServer(("127.0.0.1", 8000), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def main():
    os.makedirs(OUT, exist_ok=True)
    os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.chromelibs/usr/lib/x86_64-linux-gnu")
    srv = serve()
    out = {}
    errs = []
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=EXE if os.path.exists(EXE) else None)
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                            locale="ko-KR", timezone_id="Asia/Seoul")
        ctx.clock.install(time=datetime.datetime(2026, 12, 3, 15, 55, 0))
        p = ctx.new_page()
        p.on("console", lambda m: errs.append(f"[{m.type}] {m.text}") if m.type == "error" else None)
        p.on("pageerror", lambda e: errs.append(f"[pageerror] {e}"))
        p.goto("http://127.0.0.1:8000/index.html", wait_until="load")
        p.wait_for_timeout(700)
        p.click("#btnIntroStart")
        p.wait_for_timeout(500)

        # 1) 부적 저장 버튼이 흔들리지 않는지 — 3초 동안 좌표 변화
        box1 = p.eval_on_selector("#btnSaveAmuletTop", "e => { const r = e.getBoundingClientRect(); return [r.x, r.y]; }")
        p.wait_for_timeout(1500)
        box2 = p.eval_on_selector("#btnSaveAmuletTop", "e => { const r = e.getBoundingClientRect(); return [r.x, r.y]; }")
        out["save_btn_moved"] = [round(box2[0] - box1[0], 2), round(box2[1] - box1[1], 2)]
        # svg는 계속 흐르는지
        s1 = p.eval_on_selector("#amuletSvg", "e => e.getBoundingClientRect().y")
        p.wait_for_timeout(1200)
        s2 = p.eval_on_selector("#amuletSvg", "e => e.getBoundingClientRect().y")
        out["amulet_svg_float"] = round(s2 - s1, 2)
        p.click("#btnSaveAmuletTop")  # 안정성 확인(자동 대기)
        out["sheet_open"] = p.is_visible("#sheet.open")
        p.screenshot(path=f"{OUT}/01-sheet.png")
        p.click("#sheetClose")
        p.wait_for_timeout(300)

        # 2) 분석 화면 → 뒤로
        p.click("#btnMore")
        p.wait_for_timeout(500)
        out["analysis_cap"] = " ".join(p.inner_text("#anBody .hero .cap").split())
        out["analysis_badge_left"] = p.query_selector("#anBody .hero .badge") is not None
        out["analysis_back_visible"] = p.is_visible("#btnAnBack")
        p.screenshot(path=f"{OUT}/02-analysis.png")
        p.click("#btnAnBack")
        p.wait_for_timeout(400)
        out["after_analysis_back"] = p.eval_on_selector(".screen.active", "e => e.id")

        # 3) 정보 입력 → 뒤로(홈)
        p.click(".tab[data-screen='my']")
        p.wait_for_timeout(300)
        p.click("#btnMyEdit")
        p.wait_for_timeout(400)
        out["setup_back_visible"] = p.is_visible("#btnSetupBack")
        p.screenshot(path=f"{OUT}/03-setup-top.png")
        p.click("#btnSetupBack")
        p.wait_for_timeout(400)
        out["after_setup_back_from_my"] = p.eval_on_selector(".screen.active", "e => e.id")

        # 4) 인트로에서 정보 입력 → 뒤로(인트로)
        ctx2 = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                             locale="ko-KR", timezone_id="Asia/Seoul")
        ctx2.clock.install(time=datetime.datetime(2026, 12, 3, 15, 55, 0))
        p2 = ctx2.new_page()
        p2.on("console", lambda m: errs.append(f"[i2 {m.type}] {m.text}") if m.type == "error" else None)
        p2.goto("http://127.0.0.1:8000/index.html", wait_until="load")
        p2.wait_for_timeout(600)
        p2.click("#btnIntroBirth")
        p2.wait_for_timeout(400)
        out["intro_birth_opens_sheet"] = p2.is_visible("#sheet.open")

        # 5) window.JangsaBack 동작 — 시트 닫기 / 화면 되돌리기
        out["jangsa_back_closes_sheet"] = p2.evaluate("window.JangsaBack()")
        p2.wait_for_timeout(300)
        out["sheet_after_jangsaback"] = p2.is_visible("#sheet.open")
        p2.click("#btnIntroStart")
        p2.wait_for_timeout(400)
        p2.click("#btnMore")
        p2.wait_for_timeout(400)
        out["jangsa_back_from_analysis"] = p2.evaluate("window.JangsaBack()")
        p2.wait_for_timeout(300)
        out["screen_after_jangsaback"] = p2.eval_on_selector(".screen.active", "e => e.id")
        out["jangsa_back_on_home"] = p2.evaluate("window.JangsaBack()")

        # 6) 가로 스크롤 재확인(수정 후)
        out["overflow_analysis"] = p.evaluate("""() => {
          const vw = innerWidth; const bad = [];
          document.querySelectorAll('.screen.active *').forEach(el => { const r = el.getBoundingClientRect();
            if (r.width && (r.right > vw + 1 || r.left < -1)) bad.push([el.tagName, String(el.className).slice(0, 40)]); });
          return { doc: document.documentElement.scrollWidth, vw, bad: bad.slice(0, 6) };
        }""")
        ctx2.close()
        ctx.close()
        b.close()
    srv.shutdown()
    out["errors"] = errs
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
