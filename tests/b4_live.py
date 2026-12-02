#!/usr/bin/env python3
"""라이브(GitHub Pages) 확인: 390x844에서 레이더·개업 접힘/펼침 샷 + 콘솔 에러."""
import json
import os
from playwright.sync_api import sync_playwright

LIVE = "https://chosangki21-svg.github.io/saju-biz-preview/"
OUT = os.environ.get("SHOT_DIR", "/workspace/saju-shots/b4-live")
EXE = os.environ.get("CHROME_BIN") or "/workspace/.runtime/chrome-headless-shell-linux64/chrome-headless-shell"
SEED = """(biz) => {
  localStorage.setItem('sajangnim-jangsawun-b2', JSON.stringify({
    v:2,
    profile:{birth:'1982-01-02', birthRaw:'1982-01-02', birthCal:'solar', birthLeap:false,
      time:'1', gender:'m', biz: biz,
      region:{sido:'충청남도', sidoCd:'44', sigungu:'천안시 동남구', dong:'청당동',
        signguCd:'44131', adongCd:'44131580', signguNm:'천안시 동남구', adongNm:'청룡동',
        resolved:true, note:''}},
    data:{v:2, checks:{}, lastCheckId:null, visits:2, firstSeen:'2026-12-02', events:{},
      planner:{}, plannerOpen:{}, unlocks:{}, proAsk:false}
  }));
}"""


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

        page.goto(LIVE, wait_until="load")
        page.wait_for_timeout(900)
        page.evaluate(SEED, "cafe")
        page.reload(wait_until="load")
        page.wait_for_timeout(1800)

        page.click('.tab[data-screen="radar"]')
        page.wait_for_timeout(1800)
        out["radar_collapsed_h"] = page.evaluate("document.documentElement.scrollHeight")
        page.screenshot(path=f"{OUT}/01-radar-collapsed.png")
        page.screenshot(path=f"{OUT}/01b-radar-collapsed-full.png", full_page=True)
        page.click('#radarBody [data-acc-toggle="comp"]')
        page.wait_for_timeout(400)
        out["comp_text"] = " ".join((page.text_content("#acc-comp-body .r-sub") or "").split())
        page.evaluate("window.scrollTo(0, 380)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/02-radar-comp-open.png")
        for tid in ("trade", "ind", "deep"):
            page.click(f'#radarBody [data-acc-toggle="{tid}"]')
            page.wait_for_timeout(150)
        page.wait_for_timeout(400)
        out["radar_expanded_h"] = page.evaluate("document.documentElement.scrollHeight")
        page.evaluate("window.scrollTo(0, 0)")
        page.screenshot(path=f"{OUT}/03-radar-expanded-top.png")
        page.evaluate("window.scrollTo(0, 800)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/04-radar-expanded-deep.png")

        page.evaluate("window.scrollTo(0,0)")
        page.click('.tab[data-screen="planner"]')
        page.wait_for_timeout(900)
        out["planner_collapsed_h"] = page.evaluate("document.documentElement.scrollHeight")
        page.screenshot(path=f"{OUT}/05-planner-collapsed.png")
        page.click('#plannerBody [data-pl-toggle="biz"]')
        page.wait_for_timeout(400)
        page.screenshot(path=f"{OUT}/06-planner-expanded.png")
        page.click('#plannerBody [data-pl-toggle="biz"]')
        page.wait_for_timeout(250)
        page.evaluate("window.scrollTo(0, 1000)")
        page.wait_for_timeout(300)
        page.screenshot(path=f"{OUT}/07-planner-mid.png")

        # 업종별 조사(라이브): 음식점·소매/매장·미용/서비스
        out["josa"] = {}
        for biz, label in (("food", "음식점"), ("retail", "소매/매장"), ("beauty", "미용/서비스")):
            page.goto(LIVE, wait_until="load")
            page.evaluate(SEED, biz)
            page.reload(wait_until="load")
            page.wait_for_timeout(1500)
            page.click('.tab[data-screen="radar"]')
            page.wait_for_timeout(1600)
            page.click('#radarBody [data-acc-toggle="comp"]')
            page.wait_for_timeout(250)
            out["josa"][biz] = " ".join((page.text_content("#acc-comp-body .r-sub") or "").split())
        b.close()
    res = {"heights": {k: v for k, v in out.items() if k.endswith("_h")},
           "comp_text": out["comp_text"], "josa": out["josa"], "console_errors": errors}
    print(json.dumps(res, ensure_ascii=False, indent=1))
    with open(f"{OUT}/result.json", "w") as f:
        json.dump(res, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
