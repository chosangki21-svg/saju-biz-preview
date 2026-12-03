#!/usr/bin/env python3
"""B5 라이브 최종 점검 보조 — 화면별 최소 글자 크기·잘림·탭 크기, 부적 날짜별 변화."""
import datetime
import json
import os
from playwright.sync_api import sync_playwright

LIVE = "https://chosangki21-svg.github.io/saju-biz-preview/"
OUT = os.environ.get("SHOT_DIR", "/workspace/handoffs/🏮-장사운-b5-라이브-최종-점검/shots/final")
EXE = "/workspace/.runtime/chrome-headless-shell-linux64/chrome-headless-shell"

TYPO = """
() => {
  const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const out = [];
  const root = document.querySelector('.screen.active');
  if (!root) return null;
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const seen = [];
  while (walk.nextNode()) {
    const n = walk.currentNode;
    const t = n.textContent.trim();
    if (!t) continue;
    const el = n.parentElement;
    if (!el || !vis(el)) continue;
    const cs = getComputedStyle(el);
    const px = parseFloat(cs.fontSize);
    seen.push({ px, text: t.slice(0, 40), color: cs.color, w: cs.fontWeight });
  }
  const sizes = seen.map(x => x.px).sort((a, b) => a - b);
  // 잘린 텍스트 탐지
  const clipped = [];
  root.querySelectorAll('*').forEach(el => {
    if (!vis(el) || !el.childElementCount === 0) return;
    const cs = getComputedStyle(el);
    if (cs.overflow === 'visible') return;
    if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) {
      clipped.push({ tag: el.tagName, cls: String(el.className).slice(0, 50), sw: el.scrollWidth, cw: el.clientWidth, text: el.innerText.slice(0, 50) });
    }
  });
  // 탭 크기
  const small = [];
  root.querySelectorAll('button, a, label.pl-todo, input[type=checkbox]').forEach(el => {
    if (!vis(el)) return;
    const r = el.getBoundingClientRect();
    if (r.height < 40) small.push({ tag: el.tagName, cls: String(el.className).slice(0, 40), h: Math.round(r.height), w: Math.round(r.width), text: (el.innerText || '').trim().slice(0, 30) });
  });
  return { count: seen.length, minPx: sizes[0], p10: sizes[Math.floor(sizes.length * 0.1)], median: sizes[Math.floor(sizes.length / 2)],
           smallest: seen.sort((a, b) => a.px - b.px).slice(0, 8), clipped: clipped.slice(0, 10), smallTaps: small.slice(0, 10) };
}
"""


def main():
    os.makedirs(OUT, exist_ok=True)
    os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.chromelibs/usr/lib/x86_64-linux-gnu")
    res = {"typo": {}, "amulet_days": {}, "deep": {}}
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=EXE if os.path.exists(EXE) else None)
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                            locale="ko-KR", timezone_id="Asia/Seoul")
        ctx.clock.install(time=datetime.datetime(2026, 12, 3, 15, 55, 0))
        page = ctx.new_page()
        errs = []
        page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
        page.goto(LIVE, wait_until="load")
        page.wait_for_timeout(1000)
        page.click("#btnIntroStart")
        page.wait_for_timeout(600)
        page.click('#bizQuick [data-biz="cafe"]')
        page.wait_for_timeout(400)
        res["typo"]["home"] = page.evaluate(TYPO)

        for scr in ("calendar", "radar", "planner", "my"):
            page.click(f".tab[data-screen='{scr}']")
            page.wait_for_timeout(1800 if scr == "radar" else 500)
            res["typo"][scr] = page.evaluate(TYPO)

        # 상세 분석 화면
        page.click(".tab[data-screen='home']")
        page.wait_for_timeout(400)
        page.click("#btnMore")
        page.wait_for_timeout(800)
        res["typo"]["analysis"] = page.evaluate(TYPO)
        page.screenshot(path=f"{OUT}/21-analysis.png", full_page=False)

        # 공유 시트(오늘 부적 저장)
        page.goto(LIVE, wait_until="load")
        page.wait_for_timeout(900)
        if page.is_visible("#btnIntroStart"):
            page.click("#btnIntroStart")
            page.wait_for_timeout(500)
        page.click(".tab[data-screen='home']")
        page.wait_for_timeout(400)
        page.click("#btnSaveAmuletTop", force=True)
        page.wait_for_timeout(600)
        res["typo"]["sheet"] = page.evaluate(TYPO)
        page.screenshot(path=f"{OUT}/22-share-sheet.png")
        page.click("#sheetClose")
        page.wait_for_timeout(300)

        # 레이더 심화(광고 데모) → 상세
        page.click(".tab[data-screen='radar']")
        page.wait_for_timeout(2500)
        try:
            page.fill("#rd-sigungu", "천안시 동남구")
            page.fill("#rd-dong", "청당동")
            page.click("#rd-save")
            page.wait_for_timeout(9000)
        except Exception:
            pass
        tog = page.query_selector("[data-acc-toggle='deep']")
        if tog:
            tog.click()
            page.wait_for_timeout(400)
        deep = page.query_selector("[data-deep='comp']")
        if deep:
            deep.scroll_into_view_if_needed()
            deep.click()
            page.wait_for_timeout(500)
            for i in range(6):
                if page.is_visible("#adDone") and not page.is_disabled("#adDone"):
                    break
                page.wait_for_timeout(700)
            if page.is_visible("#adDone"):
                page.click("#adDone")
                page.wait_for_timeout(1800)
            res["deep"]["comp"] = page.evaluate("() => { const d = document.querySelector('#deepDetail'); return d ? d.innerText.slice(0, 1200) : null; }")
            page.screenshot(path=f"{OUT}/23-radar-deep.png", full_page=True)
        ctx.close()

        # 날짜별 부적 (12월 1~14일)
        days = {}
        for dd in range(1, 15):
            c = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1,
                              locale="ko-KR", timezone_id="Asia/Seoul")
            c.clock.install(time=datetime.datetime(2026, 12, dd, 9, 0, 0))
            p = c.new_page()
            p.goto(LIVE, wait_until="load")
            p.wait_for_timeout(500)
            p.click("#btnIntroStart")
            p.wait_for_timeout(350)
            days[f"12-{dd:02d}"] = {
                "title": p.eval_on_selector("#amuletT1", "e => e.textContent") + p.eval_on_selector("#amuletT2", "e => e.textContent"),
                "sub": p.eval_on_selector("#amuletSubA", "e => e.textContent") + " " + p.eval_on_selector("#amuletSubB", "e => e.textContent"),
                "seal": p.eval_on_selector("#amuletSealA", "e => e.textContent") + p.eval_on_selector("#amuletSealB", "e => e.textContent"),
                "score": p.eval_on_selector("#homeScores", "e => e.innerText.replace(/\\n/g,' ')"),
            }
            c.close()
        res["amulet_days"] = days
        b.close()
    res["console_errors"] = errs
    with open(f"{OUT}/result2.json", "w") as f:
        json.dump(res, f, ensure_ascii=False, indent=1, default=str)
    print(json.dumps({"typo": {k: {kk: vv for kk, vv in v.items() if kk in ('count', 'minPx', 'p10', 'median')} if v else None for k, v in res['typo'].items()},
                      "amulet_days": days,
                      "deep": res["deep"], "errs": errs[:5]}, ensure_ascii=False, indent=1, default=str))


if __name__ == "__main__":
    main()
