#!/usr/bin/env python3
"""B5 라이브 최종 점검 — 390x844 실브라우저 전수 점검.

- 콘솔 에러 / pageerror / 요청 실패 / 4xx·5xx 수집
- 화면별 가로 스크롤(scrollWidth > innerWidth) 및 화면 밖으로 넘치는 요소 검사
- 첫 화면 무입력 → 부적 직행, 업종 1탭 전환, 날짜별 부적 변화, PNG 저장
- 생일·동네 점진 입력 → 맞춤 사주 / 공공데이터 레이더 실연동
- 체크리스트 아코디언, 달력, 내 정보
- 다크모드 강제 반전 여부
- 4060 노안 기준 본문 폰트 크기·대비 측정
"""
import datetime
import json
import os
import re
from playwright.sync_api import sync_playwright

LIVE = "https://chosangki21-svg.github.io/saju-biz-preview/"
OUT = os.environ.get("SHOT_DIR", "/workspace/handoffs/🏮-장사운-b5-라이브-최종-점검/shots/final")
BUST = os.environ.get("BUST", "")

CSS_MEASURE = """
() => {
  const px = (el) => el ? parseFloat(getComputedStyle(el).fontSize) : null;
  const rgb = (el) => el ? getComputedStyle(el).color : null;
  const bg = (el) => {
    let n = el;
    while (n && n !== document.documentElement) {
      const b = getComputedStyle(n).backgroundColor;
      if (b && b !== 'rgba(0, 0, 0, 0)' && b !== 'transparent') return b;
      n = n.parentElement;
    }
    return getComputedStyle(document.body).backgroundColor;
  };
  const pick = (sel) => {
    const el = document.querySelector(sel);
    if (!el || !el.offsetParent) return null;
    return { sel, text: (el.textContent || '').trim().slice(0, 60), px: px(el), color: rgb(el), bg: bg(el) };
  };
  return {
    html: { w: innerWidth, h: innerHeight, scrollW: document.documentElement.scrollWidth, bodyScrollW: document.body.scrollWidth },
    bodyBg: getComputedStyle(document.body).backgroundColor,
    bodyColor: getComputedStyle(document.body).color,
    sample: [
      pick('#checkCard .check-txt'),
      pick('#checkCard h4'),
      pick('.mode-note .mn-t'),
      pick('#homeScores .sc-k'),
      pick('.oneline p'),
      pick('#radarBody .r-sub'),
      pick('#radarBody .r-src'),
      pick('#radarBody .rh-k'),
      pick('#plannerBody .pl-todo span'),
      pick('#plannerBody .pl-tip'),
      pick('#screen-home .bqz-note'),
      pick('#tabbar .tab-lbl')
    ].filter(Boolean)
  };
}
"""

OVERFLOW = """
() => {
  const vw = innerWidth;
  const out = [];
  document.querySelectorAll('.screen.active *').forEach(el => {
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return;
    if (r.right > vw + 1 || r.left < -1) {
      out.push({ tag: el.tagName, cls: el.className && el.className.toString().slice(0, 60), right: Math.round(r.right), left: Math.round(r.left), w: Math.round(r.width) });
    }
  });
  return { docScroll: document.documentElement.scrollWidth, vw, offenders: out.slice(0, 12) };
}
"""

TEXTS = """
() => {
  const t = {};
  document.querySelectorAll('.screen').forEach(s => { if (s.offsetParent) t[s.id] = s.innerText; });
  const ov = document.querySelector('#sheet');
  if (ov && ov.classList.contains('open')) t['__sheet'] = document.querySelector('#sheetBody').innerText;
  return t;
}
"""

BAD_WORDS = ["되요", "됬", "몇일", "어떻해", "할께", "왠만", "역활", "금새", "오랫만",
             "undefined", "NaN", "null", "[[", "]]", "{{", "}}", "&amp;", "&lt;", "  "]


def norm(s):
    return " ".join((s or "").split())


def contrast(c1, c2):
    def lum(c):
        m = re.findall(r"[\d.]+", c)
        if len(m) < 3:
            return None
        r, g, b = [float(x) / 255 for x in m[:3]]
        f = lambda v: v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
    l1, l2 = lum(c1), lum(c2)
    if l1 is None or l2 is None:
        return None
    a, b = max(l1, l2), min(l1, l2)
    return round((a + 0.05) / (b + 0.05), 2)


