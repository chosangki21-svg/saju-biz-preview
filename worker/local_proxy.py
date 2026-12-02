#!/usr/bin/env python3
"""
사장님 장사운 — 로컬 공공데이터 프록시 (Cloudflare Worker의 로컬 쌍둥이)

목적
  · Worker를 배포하기 전에 실제 공공데이터로 화면 E2E를 확인한다.
  · 인증키는 환경변수로만 받는다:  DATA_GO_KR_KEY=... python3 local_proxy.py
  · 이 파일에는 키를 절대 쓰지 않는다.

    python3 worker/local_proxy.py            # http://127.0.0.1:8787
    → 사이트를 http://127.0.0.1:8787 로 열면 같은 오리진에서 /api/* 가 동작한다.

라우트는 Worker(src/index.js)와 동일한 응답 모양을 돌려준다.
"""
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

KEY = os.environ.get("DATA_GO_KR_KEY", "").strip()
PORT = int(os.environ.get("PORT", "8787"))
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))  # 저장소 루트

STORE_OP = "https://apis.data.go.kr/B553077/api/open/sdsc2/storeListInDong"
DONG_OP = "https://apis.data.go.kr/B553077/api/open/sdsc2/baroApi"
TRADE_OP = "https://apis.data.go.kr/1613000/RTMSDataSvcNrgTrade/getRTMSDataSvcNrgTrade"
INDPARK_BASE = "https://apis.data.go.kr/B550624/indparkstats/"

BIZ_CODE = {
    "food": {"label": "음식점", "lcls": "I2", "excludeMcls": "I212"},
    "cafe": {"label": "카페", "mcls": "I212"},
    "retail": {"label": "소매", "lcls": "G2"},
    "beauty": {"label": "이용·미용", "mcls": "S207"},
    "factory": {"label": "제조/공장", "none": True},
    "online": {"label": "온라인", "none": True},
}

INDPARK_BY_SIGNGU = {
    "44131": ["천안외국인투자지역", "천안 테크노파크 일반산업단지", "천안5산단외국인투자지역", "아산국가산업단지(고대부곡지구)"],
    "44133": ["천안외국인투자지역", "천안5산단외국인투자지역", "천안 테크노파크 일반산업단지", "아산국가산업단지(고대부곡지구)"],
    "44200": ["아산국가산업단지(포승지구)", "아산국가산업단지(고대부곡지구)"],
    "44270": ["석문국가산업단지"],
}
INDPARK_BY_SIDO = {
    "11": ["서울디지털국가산업단지"],
    "26": ["명지녹산국가산업단지", "서부산스마트밸리(기존단지)"],
    "27": ["대구국가산업단지"],
    "28": ["남동국가산업단지"],
    "29": ["빛그린국가산업단지", "광주첨단과학국가산업단지"],
    "31": ["울산미포국가산업단지", "온산국가산업단지"],
    "41": ["반월국가산업단지", "시화국가산업단지", "안정국가산업단지"],
    "43": ["오송생명과학단지", "오창외국인투자지역"],
    "44": ["천안외국인투자지역", "아산국가산업단지(포승지구)", "석문국가산업단지"],
    "45": ["군산국가산업단지", "익산국가산업단지"],
    "46": ["여수국가산업단지", "광양국가산업단지"],
    "47": ["구미국가산업단지", "포항국가산업단지"],
    "48": ["창원국가산업단지", "진해국가산업단지"],
}
DEFAULT_MONTHS = os.environ.get("INDPARK_MONTHS", "202403,202402,202401").split(",")

_CACHE = {}


