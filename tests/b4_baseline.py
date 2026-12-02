#!/usr/bin/env python3
"""B4 전 기준선: 레이더·개업 탭의 스크롤 길이(문서 높이)를 잰다."""
import json
import os
import sys
import threading
from http.server import ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "worker"))
import local_proxy as proxy  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

OUT = os.environ.get("SHOT_DIR", "/workspace/saju-shots/b4-baseline")
EXE = os.environ.get("CHROME_BIN") or "/workspace/.runtime/chrome-headless-shell-linux64/chrome-headless-shell"
PORT = int(os.environ.get("PORT", "8841"))
SEED = open(os.path.join(ROOT, "tests", "seed.js")).read() if os.path.exists(os.path.join(ROOT, "tests", "seed.js")) else None

SEED_JS = """() => {
  localStorage.setItem('sajangnim-jangsawun-b2', JSON.stringify({
    v:2,
    profile:{birth:'1982-01-02', birthRaw:'1982-01-02', birthCal:'solar', birthLeap:false,
      time:'1', gender:'m', biz:'cafe',
      region:{sido:'충청남도', sidoCd:'44', sigungu:'천안시 동남구', dong:'청당동',
        signguCd:'44131', adongCd:'44131580', signguNm:'천안시 동남구', adongNm:'청룡동',
        resolved:true, note:''}},
    data:{v:2, checks:{}, lastCheckId:null, visits:2, firstSeen:'2026-12-02', events:{}, planner:{}, unlocks:{}, proAsk:false}
  }));
}"""


def main():
    os.makedirs(OUT, exist_ok=True)
    os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.chromelibs/usr/lib/x86_64-linux-gnu")
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), proxy.Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}"
    out = {}
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=EXE if os.path.exists(EXE) else None)
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                            locale="ko-KR", timezone_id="Asia/Seoul")
        page = ctx.new_page()
        page.goto(base + "/", wait_until="load")
        page.evaluate(SEED_JS)
        page.reload(wait_until="load")
        page.wait_for_timeout(1500)
        for name in ("radar", "planner"):
            page.evaluate("window.scrollTo(0,0)")
            page.click(f'.tab[data-screen="{name}"]')
            page.wait_for_timeout(1600)
            h = page.evaluate("() => ({doc: document.documentElement.scrollHeight, body: document.getElementById('screen-'+ '"+name+"').scrollHeight, view: window.innerHeight})")
            out[name] = h
            page.screenshot(path=f"{OUT}/{name}.png", full_page=True)
        b.close()
    srv.shutdown()
    print(json.dumps(out, ensure_ascii=False, indent=1))
    with open(f"{OUT}/heights.json", "w") as f:
        json.dump(out, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