def main():
    os.makedirs(OUT, exist_ok=True)
    log = {"console": [], "pageerrors": [], "failed_requests": [], "http_errors": [], "expect": {}, "measure": {}, "overflow": {}, "texts": {}, "downloads": []}

    def attach(page, tag=""):
        page.on("console", lambda m: log["console"].append(f"{tag}[{m.type}] {m.text}") if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: log["pageerrors"].append(f"{tag}{e}"))
        page.on("requestfailed", lambda r: log["failed_requests"].append(f"{tag}{r.method} {r.url[:140]} :: {r.failure}"))
        page.on("response", lambda r: log["http_errors"].append(f"{tag}{r.status} {r.url[:140]}") if r.status >= 400 else None)
        page.on("download", lambda d: log["downloads"].append({"name": d.suggested_filename, "path": d.path() if hasattr(d, "path") else None}))

    def wait_live(page, timeout=30000):
        """레이더: 예시/로딩이 끝나고 실데이터 문구가 뜰 때까지."""
        try:
            page.wait_for_function(
                "() => { const t = document.querySelector('#radarBody') ? document.querySelector('#radarBody').innerText : '';"
                " return /공공데이터 기준|예시 숫자|실데이터/.test(t); }", timeout=timeout)
        except Exception as e:  # noqa
            log["expect"]["radar_wait"] = f"timeout: {e}"

    os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.chromelibs/usr/lib/x86_64-linux-gnu")
    exe = "/workspace/.runtime/chrome-headless-shell-linux64/chrome-headless-shell"
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=exe if os.path.exists(exe) else None)

        # ---------- 1) 오늘 (2026-12-03) ----------
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                            locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="light")
        ctx.clock.install(time=datetime.datetime(2026, 12, 3, 15, 55, 0))
        page = ctx.new_page()
        attach(page)
        q = ("?" + BUST) if BUST else ""
        page.goto(LIVE + q, wait_until="load")
        page.wait_for_timeout(1200)

        log["expect"]["intro_h1"] = norm(page.text_content("#screen-intro h1"))
        log["expect"]["intro_cta_visible"] = page.is_visible("#btnIntroStart")
        box = page.eval_on_selector("#btnIntroStart", "el => { const r = el.getBoundingClientRect(); return {top:r.top,bottom:r.bottom}; }")
        log["expect"]["intro_cta_in_fold"] = box["bottom"] <= 844
        log["measure"]["intro"] = page.evaluate(CSS_MEASURE)
        log["overflow"]["intro"] = page.evaluate(OVERFLOW)
        page.screenshot(path=f"{OUT}/01-intro.png", full_page=True)

        # 무입력 직행
        page.click("#btnIntroStart")
        page.wait_for_timeout(800)
        log["expect"]["first_tap_screen"] = page.eval_on_selector(".screen.active", "el => el.id")
        log["expect"]["setup_shown_on_first_tap"] = page.eval_on_selector("#screen-setup", "el => el.classList.contains('active')")
        log["expect"]["amulet"] = norm(page.text_content("#amuletT1") + " " + page.text_content("#amuletT2"))
        log["expect"]["seal"] = page.text_content("#amuletSealA") + page.text_content("#amuletSealB")
        log["expect"]["date"] = norm(page.text_content("#homeDate"))
        log["expect"]["check_text"] = norm(page.text_content("#checkCard .check-txt"))
        log["measure"]["home_guest"] = page.evaluate(CSS_MEASURE)
        log["overflow"]["home_guest"] = page.evaluate(OVERFLOW)
        page.screenshot(path=f"{OUT}/02-home-guest.png", full_page=True)

        # 업종 1탭 전환
        before = norm(page.text_content("#checkCard .check-txt"))
        page.click('#bizQuick [data-biz="cafe"]')
        page.wait_for_timeout(500)
        after = norm(page.text_content("#checkCard .check-txt"))
        log["expect"]["biz_onetap_changed"] = before != after
        log["expect"]["biz_onetap_text"] = after
        log["expect"]["biz_onetap_toast"] = norm(page.text_content("#toast"))
        page.screenshot(path=f"{OUT}/03-home-cafe.png", full_page=True)

        # 하단 여백(탭바에 가리는지)
        page.evaluate("window.scrollTo(0, document.body.scrollHeight)")
        page.wait_for_timeout(400)
        bottom = page.evaluate("""() => {
          const last = document.querySelector('#screen-home .home-main .btn-ghost:last-of-type');
          const tb = document.querySelector('#tabbar');
          const lr = last.getBoundingClientRect(), tr = tb.getBoundingClientRect();
          return { lastBottom: Math.round(lr.bottom), tabTop: Math.round(tr.top), overlap: lr.bottom > tr.top + 1 };
        }""")
        log["expect"]["bottom_overlap"] = bottom
        page.screenshot(path=f"{OUT}/04-home-bottom.png")

        # PNG 저장
        try:
            with page.expect_download(timeout=15000) as dl:
                page.click("#btnPngMain")
            d = dl.value
            p = str(d.path()) if d.path() else None
            log["downloads"].append({"name": d.suggested_filename, "path": p, "size": os.path.getsize(p) if p else None})
            try:
                from PIL import Image
                with Image.open(p) as im:
                    log["downloads"][-1]["dims"] = im.size
            except Exception as e:
                log["downloads"][-1]["dims_error"] = str(e)
        except Exception as e:
            log["expect"]["png_download"] = f"FAILED: {e}"

        log["texts"]["home_guest"] = page.evaluate(TEXTS)

        # ---------- 2) 내일 날짜로 부적이 바뀌는지 ----------
        ctx2 = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                             locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="light")
        ctx2.clock.install(time=datetime.datetime(2026, 12, 4, 9, 0, 0))
        p2 = ctx2.new_page()
        attach(p2, "[next]")
        p2.goto(LIVE + q, wait_until="load")
        p2.wait_for_timeout(1000)
        p2.click("#btnIntroStart")
        p2.wait_for_timeout(600)
        log["expect"]["next_day_amulet"] = norm(p2.text_content("#amuletT1") + " " + p2.text_content("#amuletT2"))
        log["expect"]["next_day_seal"] = p2.text_content("#amuletSealA") + p2.text_content("#amuletSealB")
        log["expect"]["next_day_date"] = norm(p2.text_content("#homeDate"))
        p2.screenshot(path=f"{OUT}/05-next-day.png")
        # 이틀 뒤
        ctx2.close()
        ctx3 = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                             locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="light")
        ctx3.clock.install(time=datetime.datetime(2026, 12, 12, 9, 0, 0))
        p3 = ctx3.new_page()
        attach(p3, "[d12]")
        p3.goto(LIVE + q, wait_until="load")
        p3.wait_for_timeout(1000)
        p3.click("#btnIntroStart")
        p3.wait_for_timeout(600)
        log["expect"]["d12_amulet"] = norm(p3.text_content("#amuletT1") + " " + p3.text_content("#amuletT2"))
        log["expect"]["d12_seal"] = p3.text_content("#amuletSealA") + p3.text_content("#amuletSealB")
        p3.screenshot(path=f"{OUT}/06-d12.png")
        ctx3.close()

        # ---------- 3) 생일·동네 점진 입력 ----------
        page.click(".tab[data-screen='my']")
        page.wait_for_timeout(400)
        page.evaluate("window.scrollTo(0,0)")
        # MY 화면에서 정보 입력으로
        btns = page.query_selector_all("#myBody button")
        log["expect"]["my_buttons"] = [norm(x.inner_text()) for x in btns]
        page.click("#btnMyEdit")
        page.wait_for_timeout(600)
        log["expect"]["my_to_setup"] = page.eval_on_selector(".screen.active", "el => el.id")

        log["expect"]["setup_active"] = page.eval_on_selector(".screen.active", "el => el.id")
        page.screenshot(path=f"{OUT}/07-setup.png", full_page=True)
        page.fill("#st-birth", "1982-01-02")
        page.select_option("#st-time", index=0)
        page.click('#ob-biz [data-biz="cafe"]')
        page.select_option("#st-sido", label="충청남도")
        page.fill("#st-sigungu", "천안시 동남구")
        page.fill("#st-dong", "청당동")
        page.screenshot(path=f"{OUT}/08-setup-filled.png", full_page=True)
        page.click("#btnRegionCheck")
        try:
            page.wait_for_function("() => { const t = document.querySelector('#st-region-status').innerText; return /확인했습니다|저장됨|못했어요|예시/.test(t); }", timeout=25000)
        except Exception as e:
            log["expect"]["region_check"] = f"timeout {e}"
        log["expect"]["region_status"] = norm(page.text_content("#st-region-status"))
        page.screenshot(path=f"{OUT}/09-setup-region-checked.png", full_page=True)
        page.click("#btnSetupSave")
        page.wait_for_timeout(1800)
        log["expect"]["after_save_screen"] = page.eval_on_selector(".screen.active", "el => el.id")
        log["expect"]["after_save_mode_note"] = norm(page.text_content("#modeNote"))
        log["expect"]["after_save_amulet"] = norm(page.text_content("#amuletT1") + " " + page.text_content("#amuletT2"))
        log["expect"]["scores"] = norm(page.text_content("#homeScores"))
        log["measure"]["home_personal"] = page.evaluate(CSS_MEASURE)
        page.screenshot(path=f"{OUT}/10-home-personal.png", full_page=True)
        log["texts"]["home_personal"] = page.evaluate(TEXTS)

        # ---------- 4) 레이더 ----------
        page.click(".tab[data-screen='radar']")
        wait_live(page)
        page.wait_for_timeout(1500)
        rb = norm(page.text_content("#radarBody"))
        log["expect"]["radar_status_live"] = "공공데이터 기준" in rb
        log["expect"]["radar_sample_fallback"] = "예시 숫자" in rb
        log["expect"]["radar_head"] = rb[:260]
        log["measure"]["radar"] = page.evaluate(CSS_MEASURE)
        log["overflow"]["radar"] = page.evaluate(OVERFLOW)
        page.screenshot(path=f"{OUT}/11-radar.png", full_page=True)
        for acc in ("comp", "trade", "ind"):
            btn = page.query_selector(f"[data-acc-toggle='{acc}']")
            if btn:
                btn.click()
                page.wait_for_timeout(250)
        page.screenshot(path=f"{OUT}/12-radar-open.png", full_page=True)
        log["texts"]["radar"] = page.evaluate(TEXTS)
        log["overflow"]["radar_open"] = page.evaluate(OVERFLOW)

        # ---------- 5) 달력 ----------
        page.click(".tab[data-screen='calendar']")
        page.wait_for_timeout(800)
        log["overflow"]["calendar"] = page.evaluate(OVERFLOW)
        page.screenshot(path=f"{OUT}/13-calendar.png", full_page=True)
        day = page.query_selector(".cal-grid .cal-cell:not(.out)")
        if day:
            day.click()
            page.wait_for_timeout(400)
        page.screenshot(path=f"{OUT}/14-calendar-day.png", full_page=True)
        log["texts"]["calendar"] = page.evaluate(TEXTS)

        # ---------- 6) 개업 체크리스트 ----------
        page.click(".tab[data-screen='planner']")
        page.wait_for_timeout(600)
        log["overflow"]["planner"] = page.evaluate(OVERFLOW)
        page.screenshot(path=f"{OUT}/15-planner.png", full_page=True)
        t = page.query_selector("[data-pl-toggle='pos']")
        if t:
            t.click()
            page.wait_for_timeout(350)
        page.screenshot(path=f"{OUT}/16-planner-open.png", full_page=True)
        log["texts"]["planner"] = page.evaluate(TEXTS)

        # ---------- 7) 내 정보 ----------
        page.click(".tab[data-screen='my']")
        page.wait_for_timeout(600)
        log["overflow"]["my"] = page.evaluate(OVERFLOW)
        page.screenshot(path=f"{OUT}/17-my.png", full_page=True)
        log["texts"]["my"] = page.evaluate(TEXTS)

        # ---------- 8) 공유 링크 착지 ----------
        page.goto(LIVE + "?d=2026-12-03&b=cafe&t=88&m=90&c=86&g=84&a=guests&v=1", wait_until="load")
        page.wait_for_timeout(1200)
        log["expect"]["share_banner"] = norm(page.text_content("#shareBanner"))
        log["overflow"]["share"] = page.evaluate(OVERFLOW)
        page.screenshot(path=f"{OUT}/18-share-banner.png", full_page=True)
        ctx.close()

        # ---------- 9) 다크모드(강제 반전) ----------
        ctx4 = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                             locale="ko-KR", timezone_id="Asia/Seoul", color_scheme="dark")
        ctx4.clock.install(time=datetime.datetime(2026, 12, 3, 15, 55, 0))
        p4 = ctx4.new_page()
        attach(p4, "[dark]")
        p4.goto(LIVE + q, wait_until="load")
        p4.wait_for_timeout(1000)
        log["expect"]["dark_body_bg"] = p4.evaluate("getComputedStyle(document.body).backgroundColor")
        log["expect"]["dark_body_color"] = p4.evaluate("getComputedStyle(document.body).color")
        p4.screenshot(path=f"{OUT}/19-dark-intro.png", full_page=True)
        p4.click("#btnIntroStart")
        p4.wait_for_timeout(800)
        p4.screenshot(path=f"{OUT}/20-dark-home.png", full_page=True)
        ctx4.close()

        b.close()

    # ---------- 판정 ----------
    log["errors"] = {"console": log["console"], "pageerrors": log["pageerrors"],
                     "failed": log["failed_requests"], "http4xx5xx": log["http_errors"]}
    log["counts"] = {k: len(v) for k, v in log["errors"].items()}

    # 텍스트 품질 검사
    hits = []
    for scr, txt in log["texts"].items():
        for w in BAD_WORDS:
            if w in (txt or ""):
                idx = txt.index(w)
                hits.append({"screen": scr, "word": w, "ctx": norm(txt[max(0, idx - 40): idx + 40])})
    log["text_hits"] = hits

    # 대비 계산
    for k, m in log["measure"].items():
        for s in m.get("sample", []):
            s["contrast"] = contrast(s["color"], s["bg"])
    with open(f"{OUT}/result.json", "w") as f:
        json.dump(log, f, ensure_ascii=False, indent=1, default=str)
    print(json.dumps({k: log[k] for k in ("expect", "counts", "downloads", "text_hits")}, ensure_ascii=False, indent=1, default=str))


if __name__ == "__main__":
    main()
