#!/usr/bin/env python3
"""요소별 높이 실측 (레이더·개업)."""
import json
import os
import sys
import threading
from http.server import ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "worker"))
import local_proxy as proxy  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

EXE = os.environ.get("CHROME_BIN") or "/workspace/.runtime/chrome-headless-shell-linux64/chrome-headless-shell"
PORT = int(os.environ.get("PORT", "8842"))
SEED_JS = open(os.path.join(ROOT, "tests", "seed.js")).read() if os.path.exists(os.path.join(ROOT, "tests", "seed.js")) else """() => {
  localStorage.setItem('sajangnim-jangsawun-b2', JSON.stringify({
    v:2, profile:{birth:'1982-01-02', birthRaw:'1982-01-02', birthCal:'solar', birthLeap:false,
      time:'1', gender:'m', biz:'cafe',
      region:{sido:'충청남도', sidoCd:'44', sigungu:'천안시 동남구', dong:'청당동',
        signguCd:'44131', adongCd:'44131580', signguNm:'천안시 동남구', adongNm:'청룡동',
        resolved:true, note:''}},
    data:{v:2, checks:{}, lastCheckId:null, visits:2, firstSeen:'2026-12-02', events:{}, planner:{}, unlocks:{}, proAsk:false}
  }));
}"""


def main():
    os.environ.setdefault("LD_LIBRARY_PATH", "/workspace/.chromelibs/usr/lib/x86_64-linux-gnu")
    srv = ThreadingHTTPServer(("127.0.0.1", PORT), proxy.Handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{PORT}"
    with sync_playwright() as pw:
        b = pw.chromium.launch(executable_path=EXE if os.path.exists(EXE) else None)
        ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=1,
                            locale="ko-KR", timezone_id="Asia/Seoul")
        page = ctx.new_page()
        page.goto(base + "/", wait_until="load")
        page.evaluate(SEED_JS)
        page.reload(wait_until="load")
        page.wait_for_timeout(1500)
        page.click('.tab[data-screen="radar"]')
        page.wait_for_timeout(1600)
        radar = page.evaluate("""() => {
          const out = {};
          document.querySelectorAll('#radarBody > *').forEach((el,i) => {
            out[(el.className||el.tagName)+'#'+i] = Math.round(el.getBoundingClientRect().height);
          });
          return out;
        }""")
        page.click('.tab[data-screen="planner"]')
        page.wait_for_timeout(800)
        planner = page.evaluate("""() => {
          const out = {};
          const host = document.querySelector('#plannerBody');
          Array.from(host.children).forEach((el,i) => {
            out[(el.className||el.tagName)+'#'+i] = Math.round(el.getBoundingClientRect().height);
          });
          const s = host.querySelector('.pl-step');
          if (s) Array.from(s.children).forEach(el => out['step>'+el.className] = Math.round(el.getBoundingClientRect().height));
          const t = host.querySelector('.pl-todo');
          if (t) out['todo'] = Math.round(t.getBoundingClientRect().height);
          return out;
        }""")
        b.close()
    srv.shutdown()
    print(json.dumps({"radar": radar, "planner": planner}, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
