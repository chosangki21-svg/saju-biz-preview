#!/usr/bin/env python3
"""이름 변경('부자되는 사장님 운세') 로컬 점검 — 390x844에서 제목 한 줄 여부·잘림·콘솔 에러.

사용: python3 tests/name_check_local.py [base_url] [out_dir]
"""
import os
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/workspace/handoffs/💰-장사운-웹-이름-부자되는-사장님-운세-로-변경-및-배포/shots/local"
EXE = os.environ.get("CHROME_BIN") or "/workspace/.runtime/chrome-headless-shell-linux64/chrome-headless-shell"

MEASURE = """(sel) => {
  const el = document.querySelector(sel);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const lh = parseFloat(cs.lineHeight) || r.height;
  // 줄 수: 높이 / 줄높이 (소수 오차 반올림)
  const lines = Math.max(1, Math.round(r.height / lh));
  // 넘침: 내용 폭이 상자를 넘는지
  const overflow = el.scrollWidth > Math.ceil(r.width) + 1;
  return {text: el.textContent.trim(), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
          lines, overflow, scrollW: el.scrollWidth, font: cs.fontSize};
}"""


def main():
    os.makedirs(OUT, exist_ok=True)
    os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.chromelibs/usr/lib/x86_64-linux-gnu")
    errors = []
    res = {}
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=EXE if os.path.exists(EXE) else None)
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                            locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="light")
        p = ctx.new_page()
        p.on("console", lambda m: errors.append(f"[{m.type}] {m.text}") if m.type == "error" else None)
        p.on("pageerror", lambda e: errors.append(f"[pageerror] {e}"))

        p.goto(BASE + "/index.html?r=1", wait_until="load")
        p.wait_for_timeout(900)
        res["title"] = p.title()
        res["intro_kicker"] = p.evaluate(MEASURE, ".intro-kicker")
        res["intro_h1"] = p.evaluate(MEASURE, "#screen-intro h1")
        p.screenshot(path=f"{OUT}/01-intro.png")

        p.click("#btnIntroStart")
        p.wait_for_timeout(700)
        res["home_brand"] = p.evaluate(MEASURE, "#screen-home .title-block h1.brand-name")
        res["home_date"] = p.evaluate(MEASURE, "#homeDate")
        # 브랜드명이 좌우 버튼과 겹치지 않는지
        res["rects"] = p.evaluate("""() => {
          const g = s => { const e=document.querySelector(s); if(!e) return null; const r=e.getBoundingClientRect();
            return {l:+r.left.toFixed(1), r:+r.right.toFixed(1), t:+r.top.toFixed(1), b:+r.bottom.toFixed(1)}; };
          const h = g('#screen-home .title-block h1.brand-name');
          return {h1:h, menu:g('#btnMenu'), bell:g('#btnBell')};
        }""")
        p.screenshot(path=f"{OUT}/02-home.png")

        # 받은 부적 화면
        p.evaluate("() => { document.querySelectorAll('.screen').forEach(s => s.classList.remove('active')); document.getElementById('screen-shared').classList.add('active'); }")
        p.wait_for_timeout(400)
        res["shared_h1"] = p.evaluate(MEASURE, "#screen-shared h1")
        p.screenshot(path=f"{OUT}/03-shared.png")

        # 내 정보 화면 고지 문구
        p.evaluate("() => { document.querySelectorAll('.screen').forEach(s => s.classList.remove('active')); document.getElementById('screen-my').classList.add('active'); }")
        p.wait_for_timeout(500)

        # 개인정보처리방침
        p.goto(BASE + "/privacy.html", wait_until="load")
        p.wait_for_timeout(400)
        res["privacy_title"] = p.title()
        res["privacy_h1"] = p.evaluate(MEASURE, "h1")
        p.screenshot(path=f"{OUT}/04-privacy.png")

        b.close()

    res["console_errors"] = errors
    print("\n".join(f"- {k}: {v}" for k, v in res.items()))


if __name__ == "__main__":
    main()
