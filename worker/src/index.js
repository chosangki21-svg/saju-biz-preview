/**
 * 사장님 장사운 — 공공데이터 프록시 (Cloudflare Workers)
 * ---------------------------------------------------------------------------
 * 왜 프록시가 필요한가
 *  · GitHub Pages는 정적 호스팅이라 인증키를 숨길 곳이 없습니다.
 *  · 그래서 인증키는 이 Worker의 secret(DATA_GO_KR_KEY)에만 두고,
 *    브라우저는 이 Worker의 /api/* 만 호출합니다.
 *
 * 배포
 *   cd worker
 *   npx wrangler secret put DATA_GO_KR_KEY     # 공공데이터포털 일반 인증키
 *   npx wrangler deploy
 *   → 배포된 주소를 assets/app-config.js 의 apiBase 에 넣습니다.
 *
 * 연동 API (2026-12-01 승인)
 *  1) 소상공인시장진흥공단_상가(상권)정보_API        data.go.kr 15012005
 *  2) 국토교통부_상업업무용 부동산 매매 실거래가 자료   data.go.kr 15126463
 *  3) 한국산업단지공단_산업동향조사 통계 조회 서비스   data.go.kr 15152884
 *  ※ 요청서에 적힌 15152884/15057513은 각각 산단 통계·국토부 일반산업단지(지도)라
 *    실제 서비스 주소로 맞춰 구현했습니다. (worker/README.md 참고)
 */

const STORE_OP = 'https://apis.data.go.kr/B553077/api/open/sdsc2/storeListInDong';
const DONG_OP = 'https://apis.data.go.kr/B553077/api/open/sdsc2/baroApi';
const TRADE_OP = 'https://apis.data.go.kr/1613000/RTMSDataSvcNrgTrade/getRTMSDataSvcNrgTrade';
const INDPARK_BASE = 'https://apis.data.go.kr/B550624/indparkstats/';

/* 업종 → 상가업종 코드 */
const BIZ_CODE = {
  food: { label: '음식점', lcls: 'I2', excludeMcls: 'I212' },
  cafe: { label: '카페', mcls: 'I212' },
  retail: { label: '소매', lcls: 'G2' },
  beauty: { label: '이용·미용', mcls: 'S207' },
  factory: { label: '제조/공장', none: true },
  online: { label: '온라인', none: true }
};

/* 시군구 → 인근 국가산단 (없으면 시도 기본값) */
const INDPARK_BY_SIGNGU = {
  '44131': ['천안외국인투자지역', '천안 테크노파크 일반산업단지', '천안5산단외국인투자지역', '아산국가산업단지(고대부곡지구)'],
  '44133': ['천안외국인투자지역', '천안5산단외국인투자지역', '천안 테크노파크 일반산업단지', '아산국가산업단지(고대부곡지구)'],
  '44200': ['아산국가산업단지(포승지구)', '아산국가산업단지(고대부곡지구)'],
  '44270': ['석문국가산업단지'],
  '44760': ['장항국가생태산업단지'],
  '43110': ['오송생명과학단지', '오창외국인투자지역'],
  '43130': ['충주외국인투자지역'],
  '43760': ['진천외국인투자지역', '음성외국인투자지역'],
  '41135': ['반월국가산업단지', '시화국가산업단지'],
  '41590': ['시화국가산업단지', '시화멀티테크노밸리', '반월국가산업단지'],
  '41280': ['파주탄현중소기업전용국가산업단지'],
  '41570': ['안정국가산업단지', '시화멀티테크노밸리'],
  '41550': ['송산2외국인투자지역', '송산2-1외국인투자지역']
};
const INDPARK_BY_SIDO = {
  '11': ['서울디지털국가산업단지'],
  '26': ['명지녹산국가산업단지', '서부산스마트밸리(기존단지)'],
  '27': ['대구국가산업단지', '달성2차일반산업단지', '달성외국인투자지역'],
  '28': ['남동국가산업단지', '한국수출산업(부평)국가산업단지', '한국수출산업(주안)국가산업단지'],
  '29': ['빛그린국가산업단지', '광주첨단과학국가산업단지'],
  '30': ['국가식품클러스터국가산업단지'],
  '31': ['울산미포국가산업단지', '온산국가산업단지'],
  '36': ['오송생명과학단지'],
  '41': ['반월국가산업단지', '시화국가산업단지', '시화멀티테크노밸리', '안정국가산업단지', '파주탄현중소기업전용국가산업단지', '양주홍죽일반산업단지', '이천대월일반산업단지'],
  '43': ['오송생명과학단지', '오창외국인투자지역', '진천외국인투자지역', '음성외국인투자지역', '충주외국인투자지역'],
  '44': ['천안외국인투자지역', '아산국가산업단지(포승지구)', '석문국가산업단지', '장항국가생태산업단지'],
  '45': ['군산국가산업단지', '군산2국가산업단지', '익산국가산업단지'],
  '46': ['여수국가산업단지', '광양국가산업단지', '대불국가산업단지', '장성동화농공단지'],
  '47': ['구미국가산업단지', '포항국가산업단지', '포항블루밸리국가산업단지', '구미외국인투자지역'],
  '48': ['창원국가산업단지', '진해국가산업단지', '사천제1일반산업단지', '김해GoldenRoot일반산업단지'],
  '50': []
};

