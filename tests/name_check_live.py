#!/usr/bin/env python3
"""이름 변경 라이브 확인 — GitHub Pages 390x844에서 새 이름 반영·한 줄 제목·콘솔 에러 0.

사용: python3 tests/name_check_live.py <out_dir>
"""
import hashlib
import os
import sys
import time
import urllib.request
from playwright.sync_api import sync_playwright

LIVE = "https://chosangki21-svg.github.io/saju-biz-preview/"
OUT = sys.argv[1] if len(sys.argv) > 1 else "/workspace/handoffs/💰-장사운-웹-이름-부자되는-사장님-운세-로-변경-및-배포/shots"
EXE = os.environ.get("CHROME_BIN") or "/workspace/.runtime/chrome-headless-shell-linux64/chrome-headless-shell"

MEASURE = """(sel) => {
  const el = document.querySelector(sel);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const lh = parseFloat(cs.lineHeight) || r.height;
  return {text: el.textContent.trim(), w: +r.width.toFixed(1), h: +r.height.toFixed(1),
          lines: Math.max(1, Math.round(r.height / lh)), font: cs.fontSize,
          overflow: el.scrollWidth > Math.ceil(r.width) + 1};
}"""


def main():
    os.makedirs(OUT, exist_ok=True)
    os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.chromelibs/usr/lib/x86_64-linux-gnu")
    bust = str(int(time.time()))
    errors, res = [], {}

    # og.jpg가 새 파일인지 (로컬 파일과 바이트 비교)
    local = open("/workspace/saju-biz-preview/og.jpg", "rb").read()
    remote = urllib.request.urlopen(LIVE + "og.jpg?b=" + bust, timeout=30).read()
    res["og_same_as_commit"] = hashlib.sha256(local).hexdigest() == hashlib.sha256(remote).hexdigest()

    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=EXE if os.path.exists(EXE) else None)
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                            locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="light",
                            accept_downloads=True)
        p = ctx.new_page()
        p.on("console", lambda m: errors.append(f"[{m.type}] {m.text}") if m.type == "error" else None)
        p.on("pageerror", lambda e: errors.append(f"[pageerror] {e}"))
        p.on("requestfailed", lambda r: errors.append(f"[requestfailed] {r.url} {r.failure}"))

        p.goto(LIVE + "?r=" + bust, wait_until="load")
        p.wait_for_timeout(1500)
        res["title"] = p.title()
        res["intro_kicker"] = p.evaluate(MEASURE, ".intro-kicker")
        res["intro_kicker_text"] = p.inner_text(".intro-kicker")
        p.screenshot(path=f"{OUT}/01-intro-live-390x844.png")

        p.click("#btnIntroStart")
        p.wait_for_timeout(900)
        res["active_screen"] = p.eval_on_selector(".screen.active", "el => el.id")
        res["home_brand"] = p.evaluate(MEASURE, "#screen-home .title-block h1.brand-name")
        res["home_no_overlap"] = p.evaluate("""() => {
          const g = s => document.querySelector(s).getBoundingClientRect();
          const h = g('#screen-home .title-block h1.brand-name'), m = g('#btnMenu'), b = g('#btnBell');
          return {leftGap: +(h.left - m.right).toFixed(1), rightGap: +(b.left - h.right).toFixed(1)};
        }""")
        p.screenshot(path=f"{OUT}/02-home-live-390x844.png")

        # 부적 저장 이미지(PNG)에도 새 이름이 들어가는지 — 다운로드 파일로 확인
        p.click("#btnSaveAmuletTop")
        p.wait_for_timeout(700)
        with p.expect_download(timeout=45000) as dl:
            p.click("#sheetPng")
        d = dl.value
        png = f"{OUT}/03-amulet-png.png"
        d.save_as(png)
        res["png_name"] = d.suggested_filename
        res["png_path"] = png
        p.click("#sheetClose")
        p.wait_for_timeout(300)

        b.close()

    res["console_errors"] = errors
    print("\n".join(f"- {k}: {v}" for k, v in res.items()))


if __name__ == "__main__":
    main()