def http_get(url, timeout=25):
    req = urllib.request.Request(url, headers={"User-Agent": "jangsawun-local-proxy/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read().decode("utf-8", "replace")


def api_url(base, params):
    q = urllib.parse.urlencode({k: v for k, v in params.items() if v not in (None, "")})
    return base + "?" + q


def xml_items(xml):
    out = []
    for m in re.finditer(r"<item>([\s\S]*?)</item>", xml):
        obj = {}
        for f in re.finditer(r"<([A-Za-z0-9_]+)>([\s\S]*?)</\1>", m.group(1)):
            v = f.group(2).strip()
            v = v.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", '"').replace("&amp;", "&")
            obj[f.group(1)] = v
        out.append(obj)
    return out


def xml_total(xml, fallback=0):
    m = re.search(r"<totalCount>(\d+)</totalCount>", xml)
    return int(m.group(1)) if m else fallback


def store_count(div_id, key, lcls=None, mcls=None):
    cache_key = ("store", div_id, key, lcls, mcls)
    if cache_key in _CACHE:
        return _CACHE[cache_key]
    url = api_url(STORE_OP, {"serviceKey": KEY, "pageNo": 1, "numOfRows": 1,
                             "divId": div_id, "key": key, "indsLclsCd": lcls,
                             "indsMclsCd": mcls, "type": "json"})
    data = json.loads(http_get(url))
    body = data.get("body") or {}
    if "totalCount" not in body:
        raise RuntimeError("stores_api")
    out = {"count": int(body["totalCount"]), "asOf": (data.get("header") or {}).get("stdrYm", "")}
    _CACHE[cache_key] = out
    return out


def store_items(div_id, key, lcls=None, mcls=None, rows=1000):
    cache_key = ("items", div_id, key, lcls, mcls, rows)
    if cache_key in _CACHE:
        return _CACHE[cache_key]
    url = api_url(STORE_OP, {"serviceKey": KEY, "pageNo": 1, "numOfRows": rows,
                             "divId": div_id, "key": key, "indsLclsCd": lcls,
                             "indsMclsCd": mcls, "type": "json"})
    data = json.loads(http_get(url))
    body = data.get("body") or {}
    items = body.get("items") or []
    if isinstance(items, dict):
        items = [items]
    out = {"items": items, "total": int(body.get("totalCount") or 0), "asOf": (data.get("header") or {}).get("stdrYm", "")}
    _CACHE[cache_key] = out
    return out


def dong_list():
    if "dong" in _CACHE:
        return _CACHE["dong"]
    url = api_url(DONG_OP, {"serviceKey": KEY, "resId": "dong", "catId": "admi", "type": "json"})
    data = json.loads(http_get(url))
    items = ((data.get("body") or {}).get("items") or [])
    out = [{"ctprvnCd": str(x.get("ctprvnCd", "")), "ctprvnNm": x.get("ctprvnNm", ""),
            "signguCd": str(x.get("signguCd", "")), "signguNm": x.get("signguNm", ""),
            "adongCd": str(x.get("adongCd", "")), "adongNm": x.get("adongNm", "")} for x in items]
    _CACHE["dong"] = out
    return out


def trades(lawd_cd, deal_ymd, rows=10):
    cache_key = ("trade", lawd_cd, deal_ymd, rows)
    if cache_key in _CACHE:
        return _CACHE[cache_key]
    url = api_url(TRADE_OP, {"serviceKey": KEY, "LAWD_CD": lawd_cd, "DEAL_YMD": deal_ymd,
                             "numOfRows": rows, "pageNo": 1})
    xml = http_get(url)
    items = xml_items(xml)
    parsed = []
    for x in items:
        amount = re.sub(r"[^0-9.]", "", x.get("dealAmount", "") or "")
        try:
            area = float(x.get("buildingAr") or 0)
        except ValueError:
            area = None
        parsed.append({
            "umd": x.get("umdNm", ""), "use": x.get("buildingUse", ""),
            "type": x.get("buildingType", ""),
            "amountMan": int(float(amount)) if amount else None,
            "area": area or None,
            "ym": (x.get("dealYear", "") + (x.get("dealMonth", "").zfill(2) if x.get("dealMonth") else "")) or deal_ymd,
            "floor": x.get("floor", ""),
        })
    out = {"count": xml_total(xml, len(items)), "items": parsed}
    _CACHE[cache_key] = out
    return out


def indpark(op, params):
    url = api_url(INDPARK_BASE + op, dict({"serviceKey": KEY, "type": "xml"}, **params))
    return xml_items(http_get(url))


def industry_snapshot(months=None):
    for ym in (months or DEFAULT_MONTHS):
        ym = ym.strip()
        if not ym:
            continue
        cache_key = ("ind", ym)
        if cache_key in _CACHE:
            data = _CACHE[cache_key]
        else:
            data = {"month": ym,
                    "opRate": indpark("kicoxOpRateByIndustryStatsService", {"srtStdrYm": ym, "endStdrYm": ym}),
                    "emp": indpark("kicoxEmpByIndustryStatsService", {"stdrYm": ym})}
            _CACHE[cache_key] = data
        if data["opRate"]:
            return data
    return {"month": None, "opRate": [], "emp": []}


def num_or_null(v):
    try:
        return float(re.sub(r"[^0-9.\-]", "", str(v)))
    except ValueError:
        return None


def kst_now():
    return datetime.now(timezone(timedelta(hours=9)))


def month_shift(ym, delta):
    y, m = int(ym[:4]), int(ym[4:6])
    m += delta
    while m < 1:
        m += 12
        y -= 1
    while m > 12:
        m -= 12
        y += 1
    return f"{y}{m:02d}"


# ---------------------------------------------------------------- handlers
def handle_region(q):
    sido = (q.get("sido", [""])[0]).replace(" ", "")
    sigungu = (q.get("sigungu", [""])[0]).replace(" ", "")
    dong = (q.get("dong", [""])[0]).replace(" ", "")
    if not sigungu:
        return 400, {"ok": False, "message": "시/군/구가 필요합니다."}
    lst = dong_list()
    cands = [x for x in lst if sigungu in x["signguNm"].replace(" ", "")]
    if sido:
        narrow = [x for x in cands if x["ctprvnNm"].replace(" ", "").startswith(sido[:2])]
        if narrow:
            cands = narrow
    if not cands:
        return 200, {"ok": True, "resolved": False, "matched": None, "candidates": [],
                     "note": "시/군/구 이름을 찾지 못했습니다. 예: 천안시 동남구"}
    signgu_cd, signgu_nm = cands[0]["signguCd"], cands[0]["signguNm"]
    adong = None
    if dong:
        adong = next((x for x in cands if x["adongNm"].replace(" ", "") == dong
                      or x["adongNm"].replace(" ", "").startswith(dong)), None)
    if dong and not adong:
        try:
            page = store_items("signguCd", signgu_cd, rows=1000)
            hit = next((x for x in page["items"] if (x.get("ldongNm") or "").replace(" ", "") == dong), None)
            if hit and hit.get("adongCd"):
                adong = {"adongCd": str(hit.get("adongCd")), "adongNm": hit.get("adongNm", "")}
        except Exception:
            pass
    return 200, {
        "ok": True, "resolved": True,
        "matched": {"sido": cands[0]["ctprvnNm"], "signguNm": signgu_nm, "signguCd": signgu_cd,
                    "adongNm": adong["adongNm"] if adong else "",
                    "adongCd": adong["adongCd"] if adong else "",
                    "dong": dong or (adong["adongNm"] if adong else "")},
        "candidates": [{"signguNm": x["signguNm"], "adongNm": x["adongNm"]} for x in cands[:8]],
        "note": "" if adong else "동 이름을 찾지 못해 시/군/구 기준으로 저장합니다.",
    }


def competitor_block(biz, signgu_cd, adong_cd, adong_nm, signgu_nm):
    code = BIZ_CODE.get(biz, BIZ_CODE["food"])
    if code.get("none"):
        return None

    def one(div_id, key, name):
        if not key:
            return None
        if code.get("excludeMcls"):
            allc = store_count(div_id, key, lcls=code.get("lcls"))
            exc = store_count(div_id, key, mcls=code["excludeMcls"])
            return {"name": name, "count": max(0, allc["count"] - exc["count"]), "asOf": allc["asOf"]}
        r = store_count(div_id, key, lcls=code.get("lcls"), mcls=code.get("mcls"))
        return {"name": name, "count": r["count"], "asOf": r["asOf"]}

    dong = one("adongCd", adong_cd, adong_nm or "행정동")
    signgu = one("signguCd", signgu_cd, signgu_nm or "시군구")
    return {
        "label": code["label"], "code": code.get("mcls") or code.get("lcls"),
        "dong": dong, "signgu": signgu,
        "asOf": (signgu or dong or {}).get("asOf", ""),
    }


def handle_radar(q):
    biz = q.get("biz", ["food"])[0]
    signgu_cd = q.get("signguCd", [""])[0]
    adong_cd = q.get("adongCd", [""])[0]
    label = q.get("label", [""])[0]
    adong_nm = q.get("adongNm", [""])[0]
    signgu_nm = q.get("signguNm", [""])[0]
    now = kst_now()
    ym = now.strftime("%Y%m")
    prev, prev2 = month_shift(ym, -1), month_shift(ym, -2)

    comp = competitor_block(biz, signgu_cd, adong_cd, adong_nm, signgu_nm) if signgu_cd else None

    tr = {"month": prev, "count": None, "prevMonth": prev2, "prevCount": None, "recent": []}
    if signgu_cd:
        a = trades(signgu_cd, prev, 5)
        b = trades(signgu_cd, prev2, 5)
        tr = {"month": prev, "count": a["count"], "prevMonth": prev2, "prevCount": b["count"],
              "recent": (a["items"] or b["items"])[:5]}

    ind = industry_snapshot()
    names = INDPARK_BY_SIGNGU.get(signgu_cd) or INDPARK_BY_SIDO.get(signgu_cd[:2], [])
    by_name = {}
    for x in ind["opRate"]:
        by_name[x.get("irsttNm")] = {"name": x.get("irsttNm"), "opRate": num_or_null(x.get("total"))}
    for x in ind["emp"]:
        by_name.setdefault(x.get("irsttNm"), {"name": x.get("irsttNm"), "opRate": None})
        by_name[x.get("irsttNm")]["emp"] = num_or_null(x.get("total"))
    allc = list(by_name.values())
    picked = [c for n in names for c in allc if c["name"] == n]
    primary = picked[0] if picked else None

    return 200, {
        "ok": True, "sample": False,
        "asOf": (comp or {}).get("asOf", ""),
        "region": {"label": label, "signguCd": signgu_cd, "adongCd": adong_cd},
        "competitors": comp,
        "trades": tr,
        "industry": {"month": (ind["month"][:4] + "-" + ind["month"][4:6]) if ind["month"] else "",
                     "primary": primary, "complexes": picked},
    }


def handle_competitors(q):
    biz = q.get("biz", ["food"])[0]
    signgu_cd = q.get("signguCd", [""])[0]
    adong_cd = q.get("adongCd", [""])[0]
    code = BIZ_CODE.get(biz, BIZ_CODE["food"])
    if code.get("none"):
        return 200, {"ok": True, "sample": False, "bySub": [], "byFloor": [], "note": "상가업소 데이터에 없는 업종입니다."}
    div_id, key = ("adongCd", adong_cd) if adong_cd else ("signguCd", signgu_cd)
    if not key:
        return 400, {"ok": False, "message": "동네 정보가 필요합니다."}
    r = store_items(div_id, key, lcls=code.get("lcls"), mcls=code.get("mcls"), rows=1000)
    allr = store_items(div_id, key, rows=1000)
    items = r["items"]
    if code.get("excludeMcls"):
        items = [x for x in items if x.get("indsMclsCd") != code["excludeMcls"]]
    mix_counts = {}
    for x in allr["items"]:
        k = x.get("indsMclsNm") or x.get("indsLclsNm") or "기타"
        mix_counts[k] = mix_counts.get(k, 0) + 1
    mix = [{"name": k, "count": v} for k, v in sorted(mix_counts.items(), key=lambda kv: -kv[1])[:6]]
    counts = {}
    for x in items:
        k = x.get("indsSclsNm") or x.get("indsMclsNm") or "기타"
        counts[k] = counts.get(k, 0) + 1
    subs = [{"name": k, "count": v} for k, v in sorted(counts.items(), key=lambda kv: -kv[1])[:6]]
    one = sum(1 for x in items if str(x.get("flrNo") or "") == "1")
    return 200, {"ok": True, "sample": False, "asOf": r["asOf"], "total": r["total"],
                 "sampled": len(items) < r["total"], "bySub": subs, "mix": mix,
                 "mixTotal": len(allr["items"]), "mixSampled": len(allr["items"]) < allr["total"],
                 "byFloor": [{"name": "1층", "count": one}, {"name": "2층 이상", "count": max(0, len(items) - one)}]}


def handle_industry(q):
    months = q.get("months", [""])[0]
    ind = industry_snapshot(months.split(",") if months else None)
    by_name = {}
    for x in ind["opRate"]:
        by_name[x.get("irsttNm")] = {"name": x.get("irsttNm"), "opRate": num_or_null(x.get("total"))}
    for x in ind["emp"]:
        by_name.setdefault(x.get("irsttNm"), {"name": x.get("irsttNm"), "opRate": None})
        by_name[x.get("irsttNm")]["emp"] = num_or_null(x.get("total"))
    return 200, {"ok": True, "sample": False,
                 "month": (ind["month"][:4] + "-" + ind["month"][4:6]) if ind["month"] else "",
                 "complexes": list(by_name.values())}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))

    def _send(self, status, payload, ctype="application/json; charset=utf-8"):
        body = payload if isinstance(payload, bytes) else json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("content-type", ctype)
        self.send_header("access-control-allow-origin", "*")
        self.send_header("access-control-allow-headers", "content-type")
        self.send_header("cache-control", "no-store")
        self.send_header("content-length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def do_OPTIONS(self):
        self._send(204, b"")

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        q = urllib.parse.parse_qs(parsed.query)
        if path == "/health":
            return self._send(200, {"ok": True, "keyConfigured": bool(KEY), "service": "jangsawun-local-proxy"})
        if path.startswith("/api/"):
            if not KEY:
                return self._send(503, {"ok": False, "message": "DATA_GO_KR_KEY 환경변수가 없습니다."})
            try:
                if path == "/api/region":
                    return self._send(*handle_region(q))
                if path == "/api/radar":
                    return self._send(*handle_radar(q))
                if path == "/api/competitors":
                    return self._send(*handle_competitors(q))
                if path == "/api/trades":
                    lawd = q.get("lawdCd", q.get("signguCd", [""]))[0]
                    ym = q.get("dealYmd", [""])[0]
                    if not lawd or not ym:
                        return self._send(400, {"ok": False, "message": "lawdCd, dealYmd 필요"})
                    rows = int(q.get("numOfRows", ["20" if q.get("detail") else "5"])[0])
                    d = trades(lawd, ym, rows)
                    return self._send(200, {"ok": True, "sample": False, "month": ym, "count": d["count"], "recent": d["items"]})
                if path == "/api/industry":
                    return self._send(*handle_industry(q))
                return self._send(404, {"ok": False, "message": "unknown path"})
            except Exception as e:  # noqa: BLE001
                sys.stderr.write("api error: %r\n" % (e,))
                return self._send(502, {"ok": False, "message": "공공데이터 응답을 받지 못했습니다."})
        # 정적 파일 (로컬 E2E 편의)
        return self._static(path)

    def _static(self, path):
        rel = "index.html" if path in ("/", "") else path.lstrip("/")
        full = os.path.normpath(os.path.join(ROOT, rel))
        if not full.startswith(ROOT) or not os.path.isfile(full):
            return self._send(404, {"ok": False, "message": "not found"})
        ctype = {
            ".html": "text/html; charset=utf-8", ".js": "application/javascript; charset=utf-8",
            ".css": "text/css; charset=utf-8", ".jpg": "image/jpeg", ".png": "image/png",
            ".svg": "image/svg+xml", ".json": "application/json; charset=utf-8",
        }.get(os.path.splitext(full)[1].lower(), "application/octet-stream")
        with open(full, "rb") as f:
            self._send(200, f.read(), ctype)


if __name__ == "__main__":
    if not KEY:
        print("DATA_GO_KR_KEY 환경변수가 필요합니다.", file=sys.stderr)
        sys.exit(2)
    print(f"local proxy + static: http://127.0.0.1:{PORT}  (root={ROOT})", file=sys.stderr)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