const DEFAULT_MONTHS = '202403,202402,202401';

/* ---------------------------------------------------------------- 공통 */
function corsHeaders(env) {
  const allow = (env.ALLOWED_ORIGINS || 'https://chosangki21-svg.github.io').split(',').map(s => s.trim()).filter(Boolean);
  return allow.length ? allow : ['https://chosangki21-svg.github.io'];
}
function withCors(res, env, origin) {
  const allow = corsHeaders(env);
  const ok = origin && allow.some(a => a === origin || a === '*');
  const h = new Headers(res.headers);
  if (ok) {
    h.set('access-control-allow-origin', origin);
    h.set('vary', 'origin');
  }
  h.set('access-control-allow-methods', 'GET,OPTIONS');
  h.set('access-control-allow-headers', 'content-type');
  h.set('x-content-type-options', 'nosniff');
  h.set('referrer-policy', 'no-referrer');
  return new Response(res.body, { status: res.status, headers: h });
}
function json(obj, status = 200, cacheSeconds = 0) {
  const h = { 'content-type': 'application/json; charset=utf-8' };
  if (cacheSeconds) h['cache-control'] = 'public, max-age=' + cacheSeconds;
  return new Response(JSON.stringify(obj), { status, headers: h });
}
function qs(params) {
  const u = new URLSearchParams();
  Object.keys(params).forEach(k => {
    if (params[k] !== undefined && params[k] !== null && params[k] !== '') u.set(k, String(params[k]));
  });
  return u.toString();
}
function decodeXml(s) {
  return String(s)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&').trim();
}
function xmlItems(xml) {
  const out = [];
  const re = /<item>([\s\S]*?)<\/item>/g;
  let m;
  while ((m = re.exec(xml))) {
    const obj = {};
    const fre = /<([A-Za-z0-9_]+)>([\s\S]*?)<\/\1>/g;
    let f;
    while ((f = fre.exec(m[1]))) obj[f[1]] = decodeXml(f[2]);
    out.push(obj);
  }
  return out;
}
function xmlTotal(xml, fallback) {
  const m = String(xml).match(/<totalCount>(\d+)<\/totalCount>/);
  return m ? Number(m[1]) : fallback;
}
const CACHE_BASE = 'https://cache.jangsawun.internal/';
async function cached(cacheKey, ttl, fn) {
  const key = new Request(CACHE_BASE + encodeURIComponent(cacheKey), { method: 'GET' });
  let cache = null;
  try { cache = caches.default; } catch (e) { cache = null; }
  if (cache) {
    try {
      const hit = await cache.match(key);
      if (hit) return await hit.json();
    } catch (e) { /* 캐시 조회 실패는 무시하고 원본 호출 */ }
  }
  const data = await fn();
  if (cache) {
    try {
      const res = new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json', 'cache-control': 'max-age=' + ttl } });
      await cache.put(key, res);
    } catch (e) { /* 캐시 저장 실패 무시 */ }
  }
  return data;
}

