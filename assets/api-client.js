/* =========================================================================
   사장님 장사운 — 공공데이터 API 클라이언트 (B2)
   ---------------------------------------------------------------------------
   · GitHub Pages에는 인증키가 없습니다. 이 클라이언트는 프록시(Worker)만 호출합니다.
   · 프록시 미연결·오프라인·오류일 때는 '예시 데이터'로 내려가고, 화면에 그 사실을
     구분해 표시합니다(실데이터와 섞어 보여 주지 않습니다).
   ========================================================================= */
window.JangsaApi = (function () {
  const CFG = window.JANGSAWUN_CONFIG || {};
  const TIMEOUT = 20000; /* 공공데이터가 늦을 때(첫 호출 6~10초) 기다린다 */

  function pickBase() {
    let b = '';
    try {
      const q = new URLSearchParams(location.search).get('api');
      /* ?api= 는 로컬 검증용. 외부 주소로 동네 코드가 새지 않도록 로컬만 허용한다. */
      if (q && /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(q)) b = q;
    } catch (e) { /* 무시 */ }
    if (!b) b = CFG.apiBase || '';
    return String(b).replace(/\/+$/, '');
  }
  const BASE = pickBase();

  const SOURCES = {
    stores: '소상공인시장진흥공단_상가(상권)정보',
    trades: '국토교통부_상업업무용 부동산 매매 실거래가',
    industry: '한국산업단지공단_산업동향조사'
  };

  /* ---------- 예시 데이터 (프록시 미연결 시) ----------
     값은 실제 응답에서 확인한 천안시 동남구 표본을 바탕으로 만든 '예시'입니다. */
  const DEMO_COUNTS = {
    food: { dong: 567, signgu: 3735, label: '음식점', code: 'I2' },
    cafe: { dong: 114, signgu: 657, label: '카페', code: 'I212' },
    retail: { dong: 497, signgu: 3929, label: '소매', code: 'G2' },
    beauty: { dong: 190, signgu: 899, label: '이용·미용', code: 'S207' }
  };

  function demoFor(biz) {
    const c = DEMO_COUNTS[biz] || DEMO_COUNTS.food;
    return {
      ok: true,
      sample: true,
      asOf: '2026-09',
      region: {
        label: '충청남도 천안시 동남구 청룡동 (청당동 일대)',
        signguNm: '천안시 동남구',
        adongNm: '청룡동',
        signguCd: '44131',
        adongCd: '44131580',
        resolved: false
      },
      competitors: {
        code: c.code, label: c.label,
        dong: { name: '청룡동', count: c.dong },
        signgu: { name: '천안시 동남구', count: c.signgu },
        asOf: '2026-09'
      },
      trades: {
        month: '202611', count: 13, prevMonth: '202610', prevCount: 25,
        recent: [
          { umd: '청당동', amountMan: 45771, use: '제1종근린생활', area: 413.35, ym: '2026-10' },
          { umd: '청당동', amountMan: 41000, use: '제2종근린생활', area: 296.65, ym: '2026-10' },
          { umd: '구성동', amountMan: 78000, use: '업무시설', area: 520.1, ym: '2026-10' }
        ],
        asOf: '202611'
      },
      industry: {
        month: '2024-03',
        complexes: [
          { name: '천안외국인투자지역', opRate: 69.4, emp: 4668 },
          { name: '천안 테크노파크 일반산업단지', opRate: 75.6, emp: null },
          { name: '천안5산단외국인투자지역', opRate: 100.0, emp: 78 },
          { name: '아산국가산업단지(고대부곡지구)', opRate: 69.3, emp: 4767 }
        ],
        primary: null,
        asOf: '2024-03'
      }
    };
  }
  function demoDetail(kind, biz) {
    const base = demoFor(biz);
    if (kind === 'competitors') {
      return {
        ok: true, sample: true,
        bySub: [
          { name: '카페', count: 46 }, { name: '커피전문점', count: 31 },
          { name: '제과점', count: 12 }, { name: '아이스크림', count: 9 }
        ],
        byFloor: [{ name: '1층', count: 88 }, { name: '2층 이상', count: 18 }],
        asOf: base.competitors.asOf
      };
    }
    if (kind === 'trades') {
      return { ok: true, sample: true, recent: base.trades.recent, month: base.trades.month };
    }
    return { ok: true, sample: true, month: base.industry.month, complexes: base.industry.complexes };
  }

  /* ---------- 호출 ---------- */
  function qs(obj) {
    const p = new URLSearchParams();
    Object.keys(obj || {}).forEach(k => {
      const v = obj[k];
      if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
    });
    return p.toString();
  }

  async function get(path, params) {
    if (!BASE) return { status: 'unconfigured', message: '프록시 미연결' };
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), TIMEOUT);
    try {
      const res = await fetch(BASE + path + '?' + qs(params), {
        signal: ctrl.signal, headers: { accept: 'application/json' }, cache: 'no-store'
      });
      if (!res.ok) return { status: 'error', message: 'API 응답 오류 (' + res.status + ')' };
      const data = await res.json();
      if (!data || data.ok !== true) return { status: 'error', message: (data && data.message) || 'API 응답 형식 오류' };
      return { status: 'live', data };
    } catch (e) {
      const offline = (typeof navigator !== 'undefined' && navigator.onLine === false);
      return { status: offline ? 'offline' : 'error', message: offline ? '오프라인' : '프록시 연결 실패' };
    } finally {
      clearTimeout(timer);
    }
  }

  /* ---------- 공개 API ---------- */
  async function region(p) {
    const r = await get('/api/region', p);
    if (r.status === 'live') return r;
    return {
      status: r.status,
      message: r.message,
      data: {
        ok: true, sample: true, resolved: false,
        candidates: [],
        note: '동네를 확인하지 못해 시군구 기준 예시로 보여 드립니다.'
      }
    };
  }

  async function radar(p) {
    const r = await get('/api/radar', p);
    if (r.status === 'live') return r;
    return { status: r.status, message: r.message, data: demoFor(p.biz) };
  }

  async function detail(kind, p) {
    const path = kind === 'competitors' ? '/api/competitors'
      : kind === 'trades' ? '/api/trades' : '/api/industry';
    const r = await get(path, Object.assign({}, p, { detail: 1 }));
    if (r.status === 'live') return r;
    return { status: r.status, message: r.message, data: demoDetail(kind, p.biz) };
  }

  function statusLabel(status) {
    return {
      live: '실데이터',
      unconfigured: '예시 데이터 · 프록시 미연결',
      offline: '예시 데이터 · 오프라인',
      error: '예시 데이터 · 연결 오류'
    }[status] || '예시 데이터';
  }

  return { base: BASE, configured: !!BASE, sources: SOURCES, region, radar, detail, demoFor, statusLabel };
})();