/* ---------------------------------------------------------------- 공공 API */
async function storeCount(env, { divId, key, lcls, mcls }, cacheKey) {
  return cached(cacheKey, 21600, async () => {
    const url = STORE_OP + '?' + qs({
      serviceKey: env.DATA_GO_KR_KEY, pageNo: 1, numOfRows: 1,
      divId, key, indsLclsCd: lcls, indsMclsCd: mcls, type: 'json'
    });
    const r = await fetch(url);
    const text = await r.text();
    let j;
    try { j = JSON.parse(text); } catch (e) { throw new Error('stores_parse'); }
    if (!j.body || j.body.totalCount === undefined) throw new Error((j.OpenAPI_ServiceResponse && j.OpenAPI_ServiceResponse.cmmMsgHeader && j.OpenAPI_ServiceResponse.cmmMsgHeader.errMsg) || 'stores_api');
    return { count: Number(j.body.totalCount), asOf: (j.header && j.header.stdrYm) || '' };
  });
}
async function storeItems(env, { divId, key, lcls, mcls, rows }) {
  const url = STORE_OP + '?' + qs({
    serviceKey: env.DATA_GO_KR_KEY, pageNo: 1, numOfRows: rows || 1000,
    divId, key, indsLclsCd: lcls, indsMclsCd: mcls, type: 'json'
  });
  const r = await fetch(url);
  const j = await r.json();
  const items = (j.body && j.body.items) || [];
  return { items: Array.isArray(items) ? items : [items], total: Number((j.body && j.body.totalCount) || 0), asOf: (j.header && j.header.stdrYm) || '' };
}
async function dongList(env) {
  return cached('dong-list-v1', 86400, async () => {
    const url = DONG_OP + '?' + qs({ serviceKey: env.DATA_GO_KR_KEY, resId: 'dong', catId: 'admi', type: 'json' });
    const r = await fetch(url);
    const j = await r.json();
    const items = (j.body && j.body.items) || [];
    return items.map(x => ({
      ctprvnCd: String(x.ctprvnCd || ''), ctprvnNm: x.ctprvnNm || '',
      signguCd: String(x.signguCd || ''), signguNm: x.signguNm || '',
      adongCd: String(x.adongCd || ''), adongNm: x.adongNm || ''
    }));
  });
}
function monthShift(ym, delta) {
  let y = Number(ym.slice(0, 4)), m = Number(ym.slice(4, 6)) + delta;
  while (m < 1) { m += 12; y -= 1; }
  while (m > 12) { m -= 12; y += 1; }
  return String(y) + String(m).padStart(2, '0');
}
async function trades(env, lawdCd, dealYmd, rows) {
  const url = TRADE_OP + '?' + qs({
    serviceKey: env.DATA_GO_KR_KEY, LAWD_CD: lawdCd, DEAL_YMD: dealYmd,
    numOfRows: rows || 10, pageNo: 1
  });
  const r = await fetch(url);
  const xml = await r.text();
  const items = xmlItems(xml);
  return { count: xmlTotal(xml, items.length), items: items.map(x => ({
    umd: x.umdNm || '', use: x.buildingUse || '', type: x.buildingType || '',
    amountMan: Number(String(x.dealAmount || '').replace(/[^0-9.]/g, '')) || null,
    area: Number(x.buildingAr) || null,
    ym: (x.dealYear && x.dealMonth) ? String(x.dealYear) + String(x.dealMonth).padStart(2, '0') : dealYmd,
    floor: x.floor || ''
  })) };
}
async function indpark(env, opName, params) {
  const url = INDPARK_BASE + opName + '?' + qs(Object.assign({ serviceKey: env.DATA_GO_KR_KEY, type: 'xml' }, params));
  const r = await fetch(url);
  const xml = await r.text();
  return xmlItems(xml);
}
async function industrySnapshot(env, months) {
  const list = String(months || DEFAULT_MONTHS).split(',').map(s => s.trim()).filter(Boolean);
  for (const ym of list) {
    const key = 'indpark-v1-' + ym;
    const data = await cached(key, 43200, async () => {
      const [opRate, emp] = await Promise.all([
        indpark(env, 'kicoxOpRateByIndustryStatsService', { srtStdrYm: ym, endStdrYm: ym }),
        indpark(env, 'kicoxEmpByIndustryStatsService', { stdrYm: ym })
      ]);
      return { month: ym, opRate, emp };
    });
    if (data.opRate && data.opRate.length) return data;
  }
  return { month: null, opRate: [], emp: [] };
}

/* ---------------------------------------------------------------- 라우트 */
async function handleRegion(env, url) {
  const sido = (url.searchParams.get('sido') || '').replace(/\s+/g, '');
  const sigungu = (url.searchParams.get('sigungu') || '').replace(/\s+/g, '');
  const dong = (url.searchParams.get('dong') || '').replace(/\s+/g, '');
  if (!sigungu) return json({ ok: false, message: '시/군/구가 필요합니다.' }, 400);
  const list = await dongList(env);
  let cands = list.filter(x => x.signguNm.replace(/\s+/g, '').includes(sigungu));
  if (sido) {
    const s2 = sido.slice(0, 2);
    const narrow = cands.filter(x => x.ctprvnNm.replace(/\s+/g, '').startsWith(s2));
    if (narrow.length) cands = narrow;
  }
  if (!cands.length) {
    return json({ ok: true, resolved: false, matched: null, candidates: [], note: '시/군/구 이름을 찾지 못했습니다. 예: 천안시 동남구' });
  }
  const signguCd = cands[0].signguCd;
  const signguNm = cands[0].signguNm;
  let adong = dong ? cands.find(x => x.adongNm.replace(/\s+/g, '') === dong || x.adongNm.replace(/\s+/g, '').startsWith(dong)) : null;

  /* 법정동(예: 청당동)은 행정동(청룡동)에 속한다 → 상가 데이터에서 법정동으로 역추적 */
  if (dong && !adong) {
    try {
      const page = await cached('ldong-map-' + signguCd + '-' + dong, 86400, async () => {
        const r = await storeItems(env, { divId: 'signguCd', key: signguCd, rows: 1000 });
        const hit = r.items.find(x => (x.ldongNm || '').replace(/\s+/g, '') === dong);
        return hit ? { adongCd: String(hit.adongCd || ''), adongNm: hit.adongNm || '', ldongNm: hit.ldongNm || '' } : null;
      });
      if (page && page.adongCd) adong = { adongCd: page.adongCd, adongNm: page.adongNm };
    } catch (e) { /* 무시: 시군구 기준으로 내려간다 */ }
  }
  return json({
    ok: true,
    resolved: true,
    matched: {
      sido: cands[0].ctprvnNm, signguNm, signguCd,
      adongNm: adong ? adong.adongNm : '', adongCd: adong ? adong.adongCd : '',
      dong: dong || (adong ? adong.adongNm : '')
    },
    candidates: cands.slice(0, 8).map(x => ({ signguNm: x.signguNm, adongNm: x.adongNm })),
    note: adong ? '' : '동 이름을 찾지 못해 시/군/구 기준으로 저장합니다.'
  });
}

async function competitorBlock(env, biz, signguCd, adongCd, adongNm, signguNm) {
  const code = BIZ_CODE[biz] || BIZ_CODE.food;
  if (code.none) {
    return { block: { label: code.label, code: null, dong: null, signgu: null, asOf: '' }, note: '상가업소 데이터에 없는 업종입니다.' };
  }
  const key = (c, d) => [c, d, code.lcls || '', code.mcls || '', code.excludeMcls || ''].join('-');
  const one = async (divId, k, suffix) => {
    if (!k) return null;
    if (code.excludeMcls) {
      const [all, ex] = await Promise.all([
        storeCount(env, { divId, key: k, lcls: code.lcls }, key('all', suffix || k)),
        storeCount(env, { divId, key: k, mcls: code.excludeMcls }, key('ex', suffix || k))
      ]);
      return { count: Math.max(0, all.count - ex.count), asOf: all.asOf };
    }
    return storeCount(env, { divId, key: k, mcls: code.mcls, lcls: code.lcls }, key('one', suffix || k));
  };
  const [dongC, signguC] = await Promise.all([
    one('adongCd', adongCd, adongCd),
    one('signguCd', signguCd, signguCd)
  ]);
  return {
    block: {
      label: code.label, code: code.mcls || code.lcls,
      dong: dongC ? { name: adongNm || '행정동', count: dongC.count } : null,
      signgu: signguC ? { name: signguNm || '시군구', count: signguC.count } : null,
      asOf: (signguC && signguC.asOf) || (dongC && dongC.asOf) || ''
    }
  };
}

async function handleRadar(env, url) {
  const biz = url.searchParams.get('biz') || 'food';
  const signguCd = url.searchParams.get('signguCd') || '';
  const adongCd = url.searchParams.get('adongCd') || '';
  const label = url.searchParams.get('label') || '';
  const adongNm = url.searchParams.get('adongNm') || '';
  const signguNm = url.searchParams.get('signguNm') || '';
  const now = new Date(Date.now() + 9 * 3600 * 1000);
  const ym = String(now.getUTCFullYear()) + String(now.getUTCMonth() + 1).padStart(2, '0');
  const prev = monthShift(ym, -1), prev2 = monthShift(ym, -2);

  const comp = signguCd
    ? await competitorBlock(env, biz, signguCd, adongCd, adongNm, signguNm)
    : { block: null, note: '동네를 먼저 확인해 주세요.' };

  let tr = { month: prev, count: null, prevMonth: prev2, prevCount: null, recent: [] };
  if (signguCd) {
    const [a, b] = await Promise.all([
      cached('trade-' + signguCd + '-' + prev, 21600, () => trades(env, signguCd, prev, 5)),
      cached('trade-' + signguCd + '-' + prev2, 21600, () => trades(env, signguCd, prev2, 5))
    ]);
    tr = {
      month: prev, count: a.count, prevMonth: prev2, prevCount: b.count,
      recent: (a.items.length ? a.items : b.items).slice(0, 5)
    };
  }

  const ind = await industrySnapshot(env, env.INDPARK_MONTHS);
  const names = (INDPARK_BY_SIGNGU[signguCd] || INDPARK_BY_SIDO[signguCd.slice(0, 2)] || []);
  const byName = {};
  (ind.opRate || []).forEach(x => { byName[x.irsttNm] = { name: x.irsttNm, opRate: numOrNull(x.total) }; });
  (ind.emp || []).forEach(x => {
    if (!byName[x.irsttNm]) byName[x.irsttNm] = { name: x.irsttNm, opRate: null };
    byName[x.irsttNm].emp = numOrNull(x.total);
  });
  const all = Object.values(byName);
  const picked = names.map(n => all.find(c => c.name === n)).filter(Boolean);
  const primary = picked[0] || null;

  const regionGuess = signguCd ? { signguCd, adongCd } : null;
  return json({
    ok: true,
    sample: false,
    asOf: (comp.block && comp.block.asOf) || '',
    region: { label, signguCd, adongCd },
    competitors: comp.block || null,
    trades: tr,
    industry: {
      month: ind.month ? ind.month.slice(0, 4) + '-' + ind.month.slice(4, 6) : '',
      primary,
      complexes: picked
    }
  });
}
function numOrNull(v) {
  const n = Number(String(v == null ? '' : v).replace(/[^0-9.\-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

async function handleCompetitors(env, url) {
  const biz = url.searchParams.get('biz') || 'food';
  const signguCd = url.searchParams.get('signguCd') || '';
  const adongCd = url.searchParams.get('adongCd') || '';
  const code = BIZ_CODE[biz] || BIZ_CODE.food;
  if (code.none) {
    return json({ ok: true, sample: false, bySub: [], byFloor: [], note: '상가업소 데이터에 없는 업종입니다.' });
  }
  const divId = adongCd ? 'adongCd' : 'signguCd';
  const key = adongCd || signguCd;
  if (!key) return json({ ok: false, message: '동네 정보가 필요합니다.' }, 400);
  const [r, all] = await Promise.all([
    storeItems(env, { divId, key, lcls: code.lcls, mcls: code.mcls, rows: 1000 }),
    storeItems(env, { divId, key, rows: 1000 })
  ]);
  let items = r.items;
  if (code.excludeMcls) items = items.filter(x => x.indsMclsCd !== code.excludeMcls);
  /* 동네 업종 구성 — 같은 업종이 동네에서 차지하는 자리 */
  const mixCount = {};
  all.items.forEach(x => {
    const k = x.indsMclsNm || x.indsLclsNm || '기타';
    mixCount[k] = (mixCount[k] || 0) + 1;
  });
  const mix = Object.keys(mixCount).map(k => ({ name: k, count: mixCount[k] }))
    .sort((a, b) => b.count - a.count).slice(0, 6);
  const bySub = {};
  items.forEach(x => {
    const k = x.indsSclsNm || x.indsMclsNm || '기타';
    bySub[k] = (bySub[k] || 0) + 1;
  });
  const subs = Object.keys(bySub).map(k => ({ name: k, count: bySub[k] })).sort((a, b) => b.count - a.count).slice(0, 6);
  const one = items.filter(x => String(x.flrNo || '') === '1').length;
  return json({
    ok: true, sample: false, asOf: r.asOf, total: r.total,
    sampled: items.length < r.total,
    bySub: subs, mix, mixTotal: all.items.length, mixSampled: all.items.length < all.total,
    byFloor: [{ name: '1층', count: one }, { name: '2층 이상', count: Math.max(0, items.length - one) }]
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('origin') || '';
    if (request.method === 'OPTIONS') return withCors(new Response(null, { status: 204 }), env, origin);
    if (request.method !== 'GET') return withCors(json({ ok: false, message: 'GET only' }, 405), env, origin);

    if (!env.DATA_GO_KR_KEY) {
      return withCors(json({ ok: false, message: 'DATA_GO_KR_KEY secret 이 설정되지 않았습니다.' }, 503), env, origin);
    }

    try {
      if (url.pathname === '/health') {
        return withCors(json({ ok: true, keyConfigured: true, service: 'jangsawun-api', time: new Date().toISOString() }), env, origin);
      }
      if (url.pathname === '/api/region') return withCors(await handleRegion(env, url), env, origin);
      if (url.pathname === '/api/radar') return withCors(await handleRadar(env, url), env, origin);
      if (url.pathname === '/api/competitors') return withCors(await handleCompetitors(env, url), env, origin);
      if (url.pathname === '/api/trades') {
        const lawd = url.searchParams.get('lawdCd') || url.searchParams.get('signguCd');
        const ym = url.searchParams.get('dealYmd');
        const rows = Number(url.searchParams.get('numOfRows') || (url.searchParams.get('detail') ? 20 : 5));
        if (!lawd || !ym) return withCors(json({ ok: false, message: 'lawdCd, dealYmd 필요' }, 400), env, origin);
        const data = await cached('trade-' + lawd + '-' + ym + '-' + rows, 21600, () => trades(env, lawd, ym, rows));
        return withCors(json({ ok: true, sample: false, month: ym, count: data.count, recent: data.items }), env, origin);
      }
      if (url.pathname === '/api/industry') {
        const ind = await industrySnapshot(env, url.searchParams.get('months') || env.INDPARK_MONTHS);
        const byName = {};
        (ind.opRate || []).forEach(x => { byName[x.irsttNm] = { name: x.irsttNm, opRate: numOrNull(x.total) }; });
        (ind.emp || []).forEach(x => {
          if (!byName[x.irsttNm]) byName[x.irsttNm] = { name: x.irsttNm, opRate: null };
          byName[x.irsttNm].emp = numOrNull(x.total);
        });
        return withCors(json({ ok: true, sample: false, month: ind.month ? ind.month.slice(0, 4) + '-' + ind.month.slice(4, 6) : '', complexes: Object.values(byName) }), env, origin);
      }
      return withCors(json({ ok: false, message: 'unknown path' }, 404), env, origin);
    } catch (e) {
      const msg = String(e && e.message || e);
      const friendly = /API|parse|fetch|network/i.test(msg) ? '공공데이터 응답을 받지 못했습니다.' : '요청 처리 중 오류가 났습니다.';
      return withCors(json({ ok: false, message: friendly }, 502), env, origin);
    }
  }
};
