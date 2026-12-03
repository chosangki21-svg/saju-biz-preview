/* =========================================================================
   부자되는 사장님 운세 — B1
   무가입 체험 · 만세력(60갑자 일진·십성) 실제 계산 · 업종 맞춤 해석
   · 오늘의 가게 체크 · 부적 PNG 저장 · 카톡 공유(링크로 받은 사람도 자기 부적)
   ========================================================================= */
(function () {
'use strict';

/* =========================================================
   1. 유틸
   ========================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const mod = (n, m) => ((n % m) + m) % m;
const pad2 = n => String(n).padStart(2, '0');

function hash32(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length) % arr.length];
function pickN(rng, arr, n) {
  const c = arr.slice(), out = [];
  while (out.length < n && c.length) out.push(c.splice(Math.floor(rng() * c.length), 1)[0]);
  return out;
}
const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const ymd = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const dstr = d => `${d.getMonth() + 1}월 ${d.getDate()}일(${DOW[d.getDay()]})`;
const dateLabel = d => `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${DOW[d.getDay()]}요일`;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------------------------------------------------------
   받침 조사 — 업종·동네처럼 화면에서 정해지는 말 뒤에 붙는 조사를 고른다
   카페 → 카페가 / 음식점 → 음식점이 / 소매/매장 → 소매/매장이 /
   미용/서비스 → 미용/서비스가 / 온라인/기타 → 온라인/기타가
   --------------------------------------------------------- */
const JOSA_PAIRS = {
  '이/가': ['이', '가'], '은/는': ['은', '는'], '을/를': ['을', '를'],
  '과/와': ['과', '와'], '으로/로': ['으로', '로'], '이에요/예요': ['이에요', '예요']
};
const DIGIT_JONG = [1, 8, 0, 1, 0, 0, 1, 8, 8, 0];   /* 영 일 이 삼 사 오 육 칠 팔 구 */
const LATIN_JONG = { l: 8, m: 1, n: 1, r: 8, b: 1, k: 1, g: 1, d: 1, t: 1, p: 1, c: 1, s: 1, x: 1, z: 1 };
function jongOf(word) {
  const w = String(word == null ? '' : word);
  for (let i = w.length - 1; i >= 0; i--) {
    const ch = w.charAt(i), code = ch.charCodeAt(0);
    if (code >= 0xAC00 && code <= 0xD7A3) return (code - 0xAC00) % 28;   /* 한글 음절의 종성 */
    if (/[0-9]/.test(ch)) return DIGIT_JONG[Number(ch)];
    if (/[a-zA-Z]/.test(ch)) { const v = LATIN_JONG[ch.toLowerCase()]; return v == null ? 0 : v; }
  }
  return 0;
}
function josa(word, pair) {
  const forms = JOSA_PAIRS[pair] || JOSA_PAIRS['이/가'];
  const jong = jongOf(word);
  if (pair === '으로/로') return (jong === 0 || jong === 8) ? forms[1] : forms[0];
  return jong === 0 ? forms[1] : forms[0];
}

/* =========================================================
   1-B. B2 공통 상수 · 음력 변환 · 설정
   ========================================================= */
const CFG = window.JANGSAWUN_CONFIG || {};
const API = window.JangsaApi || null;

/* 12직성 — 쉬운 말 설명 */
const SHIN_DESC = {
  建: '새로 시작하기보다 세우고 준비하는 날',
  除: '묵은 것을 정리하고 훑어내기 좋은 날',
  滿: '채우고 더하는 날, 과해지지 않게',
  平: '평온하게 흘러가는 날, 무리하지 않기',
  定: '약속·계약을 굳히기 좋은 날',
  執: '붙잡고 마무리하는 날',
  破: '깨지는 날, 계약·서명은 피하기',
  危: '조심조심, 확인이 필요한 날',
  成: '이루고 마무리하는 날, 결실',
  收: '거둔 것을 챙기는 날',
  開: '열고 시작하기 좋은 날',
  閉: '닫고 정리하는 날, 새 일은 다음에'
};

const SIDO = [
  { cd: '11', nm: '서울특별시' }, { cd: '26', nm: '부산광역시' }, { cd: '27', nm: '대구광역시' },
  { cd: '28', nm: '인천광역시' }, { cd: '29', nm: '광주광역시' }, { cd: '30', nm: '대전광역시' },
  { cd: '31', nm: '울산광역시' }, { cd: '36', nm: '세종특별자치시' }, { cd: '41', nm: '경기도' },
  { cd: '51', nm: '강원특별자치도' }, { cd: '43', nm: '충청북도' }, { cd: '44', nm: '충청남도' },
  { cd: '45', nm: '전북특별자치도' }, { cd: '46', nm: '전라남도' }, { cd: '47', nm: '경북특별자치도' },
  { cd: '48', nm: '경상남도' }, { cd: '50', nm: '제주특별자치도' }
];

/* 음력 → 양력 변환 테이블 (1930~2029, 한국천문연구원 음양력 기준으로 생성)
   연도당 5자리 hex: [0] 윤달월(0이면 없음) [1..3] 월별 30일 비트 [4] 윤달 30일 여부 */
const LUNAR = {
  start: 1930, end: 2029, base: '1930-01-30',
  t: '66a60052700a570595610ada006d4037511074907b1310a930052b0651b1096d00b6a04da410ba400b4902d4b00a9507aab0052d00aad05aaa10db200da403ea110d4a08d9500a96005560657500ad5006d20475500ea500e4a0364e00a9b07ad60056a00b5905bb2007520072504b2b00a4b089ab002ad0056b065a910da900d9204d9500d250ae4d00a56002b606aed006d400da905ed200e9200d260352e00a57089b600b5a006d405769007490069304a970052b00a5b02aae0036a07dd500ba400b4905d5300a950052d0352d10aad09baa005d200da505eaa00d4a00a9504a9d0055600ab502ad6006d20676500ea500e4a0565600c9b0'
};
function lunarRow(y) {
  if (!Number.isFinite(y) || y < LUNAR.start || y > LUNAR.end) return null;
  const i = (y - LUNAR.start) * 5;
  if (i + 5 > LUNAR.t.length) return null;
  return {
    leap: parseInt(LUNAR.t.charAt(i), 16),
    bits: parseInt(LUNAR.t.substring(i + 1, i + 4), 16),
    leapBig: parseInt(LUNAR.t.charAt(i + 4), 16) ? 30 : 29
  };
}
function lunarLeapMonth(y) { const r = lunarRow(y); return r ? r.leap : 0; }
function lunarToSolar(y, m, d, leap) {
  const row = lunarRow(y);
  if (!row) return null;
  if (!(m >= 1 && m <= 12)) return null;
  if (leap && row.leap !== m) return null;
  const maxD = leap ? row.leapBig : ((row.bits >> (m - 1)) & 1 ? 30 : 29);
  if (!(d >= 1 && d <= 30)) return null;
  if (d > maxD) return null;
  let days = 0;
  for (let yy = LUNAR.start; yy < y; yy++) {
    const r = lunarRow(yy);
    let n = 0;
    for (let k = 0; k < 12; k++) n += (r.bits >> k) & 1 ? 30 : 29;
    if (r.leap) n += r.leapBig;
    days += n;
  }
  for (let mm = 1; mm < m; mm++) days += (row.bits >> (mm - 1)) & 1 ? 30 : 29;
  if (leap) days += (row.bits >> (m - 1)) & 1 ? 30 : 29;
  const base = new Date(LUNAR.base + 'T00:00:00');
  const out = new Date(base.getFullYear(), base.getMonth(), base.getDate() + days + d - 1);
  return out;
}
function isoOf(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }

/* 제휴 링크 — 딥링크가 설정되면 그대로, 없으면 쿠팡 검색으로 연결(제휴 표시) */
function affilLink(id) {
  const A = (CFG.affiliate || {});
  const item = (A.items || {})[id];
  if (item && item.url) return { url: item.url, title: item.title, tracked: true };
  if (!item) return null;
  const base = (A.coupang && A.coupang.searchBase) || 'https://www.coupang.com/np/search?q=';
  return { url: base + encodeURIComponent(item.q || item.title), title: item.title, tracked: false };
}


/* 한국시간(UTC+9) 기준 오늘 */
function kstParts(now) {
  const base = now || new Date();
  const k = new Date(base.getTime() + 9 * 3600 * 1000);
  return { y: k.getUTCFullYear(), m: k.getUTCMonth() + 1, d: k.getUTCDate(), dow: k.getUTCDay(), h: k.getUTCHours() };
}
function kstToday() { const p = kstParts(); return new Date(p.y, p.m - 1, p.d); }
function kstYmd() { const p = kstParts(); return `${p.y}-${pad2(p.m)}-${pad2(p.d)}`; }

/* =========================================================
   2. 만세력 — 천간·지지·60갑자·십성
   ========================================================= */
const STEMS = [
  { ch: '甲', kr: '갑', el: '목', yang: true }, { ch: '乙', kr: '을', el: '목', yang: false },
  { ch: '丙', kr: '병', el: '화', yang: true }, { ch: '丁', kr: '정', el: '화', yang: false },
  { ch: '戊', kr: '무', el: '토', yang: true }, { ch: '己', kr: '기', el: '토', yang: false },
  { ch: '庚', kr: '경', el: '금', yang: true }, { ch: '辛', kr: '신', el: '금', yang: false },
  { ch: '壬', kr: '임', el: '수', yang: true }, { ch: '癸', kr: '계', el: '수', yang: false }
];
const BRANCHES = [
  { ch: '子', kr: '자', animal: '쥐', from: 23 }, { ch: '丑', kr: '축', animal: '소', from: 1 },
  { ch: '寅', kr: '인', animal: '호랑이', from: 3 }, { ch: '卯', kr: '묘', animal: '토끼', from: 5 },
  { ch: '辰', kr: '진', animal: '용', from: 7 }, { ch: '巳', kr: '사', animal: '뱀', from: 9 },
  { ch: '午', kr: '오', animal: '말', from: 11 }, { ch: '未', kr: '미', animal: '양', from: 13 },
  { ch: '申', kr: '신', animal: '원숭이', from: 15 }, { ch: '酉', kr: '유', animal: '닭', from: 17 },
  { ch: '戌', kr: '술', animal: '개', from: 19 }, { ch: '亥', kr: '해', animal: '돼지', from: 21 }
];
/* 지장간 — 앞의 글자를 정기(主)로 본다 */
const HIDDEN = {
  '子': ['癸'], '丑': ['己', '癸', '辛'], '寅': ['甲', '丙', '戊'], '卯': ['乙'],
  '辰': ['戊', '乙', '癸'], '巳': ['丙', '庚', '戊'], '午': ['丁', '己'], '未': ['己', '丁', '乙'],
  '申': ['庚', '壬', '戊'], '酉': ['辛'], '戌': ['戊', '辛', '丁'], '亥': ['壬', '甲']
};
const EL_KR = { 목: '나무(木)', 화: '불(火)', 토: '흙(土)', 금: '쇠(金)', 수: '물(水)' };
const SAENG = { 목: '화', 화: '토', 토: '금', 금: '수', 수: '목' };
const GEUK = { 목: '토', 토: '수', 수: '화', 화: '금', 금: '목' };

/* 12신살(12직성) */
const SHIN12 = ['建', '除', '滿', '平', '定', '執', '破', '危', '成', '收', '開', '閉'];
const SHIN_KR = { 建: '건', 除: '제', 滿: '만', 平: '평', 定: '정', 執: '집', 破: '파', 危: '위', 成: '성', 收: '수', 開: '개', 閉: '폐' };
const SHIN_BONUS = { 成: 9, 開: 7, 定: 5, 除: 4, 執: 3, 危: 1, 收: 2, 平: 0, 滿: -1, 建: -2, 閉: -6, 破: -8 };
const GOOD_SHIN = [1, 4, 5, 8, 9, 10]; // 除 定 執 成 收 開

function jdn(y, m, d) {
  const a = Math.floor((14 - m) / 12);
  const y2 = y + 4800 - a;
  const m2 = m + 12 * a - 3;
  return d + Math.floor((153 * m2 + 2) / 5) + 365 * y2 + Math.floor(y2 / 4)
    - Math.floor(y2 / 100) + Math.floor(y2 / 400) - 32045;
}
/* 절기 근사일 (월지 산출용 · 오차 ±1일) */
const TERM_DAY = [6, 4, 6, 5, 6, 6, 7, 8, 8, 8, 7, 7];

function pillars(d) {
  const y = d.getFullYear(), m = d.getMonth() + 1, day = d.getDate();
  const di = mod(jdn(y, m, day) + 49, 60);
  const dayS = di % 10, dayB = di % 12;
  let yy = y;
  if (m < 2 || (m === 2 && day < 4)) yy = y - 1;           // 입춘 기준
  const yearS = mod(yy - 4, 10), yearB = mod(yy - 4, 12);
  const monthB = day >= TERM_DAY[m - 1] ? mod(m, 12) : mod(m - 1, 12);
  const monthS = mod((mod(yearS, 5) * 2 + 2) + mod(monthB - 2, 12), 10);
  const shinIndex = mod(dayB - monthB, 12);
  return {
    year: { s: yearS, b: yearB }, month: { s: monthS, b: monthB }, day: { s: dayS, b: dayB },
    index: di, shinIndex, shin: SHIN12[shinIndex]
  };
}
function hourPillar(dayStem, branchIdx) {
  return { s: mod(mod(dayStem, 5) * 2 + branchIdx, 10), b: branchIdx };
}
/* 십성: 일간(dayStem)에서 본 다른 천간의 관계 */
function tenGod(dayStem, otherStem) {
  const d = STEMS[dayStem], o = STEMS[otherStem];
  const same = d.yang === o.yang;
  if (d.el === o.el) return same ? '비견' : '겁재';
  if (SAENG[d.el] === o.el) return same ? '식신' : '상관';
  if (GEUK[d.el] === o.el) return same ? '편재' : '정재';
  if (GEUK[o.el] === d.el) return same ? '편관' : '정관';
  return same ? '편인' : '정인';
}
const TEN_GROUP = { 비견: '비겁', 겁재: '비겁', 식신: '식상', 상관: '식상', 편재: '재성', 정재: '재성', 편관: '관성', 정관: '관성', 편인: '인성', 정인: '인성' };
const TEN_KR = {
  비견: '비견 · 나와 같은 기운', 겁재: '겁재 · 경쟁과 나눔',
  식신: '식신 · 표현과 먹을 복', 상관: '상관 · 재주와 말',
  편재: '편재 · 크게 드나드는 돈', 정재: '정재 · 착실한 돈',
  편관: '편관 · 압박과 돌파', 정관: '정관 · 질서와 신뢰',
  편인: '편인 · 남다른 정보', 정인: '정인 · 배움과 보호'
};
const TEN_WEIGHT = { 정재: 7, 편재: 5, 정관: 4, 편관: 2, 정인: 4, 편인: 2, 식신: 5, 상관: 3, 비견: 1, 겁재: -1 };

/* 오행 관계 점수 */
function relBonus(fromEl, toEl) {
  if (fromEl === toEl) return 5;
  if (SAENG[fromEl] === toEl) return 9;   // 내가 생해 줌
  if (SAENG[toEl] === fromEl) return 6;   // 받는 쪽
  if (GEUK[fromEl] === toEl) return -6;   // 내가 극함
  if (GEUK[toEl] === fromEl) return -5;   // 극을 당함
  return 0;
}
/* 천간 관계: 합(合)/충(沖) — 10간은 |차이| 5가 합, 6이 충 */
function stemPair(a, b) {
  const d = Math.abs(a - b);
  if (d === 5) return { type: '합', score: 4, note: '천간이 합을 이뤄 일이 부드럽게 풀립니다.' };
  if (d === 6) return { type: '충', score: -4, note: '천간이 충하는 날, 감정적인 연락은 한 번 더 두고 보내세요.' };
  return { type: '', score: 0, note: '' };
}
/* 지지 관계: 육합·삼합·충 */
const YUKHAP = [[0, 1], [2, 11], [3, 10], [4, 9], [5, 8], [6, 7]];
function branchPair(a, b) {
  if (mod(a - b, 12) === 6) return { type: '충', score: -7, note: '사장님 일지와 오늘 일지가 충합니다. 일정 변동·말실수를 조심하세요.' };
  for (const [x, y] of YUKHAP) {
    if ((a === x && b === y) || (a === y && b === x)) return { type: '육합', score: 5, note: '사장님 일지와 오늘 일지가 육합입니다. 사람을 만나고 다지는 데 좋습니다.' };
  }
  if (mod(a - b, 12) === 0) return { type: 'same', score: 2, note: '오늘 일지가 사장님 일지와 같습니다. 같은 자리에서 힘이 실립니다.' };
  return { type: '', score: 0, note: '' };
}

/* 내 사주 (생년월일 + 선택 시간) */
function myChart(profile) {
  if (!profile || !/^\d{4}-\d{2}-\d{2}$/.test(profile.birth || '')) return null;
  const [y, m, d] = profile.birth.split('-').map(Number);
  if (!y || !m || !d) return null;
  const birth = new Date(y, m - 1, d);
  if (isNaN(birth.getTime())) return null;
  const P = pillars(birth);
  let hour = null;
  if (profile.time !== 'unknown' && profile.time !== '' && profile.time != null) {
    const bi = Number(profile.time);
    if (bi >= 0 && bi <= 11) hour = hourPillar(P.day.s, bi);
  }
  return { ...P, hour, birth };
}

/* =========================================================
   3. 업종 데이터 (6종)
   ========================================================= */
const BIZ = {
  food: {
    label: '음식점', el: '화', ch: '火', sub: '주방·회전',
    metrics: ['점심 회전', '재료 회전', '주방 화력', '단골 재방문'],
    advice: [
      '점심 회전이 곧 오늘의 매출입니다. 11시 20분 전에 세팅을 끝내 두세요.',
      '신메뉴는 오늘 손님 세 분께 먼저 내보면 반응이 정확히 나옵니다.',
      '배달 앱 메뉴 사진 한 장만 바꿔도 주문이 붙는 날입니다.',
      '단골에게 안부 문자 한 통, 오늘 가장 싼 마케팅입니다.',
      '홀 동선 한 곳만 정리해도 회전이 눈에 띄게 달라집니다.',
      '재료 소진이 빠른 메뉴를 앞에 세우면 하루 마감이 가벼워집니다.'
    ],
    caution: [
      '재고 확인 없는 즉흥 발주는 오늘 금물입니다.',
      '바쁜 시간대에 직원을 지적하면 하루 전체가 흔들립니다.',
      '할인 쿠폰을 한꺼번에 뿌리면 단골의 가격 기준이 무너집니다.',
      '화력이 남는다고 메뉴를 갑자기 늘리지 마세요.',
      '주방 온도·위생 점검을 건너뛰면 클레임으로 돌아옵니다.'
    ],
    action: [
      '11시 전 밑반찬·재료 세팅 끝내기',
      '주방 발주는 오전에 마무리',
      '배달 메뉴 사진 1장 교체',
      '홀 동선 한 곳만 정리',
      '점심 손님 세 분께 신메뉴 반응 묻기',
      '단골 5명에게 안부 문자'
    ],
    hours: [
      '점심 피크 직전 준비가 매출을 가릅니다.',
      '회전이 풀리는 시간, 인력 한 명을 더 붙이세요.',
      '저녁 첫 손님을 기다리는 대신 예약 전화를 먼저 돌려 보세요.'
    ],
    checks: [
      { id: 'food-1', text: '배달앱에 품절 메뉴가 그대로 떠 있는지 확인하기' },
      { id: 'food-2', text: '오늘 점심에 쓸 재료 수량을 한 번 세어 보기' },
      { id: 'food-3', text: '냉장고 선반 한 칸 비우고 유통기한 확인하기' },
      { id: 'food-4', text: '홀 테이블 물·반찬 그릇 상태 한 번 훑어보기' },
      { id: 'food-5', text: '단골 한 분께 오늘의 메뉴 문자로 알려 주기' },
      { id: 'food-6', text: '배달 리뷰에 답글 하나 남기기' },
      { id: 'food-7', text: '주방 배수구·환풍기 상태 30초만 점검하기' },
      { id: 'food-8', text: '카드 단말기·영수증 용지 잔량 확인하고 오픈하기' }
    ]
  },
  cafe: {
    label: '카페', el: '수', ch: '水', sub: '테이크아웃·음료',
    metrics: ['테이크아웃 동선', '시즌 음료', '객단가', '재방문'],
    advice: [
      '오전 테이크아웃 동선이 오늘 매출을 가릅니다. 8시 30분에 원두를 먼저 내리세요.',
      '시즌 음료 한 잔을 추천 메뉴로 올려 보세요. 오늘은 반응이 좋습니다.',
      '카운터 앞 굿즈 진열만 바꿔도 객단가가 올라갑니다.',
      '인스타에 오늘의 컵 한 장, 그것으로 오늘 광고는 충분합니다.',
      '단골의 "늘 마시던 것"을 먼저 물어보는 날입니다. 그게 재방문입니다.'
    ],
    caution: [
      '당일 레시피를 크게 바꾸면 단골 입맛이 흔들립니다.',
      'SNS 이벤트를 남발하면 팔로우만 늘고 단골은 줄어듭니다.',
      '재고가 많은 원두를 또 주문하지 마세요.',
      '교육 없는 신메뉴 출시는 클레임으로 돌아옵니다.',
      '얼음·우유 재고를 오픈 전에 확인하지 않으면 피크에 끊깁니다.'
    ],
    action: [
      '오픈 전 원두·우유·얼음 세팅',
      '시즌 음료 추천 배치',
      '포장 주문 동선 정리',
      '굿즈·원두 소매 진열 손보기',
      '오늘의 컵 사진 1장 올리기',
      '단골에게 시즌 음료 한 잔 권하기'
    ],
    hours: [
      '오픈 직후 첫 30분이 단골을 만듭니다.',
      '오후 나른한 시간, 시즌 음료 시음으로 전환을 만드세요.',
      '퇴근 시간 테이크아웃, 포장대를 미리 세팅하세요.'
    ],
    checks: [
      { id: 'cafe-1', text: '지도에 등록된 오늘 영업시간이 맞는지 확인하기' },
      { id: 'cafe-2', text: '오늘 시즌 음료에 들어갈 재료가 다 있는지 확인하기' },
      { id: 'cafe-3', text: '카운터 앞 굿즈·원두 가격표가 맞는지 확인하기' },
      { id: 'cafe-4', text: '테이크아웃 컵·홀더 재고 세어 보기' },
      { id: 'cafe-5', text: '오늘의 원두 배합을 직원과 한 번 맞춰 보기' },
      { id: 'cafe-6', text: '포장 주문 알림음이 켜져 있는지 확인하기' },
      { id: 'cafe-7', text: '우유 대체 음료 재고 확인하기' }
    ]
  },
  retail: {
    label: '소매/매장', el: '금', ch: '金', sub: '진열·재고',
    metrics: ['진열 노출', '재고 회전', '객단가', '단골 구매'],
    advice: [
      '눈에 잘 띄는 진열 한 곳이 오늘 매출을 만듭니다. 입구 코너부터 보세요.',
      '재고 회전이 좋은 상품을 앞으로 당기세요. 오늘 잘 팔립니다.',
      '가격표를 정리하는 것만으로 구매 결정이 빨라집니다.',
      '단골에게 입고 소식을 알리면 오늘 안에 발길이 옵니다.',
      '계산대 앞 소액 상품 하나만 바꿔도 객단가가 달라집니다.'
    ],
    caution: [
      '경쟁사 가격에 즉흥적으로 맞추면 마진만 잃습니다.',
      '교환·반품 규정을 그 자리에서 바꾸면 나중에 분쟁이 됩니다.',
      '과감한 재고 확대 발주는 오늘 미루세요.',
      '계산대 앞 무계획 할인은 객단가를 깎습니다.',
      '재고 0인 상품을 진열대에 그대로 두지 마세요.'
    ],
    action: [
      '입구 진열 1곳 교체',
      '가격표·POP 정리',
      '회전 좋은 상품 전면 배치',
      '단골 입고 알림 보내기',
      '재고 0 상품 진열대에서 빼기',
      '계산대 앞 소액 상품 손보기'
    ],
    hours: [
      '오전 손님이 적을 때 진열을 바꾸면 하루가 달라집니다.',
      '점심 이후 첫 손님에게 추천을 붙여 보세요.',
      '퇴근길 손님, 계산대 앞 소액 상품을 손보세요.'
    ],
    checks: [
      { id: 'retail-1', text: '입구 진열 한 곳 바꿔 보기' },
      { id: 'retail-2', text: '가격표와 실제 판매가가 같은지 5개만 확인하기' },
      { id: 'retail-3', text: '오늘 입고된 상품이 판매 시스템에 등록됐는지 확인하기' },
      { id: 'retail-4', text: '재고 0인 상품이 진열대에 없는지 확인하기' },
      { id: 'retail-5', text: '단골 한 명에게 입고 알림 보내기' },
      { id: 'retail-6', text: '카드 단말·현금 시재 확인하고 오픈하기' }
    ]
  },
  factory: {
    label: '제조/공장', el: '토', ch: '土', sub: '설비·납기',
    metrics: ['설비 가동', '불량률', '납기', '재고'],
    advice: [
      '흙의 기운이 두터운 날, 설비를 세우고 공정을 다지는 데 좋습니다.',
      '불량 원인 로그를 한 번 훑으면 오늘 생산이 안정됩니다.',
      '작업 표준서 한 장을 현장에 붙이는 것만으로 재작업이 줄어듭니다.',
      '납품처에 생산 일정을 먼저 알리면 오늘 클레임을 막습니다.',
      '원자재 입고일과 생산 계획을 나란히 놓고 보면 병목이 보입니다.'
    ],
    caution: [
      '설비 점검을 건너뛰고 무리하게 라인을 돌리지 마세요.',
      '작업자 교육 없이 공정을 바꾸면 불량이 늘어납니다.',
      '원자재 단가가 흔들리는 날엔 즉흥 구매를 미루세요.',
      '납기 약속을 확인 없이 앞당겨 잡지 마세요.',
      '안전 점검 항목을 형식적으로 넘기지 마세요.'
    ],
    action: [
      '라인 시작 전 설비 점검 10분',
      '불량 로그 1건 원인 메모',
      '작업 표준서 1장 현장 게시',
      '원자재 재고 3종 확인',
      '납품 일정 확인 전화 1건',
      '안전 보호구 착용 상태 확인'
    ],
    hours: [
      '오전 첫 생산 전 점검이 하루 불량률을 가릅니다.',
      '점심 교대 시간, 인수인계를 한 줄로 남기세요.',
      '마감 전 생산 수량과 납품 수량을 맞춰 보세요.'
    ],
    checks: [
      { id: 'factory-1', text: '오늘 첫 생산 전에 설비 점검표에 서명했는지 확인하기' },
      { id: 'factory-2', text: '불량 로그에서 어제 발생 1건의 원인 확인하기' },
      { id: 'factory-3', text: '원자재 3종의 재고와 입고 예정일 확인하기' },
      { id: 'factory-4', text: '현장 작업 표준서가 최신본인지 확인하기' },
      { id: 'factory-5', text: '납품 예정 수량과 오늘 생산량이 맞는지 확인하기' },
      { id: 'factory-6', text: '안전 보호구 착용 상태 한 번 둘러보기' }
    ]
  },
  beauty: {
    label: '미용/서비스', el: '목', ch: '木', sub: '예약·재방문',
    metrics: ['예약 밀도', '재방문 예약', '견적 마감', '소개'],
    advice: [
      '예약 사이 빈 시간을 정리하면 오늘 하루가 두 배로 남습니다.',
      '재방문 예약을 그 자리에서 잡으세요. 오늘은 잘 받아집니다.',
      '작업 견적은 오전에 정리해 두면 오후가 편합니다.',
      '기존 고객 한 분께 안부를 물으면 새 소개가 붙습니다.',
      '새 시술·서비스는 단골 한 분에게 먼저 보여 주세요. 오늘 반응이 정확합니다.'
    ],
    caution: [
      '무리하게 일정을 더 받으면 다음 손님 응대가 흐트러집니다.',
      '견적을 습관적으로 깎으면 단골의 가격 기준이 무너집니다.',
      '작업 중 즉흥 일정 변경은 노쇼를 부릅니다.',
      '후기 대응을 미루면 다음 예약이 줄어듭니다.',
      '제품 유통기한과 도구 소독을 건너뛰지 마세요.'
    ],
    action: [
      '오전 예약 확정 전화',
      '현장에서 다음 예약 잡기',
      '견적·일정 오전 정리',
      '장비·도구 점검 10분',
      '후기 1건에 답글 달기',
      '안 오신 손님 한 분께 안내 남기기'
    ],
    hours: [
      '오전 첫 예약 전 준비가 하루를 결정합니다.',
      '점심 전 빈 시간에 견적을 정리하세요.',
      '마감 전 재방문 예약을 한 건 더 잡아 보세요.'
    ],
    checks: [
      { id: 'beauty-1', text: '오늘 예약자에게 확정 안내를 보냈는지 확인하기' },
      { id: 'beauty-2', text: '사용할 제품·도구가 소독되어 있는지 확인하기' },
      { id: 'beauty-3', text: '오늘 첫 손님 전에 예약표와 금액 다시 확인하기' },
      { id: 'beauty-4', text: '다음 예약을 잡지 않은 손님 한 명에게 안내 남기기' },
      { id: 'beauty-5', text: '네이버·카카오 채널 영업시간이 오늘과 맞는지 확인하기' },
      { id: 'beauty-6', text: '후기 한 건에 답글 달기' }
    ]
  },
  online: {
    label: '온라인/기타', el: '금', ch: '金', sub: '상세·광고',
    metrics: ['상품 상세', '광고 효율', '객단가', '재구매'],
    advice: [
      '상품 상세 첫 문장만 고쳐도 전환이 달라지는 날입니다.',
      '오늘 올린 콘텐츠는 사흘 뒤 주문으로 돌아옵니다. 하나만 끝내세요.',
      '광고 예산은 넓히기보다 잘 되는 소재에 몰아 주세요.',
      '장바구니 이탈 고객에게 알림 한 번, 오늘은 효과가 있습니다.',
      '배송 안내 문구를 손보면 문의가 줄어듭니다.'
    ],
    caution: [
      '새 채널을 한꺼번에 열면 어느 것도 안 됩니다.',
      '무계획 광고 예산 증액은 돈만 태웁니다.',
      '재고 없는 상품을 노출하면 취소·클레임이 붙습니다.',
      '하루에 여러 번 가격을 바꾸면 신뢰가 떨어집니다.',
      '주문 폭주에 송장 입력을 미루면 후기가 나빠집니다.'
    ],
    action: [
      '대표 상품 상세 첫 문장 교체',
      '잘 되는 광고 소재 1개에 집중',
      '장바구니 이탈 알림 발송',
      '배송 안내 문구 점검',
      '오늘 주문 송장 입력 마감',
      '재고 0 상품 노출 정리'
    ],
    hours: [
      '오전에 올린 콘텐츠가 저녁 주문으로 이어집니다.',
      '점심시간 모바일 유입, 광고를 그때 맞춰 보세요.',
      '저녁 8시 이후 전환이 오릅니다. 알림을 그때 보내세요.'
    ],
    checks: [
      { id: 'online-1', text: '대표 상품 상세 첫 문장 한 번 읽어 보기' },
      { id: 'online-2', text: '재고 0 상품이 노출 중인지 확인하기' },
      { id: 'online-3', text: '오늘 들어온 주문의 송장 입력 여부 확인하기' },
      { id: 'online-4', text: '배송·교환 안내 문구가 최신인지 확인하기' },
      { id: 'online-5', text: '장바구니 이탈 고객에게 알림 1회 보내기' },
      { id: 'online-6', text: '오늘 쓴 광고비와 주문 수 확인하기' }
    ]
  }
};
const BIZ_ORDER = ['food', 'cafe', 'retail', 'factory', 'beauty', 'online'];

/* 화면 버튼에 쓰는 짧은 이름 (목록은 B5 요구: 음식점·카페·소매·제조·미용·온라인) */
const BIZ_SHORT = { food: '음식점', cafe: '카페', retail: '소매', factory: '제조', beauty: '미용', online: '온라인' };

/* 업종을 아직 고르지 않은 사장님 — 업종에 기대지 않는 공통 운세·가게 체크.
   B5: 입력 0개로도 오늘 부적과 가게 챙길 일이 나와야 한다. */
const COMMON_BIZ = {
  label: '우리 가게', el: null, ch: '店', sub: '업종 공통',
  metrics: ['오늘 할 일', '손님 응대', '재고', '단골'],
  advice: [
    '오늘 우리 가게에서 하나만 바꿔 보세요. 작은 변화가 손님 눈에 먼저 띕니다.',
    '오늘 들어온 문의·주문은 그 자리에서 답하는 쪽이 남습니다.',
    '가격표와 안내문을 한 번 읽어 보세요. 손님이 헷갈리는 곳이 보입니다.',
    '단골 한 분에게 안부를 전하면 다음 방문이 붙습니다.',
    '오늘 쓸 재고와 내일 쓸 재고를 나눠 두면 마감이 가벼워집니다.'
  ],
  caution: [
    '확인 없이 새로 벌이는 일은 오늘 하나로 줄이세요.',
    '바쁜 시간대에 직원을 지적하면 하루 전체가 흔들립니다.',
    '즉흥 할인은 단골의 가격 기준을 무너뜨립니다.',
    '말로 한 약속은 문자로 남기지 않으면 잊힙니다.',
    '계약·서명은 한 번 더 읽고 넘기세요.'
  ],
  action: [
    '오늘 영업시간이 지도·배달앱과 맞는지 확인',
    '카드 단말기·영수증 용지 잔량 확인',
    '오늘 쓸 재고 한 번 세어 보기',
    '단골 한 분에게 안부 문자',
    '리뷰 한 건에 답글 달기',
    '직원에게 오늘 목표 하나 알려 주기'
  ],
  hours: [
    '문 여는 첫 30분이 하루를 결정합니다.',
    '손님이 뜸한 시간에 정리 한 가지를 끝내세요.',
    '마감 전 내일 준비 하나만 해 두면 아침이 편합니다.'
  ],
  checks: [
    { id: 'common-1', text: '지도·배달앱에 표시된 오늘 영업시간이 맞는지 확인하기' },
    { id: 'common-2', text: '카드 단말기·영수증 용지 잔량 확인하고 문 열기' },
    { id: 'common-3', text: '오늘 쓸 재고를 한 번 세어 보기' },
    { id: 'common-4', text: '단골 한 분에게 안부 문자 보내기' },
    { id: 'common-5', text: '리뷰 한 건에 답글 달기' },
    { id: 'common-6', text: '직원에게 오늘 목표 하나 알려 주기' },
    { id: 'common-7', text: '가게 앞 안내문·가격표가 최신인지 확인하기' }
  ]
};
function bizOf(key) { return (key && BIZ[key]) ? BIZ[key] : COMMON_BIZ; }

/* =========================================================
   4. 운의 결 (band)
   ========================================================= */
const BAND = {
  daebak: {
    label: '대박', seal: '大吉',
    lines: ['큰 성취와 발전의 기회가 열리는 날입니다.',
      '들어오는 돈의 문이 크게 열려 있습니다. 오늘의 결정은 오래 남습니다.',
      '미뤄 둔 일을 오늘 꺼내세요. 한 걸음이 다음 달 매출을 만듭니다.'],
    jae: ['현금이 크게 도는 날입니다. 들어온 돈을 바로 묶지 말고 다음 씨앗에 나눠 두세요.',
      '오늘은 과감한 판촉이 그대로 매출이 됩니다. 재고가 받쳐 주는 품목부터 미세요.'],
    son: ['사람이 돈을 데리고 옵니다. 먼저 인사하고 먼저 제안하는 쪽이 오늘 이깁니다.',
      '거래처·단골 접촉이 큰 결과로 돌아옵니다. 오늘 미룬 연락은 내일 값이 달라집니다.'],
    seong: ['큰 방향을 정하기에 가장 좋은 날입니다. 결정하고 첫 단계를 오늘 밟으세요.',
      '확장의 문이 열려 있습니다. 다만 한 번에 하나씩, 순서를 지키면 오래 갑니다.']
  },
  great: {
    label: '대길', seal: '大吉',
    lines: ['기회를 잡으면 크게 남는 날입니다.',
      '사람과 돈이 함께 움직입니다. 먼저 손 내미는 쪽이 유리합니다.',
      '오늘의 거래는 좋은 조건으로 마무리됩니다.'],
    jae: ['들어오는 흐름이 좋습니다. 오늘 마감할 것과 미룰 것을 갈라 두세요.',
      '작은 지출이 큰 이익을 부르는 날입니다. 설비·재료에 쓰는 돈은 아끼지 마세요.'],
    son: ['손님 반응이 따뜻합니다. 추천 한마디가 객단가를 올립니다.',
      '오늘 만난 사람 중 한 명이 오래 가는 거래가 됩니다. 명함을 챙기세요.'],
    seong: ['키울 것을 하나 고르면 성장이 빨라집니다. 욕심내지 말고 하나만.',
      '배움과 정비가 성과로 바뀌는 날입니다. 직원 교육 10분이 남습니다.']
  },
  good: {
    label: '길', seal: '吉',
    lines: ['무난하게 흐르는 가운데 작은 이익이 붙는 날입니다.',
      '한 가지에 집중하면 결과가 따라옵니다.',
      '오늘은 넓히기보다 다지는 날입니다.'],
    jae: ['새로 벌기보다 새는 곳을 막는 날입니다. 고정비 한 줄만 점검하세요.',
      '현금 흐름은 안정적입니다. 미뤄 둔 미수금을 오늘 한 건 정리해 보세요.'],
    son: ['손님과의 대화에서 다음 주문의 실마리가 나옵니다. 메모해 두세요.',
      '오늘은 단골을 챙기는 쪽이 남습니다. 새 손님은 다음에 와도 됩니다.'],
    seong: ['기본기를 다시 세우면 다음 달이 편해집니다. 메뉴·가격·동선 중 하나.',
      '큰 변화보다 작은 개선 3개가 오늘의 성장입니다.']
  },
  calm: {
    label: '평', seal: '平',
    lines: ['크게 움직이지 않아도 되는 날입니다. 정리와 점검에 쓰세요.',
      '서두르면 지치는 날, 순서를 정하면 편해집니다.',
      '오늘의 작은 정비가 다음 주를 가볍게 합니다.'],
    jae: ['지출은 잠시 세워 두세요. 오늘 쓴 돈은 내일 후회가 될 수 있습니다.',
      '들어오는 돈은 안정적이지만 크지 않습니다. 매출보다 비용을 보세요.'],
    son: ['오늘은 새 거래보다 기존 손님 관리가 이득입니다. 무리한 영업은 피하세요.',
      '약속은 확인하고, 계약은 한 번 더 읽으세요.'],
    seong: ['확장보다 점검이 필요한 날입니다. 재고·인력·일정을 다시 세워 보세요.',
      '직원과 짧게라도 이야기 나누면 다음 주가 부드러워집니다.']
  },
  rest: {
    label: '휴식', seal: '休',
    lines: ['오늘은 힘을 빼는 것이 이기는 날입니다.',
      '무리한 확장보다 지키는 것이 남습니다.',
      '쉬는 것도 장사의 일부입니다. 잠시 물러나 보세요.'],
    jae: ['큰 지출과 투자는 미루세요. 오늘의 지출은 내일의 부담이 됩니다.',
      '현금은 묶어 두는 쪽이 안전합니다. 결제일과 잔액을 확인하세요.'],
    son: ['새 거래·계약은 다음 길일로 미루세요. 오늘은 응대만 잘해도 충분합니다.',
      '예민한 대화는 피하고, 확인만 하고 넘어가세요.'],
    seong: ['오늘은 아무것도 키우지 않아도 됩니다. 재고와 서류만 정리하세요.',
      '직원에게 맡기고 반나절 쉬어 보세요. 그게 다음 주의 체력입니다.']
  }
};
const bandOf = s => s >= 92 ? 'daebak' : s >= 85 ? 'great' : s >= 76 ? 'good' : s >= 68 ? 'calm' : 'rest';

/* =========================================================
   4-B. 부적 카드 — 날짜·일진·운세 결·업종에 따라 매일 바뀐다
   같은 날 같은 업종이면 같은 카드, 날이 바뀌면 큰 글씨·문구·도장·색이 바뀐다.
   ========================================================= */
const AMULET_TONES = {
  hot:  { s: ['#C92E28', '#C22722', '#AC1D18', '#9E1B16'], glow: '#E8624F', wave: '#EBCB92' },
  gold: { s: ['#BE3A21', '#AC2A18', '#98200F', '#84190C'], glow: '#F0A23C', wave: '#F2D49A' },
  warm: { s: ['#C4402F', '#B33325', '#9E281B', '#8B2116'], glow: '#F2836A', wave: '#F0D2A0' },
  calm: { s: ['#B04B3E', '#9C3A2E', '#862C22', '#76251C'], glow: '#D98A63', wave: '#E6C79A' },
  rest: { s: ['#A85349', '#93423A', '#7C342C', '#6B2C25'], glow: '#C98878', wave: '#DEC29B' }
};
/* 그날 일진의 오행에 따라 금선·문양 빛을 살짝 바꾼다 (날마다 눈에 띄는 차이) */
const DAY_ACCENT = {
  목: { glow: '#E3A57F', wave: '#F2DBAE' },
  화: { glow: '#F2836A', wave: '#F0D2A0' },
  토: { glow: '#E9AE6E', wave: '#EFD3A2' },
  금: { glow: '#F2CE86', wave: '#F6E2B4' },
  수: { glow: '#DE948C', wave: '#E8CDA4' }
};
const AMULET_VARIANTS = [
  { id: 'daebak', l1: '사업', l2: '대박', sub: ['바라는 모든 일이', '잘 풀립니다'], seal: '大吉', tone: 'hot', bands: ['daebak'] },
  { id: 'money', l1: '재물', l2: '가득', sub: ['들어오는 돈이', '크게 붙는 날'], seal: '財', tone: 'gold', bands: ['daebak', 'great', 'good'] },
  { id: 'allpass', l1: '만사', l2: '형통', sub: ['미뤄 둔 일이', '술술 풀립니다'], seal: '吉', tone: 'hot', bands: ['daebak', 'great', 'good'] },
  { id: 'guests', l1: '손님', l2: '북적', sub: ['사람이 돈을', '데리고 옵니다'], seal: '旺', tone: 'warm', bands: ['daebak', 'great', 'good'] },
  { id: 'helper', l1: '귀인', l2: '상봉', sub: ['도와줄 사람이', '나타나는 날'], seal: '和', tone: 'warm', bands: ['great', 'good', 'calm'] },
  { id: 'stepup', l1: '매출', l2: '상승', sub: ['한 걸음씩', '올라가는 날'], seal: '旺', tone: 'gold', bands: ['great', 'good', 'calm'] },
  { id: 'openup', l1: '가게', l2: '활짝', sub: ['문을 활짝 열고', '손님 맞는 날'], seal: '旺', tone: 'warm', bands: ['great', 'good'] },
  { id: 'calm', l1: '차분한', l2: '하루', sub: ['정리와 점검이', '남는 날'], seal: '和', tone: 'calm', bands: ['good', 'calm'] },
  { id: 'tidy', l1: '정리', l2: '정돈', sub: ['가게 안을 한 번', '훑어보는 날'], seal: '和', tone: 'calm', bands: ['calm', 'rest', 'good'] },
  { id: 'seed', l1: '씨앗', l2: '심기', sub: ['다음 달을 위해', '하나 심는 날'], seal: '福', tone: 'gold', bands: ['calm', 'rest', 'good'] },
  { id: 'thank', l1: '감사', l2: '인사', sub: ['단골에게 먼저', '고맙다 말하는 날'], seal: '福', tone: 'warm', bands: ['calm', 'rest', 'good'] },
  { id: 'guard', l1: '지킴', l2: '우선', sub: ['벌이기보다', '지키는 날'], seal: '福', tone: 'calm', bands: ['rest', 'calm'] },
  { id: 'rest', l1: '잠시', l2: '쉼', sub: ['쉬는 것도', '장사의 일부'], seal: '休', tone: 'rest', bands: ['rest'] },
  { id: 'slow', l1: '천천히', l2: '한 걸음', sub: ['급할수록 돌아가도', '되는 날'], seal: '平', tone: 'rest', bands: ['rest', 'calm'] }
];
/* 날짜로 카드를 고른다. 어제 보여 준 카드와 같으면 다음 카드로 넘긴다.
   어제 카드도 같은 규칙으로 고른 값이어야 해서 하루치를 거슬러 계산한다. */
function amuletOn(date, bizKey, band, depth) {
  const pool = AMULET_VARIANTS.filter(v => v.bands.indexOf(band) >= 0);
  const list = pool.length ? pool : AMULET_VARIANTS;
  const key = 'amulet|' + ymd(date) + '|' + (bizKey || 'common') + '|' + band;
  let i = Math.floor(mulberry32(hash32(key))() * list.length) % list.length;
  if ((depth == null ? 2 : depth) > 0 && list.length > 1) {
    try {
      const prev = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
      const pf = computeFortune(state.profile, prev);
      const before = amuletOn(prev, bizKey, pf.band, (depth == null ? 2 : depth) - 1);
      if (list[i].id === before.id) i = (i + 1) % list.length;
    } catch (e) { /* 무시 */ }
  }
  return list[i];
}
function amuletFor(f) { return amuletOn(f.date, f.bizKey || null, f.band, 2); }
function amuletById(id) { return AMULET_VARIANTS.filter(v => v.id === id)[0] || null; }
/* 부적 SVG에 큰 글씨·부제·도장·색을 칠한다 (원본·복제본 모두, suffix로 id 충돌을 피한다) */
function paintAmulet(root, v, suffix, accent) {
  if (!root || !v) return;
  const sfx = suffix || '';
  const base = AMULET_TONES[v.tone] || AMULET_TONES.hot;
  const tone = accent ? { ...base, glow: accent.glow || base.glow, wave: accent.wave || base.wave } : base;
  const pickEl = id => root.querySelector('[id="' + id + sfx + '"]');
  const size = t => t.length <= 2 ? '47' : t.length === 3 ? '40' : '33';
  const track = t => t.length <= 2 ? '9' : t.length === 3 ? '6' : '3';
  [[v.l1, 'amuletT1'], [v.l2, 'amuletT2']].forEach(pair => {
    const el = pickEl(pair[1]);
    if (!el) return;
    el.textContent = pair[0];
    el.setAttribute('font-size', size(pair[0]));
    el.setAttribute('letter-spacing', track(pair[0]));
  });
  const sa = pickEl('amuletSubA'), sb = pickEl('amuletSubB');
  if (sa) sa.textContent = v.sub[0];
  if (sb) sb.textContent = v.sub[1];
  const seA = pickEl('amuletSealA'), seB = pickEl('amuletSealB');
  if (seA) seA.textContent = v.seal.charAt(0) || '吉';
  if (seB) seB.textContent = v.seal.length > 1 ? v.seal.charAt(1) : '';
  const g = pickEl('gRed');
  if (g) {
    const stops = g.querySelectorAll('stop');
    tone.s.forEach((c, i) => { if (stops[i]) stops[i].setAttribute('stop-color', c); });
  }
  const glow = pickEl('gRedGlow');
  if (glow) glow.querySelectorAll('stop').forEach(s => s.setAttribute('stop-color', tone.glow));
  const wave = pickEl('pWave');
  if (wave) wave.querySelectorAll('path').forEach(p => p.setAttribute('stroke', tone.wave));
  root.setAttribute('aria-label', v.l1 + ' ' + v.l2 + ' 부적');
}
function applyAmuletLook(f) {
  const v = amuletFor(f);
  paintAmulet($('#amuletSvg'), v, '', DAY_ACCENT[f.todayEl] || null);
  state.amulet = v;
  return v;
}
/* 첫 화면의 작은 부적 미리보기도 그날 것과 같은 카드로 맞춘다 */
function paintIntroAmulet() {
  const box = $('#introAmulet');
  if (!box) return;
  const f = computeFortune(state.profile, kstToday());
  const v = amuletFor(f);
  const tone = AMULET_TONES[v.tone] || AMULET_TONES.hot;
  box.style.background = `linear-gradient(160deg,${tone.s[0]} 0%,${tone.s[2]} 62%,${tone.s[3]} 100%)`;
  const t1 = $('#iaT1'), t2 = $('#iaT2'), sub = $('#iaSub'), seal = $('#iaSeal');
  if (t1) t1.textContent = v.l1;
  if (t2) t2.textContent = v.l2;
  if (sub) sub.innerHTML = esc(v.sub[0]) + '<br>' + esc(v.sub[1]);
  if (seal) seal.textContent = v.seal;
}

const GROWTH = [
  '이번 주 안에 단골 20명에게 안부를 돌려 보세요. 재방문이 가장 싼 매출입니다.',
  '가장 잘 팔리는 상품 하나를 골라 이야기를 붙여 보세요. 값이 아니라 이유가 팔립니다.',
  '가격표를 다시 쓰면 마진이 보입니다. 원가 3개만 다시 계산해 보세요.',
  '재고 목록을 한 장으로 정리해 두면 다음 발주가 가벼워집니다.',
  '리뷰에 답글을 다는 것만으로도 다음 손님이 결정을 빨리 합니다.',
  '직원 한 명에게 오늘의 목표를 하나만 정해 주세요. 그게 교육입니다.'
];

/* 사업 기운과 오늘 기운의 이야기 */
/* 업종을 아직 모를 때 — 사주가 아니라 날짜·일진만으로 하는 공통 한마디 */
function commonStory(todayEl) {
  return `오늘은 ${EL_KR[todayEl]} 기운이 도는 날입니다. 업종을 한 번 골라 두면 우리 가게 기운에 맞춰 더 자세히 봐 드려요.`;
}

function elStory(biz, todayEl) {
  if (biz.el === todayEl) return `오늘 일진은 ${EL_KR[todayEl]} 기운입니다. ${biz.label}의 기운과 같아 힘이 겹치는 날, 밀어붙인 만큼 결과가 남습니다.`;
  if (SAENG[todayEl] === biz.el) return `오늘 일진의 ${EL_KR[todayEl]} 기운이 ${biz.label}의 ${EL_KR[biz.el]} 기운을 살려 줍니다. 준비해 둔 것을 꺼내기 좋습니다.`;
  if (SAENG[biz.el] === todayEl) return `오늘은 ${biz.label}의 기운이 밖으로 빠져나가는 날입니다. 벌이기보다 지키는 쪽이 남습니다.`;
  if (GEUK[todayEl] === biz.el) return `오늘 기운이 ${biz.label}의 기운을 누릅니다. 무리한 확장보다 확인과 점검이 필요한 날입니다.`;
  return `오늘은 ${biz.label}의 기운이 일진을 이깁니다. 미뤄 둔 결단을 오늘 처리하기 좋습니다.`;
}

/* =========================================================
   5. 오늘의 운 — 실제 일진·십성 기반
   ========================================================= */
const HOUR_SLOTS = [
  { b: 5, from: 9, to: 11 }, { b: 6, from: 11, to: 13 }, { b: 7, from: 13, to: 15 },
  { b: 8, from: 15, to: 17 }, { b: 9, from: 17, to: 19 }, { b: 10, from: 19, to: 21 }
];
function fmtHour(h) {
  const hh = mod(h, 24);
  if (hh === 0) return '오전 12:00';
  if (hh < 12) return '오전 ' + hh + ':00';
  if (hh === 12) return '오후 12:00';
  return '오후 ' + (hh - 12) + ':00';
}
function hourSpan(a, b) {
  const A = fmtHour(a), B = fmtHour(b);
  const pa = A.slice(0, 2), pb = B.slice(0, 2);
  const ah = A.replace(':00', ''), bh = B.replace(':00', '');
  return pa === pb ? `${ah}시~${bh.slice(3)}시` : `${ah}시~${bh}시`;
}

function computeFortune(profile, d) {
  const P = pillars(d);
  const bizKey = profile.biz && BIZ[profile.biz] ? profile.biz : null;
  const biz = bizOf(bizKey);
  const chart = myChart(profile);
  const key = `${profile.birth || 'none'}|${profile.time || 'unknown'}|${bizKey || 'common'}|${ymd(d)}`;
  const rng = mulberry32(hash32(key));

  const todayEl = STEMS[P.day.s].el;
  const bizRel = biz.el ? relBonus(biz.el, todayEl) : 0;
  let myRel = 0, stem = { type: '', score: 0, note: '' }, branch = { type: '', score: 0, note: '' };
  let ten = null, tenBranch = null;
  if (chart) {
    const myEl = STEMS[chart.day.s].el;
    myRel = relBonus(myEl, todayEl);
    ten = tenGod(chart.day.s, P.day.s);
    const hidIdx = STEMS.findIndex(s => s.ch === HIDDEN[BRANCHES[P.day.b].ch][0]);
    tenBranch = hidIdx >= 0 ? tenGod(chart.day.s, hidIdx) : null;
    stem = stemPair(chart.day.s, P.day.s);
    branch = branchPair(chart.day.b, P.day.b);
  }
  const shinScore = SHIN_BONUS[P.shin] != null ? SHIN_BONUS[P.shin] : 0;
  const noise = Math.round((rng() * 2 - 1) * 4);

  let base = 72
    + bizRel * 1.15
    + myRel * 0.85
    + shinScore * 0.7
    + stem.score
    + branch.score
    + noise;
  if (ten) base += (TEN_WEIGHT[ten] || 0) * 0.75;

  const total = clamp(Math.round(base), 45, 99);

  const jae = clamp(Math.round(total + (ten && TEN_GROUP[ten] === '재성' ? 4 : 0) + (bizRel >= 6 ? 2 : 0) + (rng() * 8 - 4)), 44, 99);
  const son = clamp(Math.round(total + (ten && (TEN_GROUP[ten] === '인성' || TEN_GROUP[ten] === '비겁') ? 4 : 0) + (branch.type === '육합' ? 3 : 0) + (rng() * 8 - 4)), 44, 99);
  const seong = clamp(Math.round(total + (ten && (TEN_GROUP[ten] === '관성' ? 3 : TEN_GROUP[ten] === '식상' ? 2 : 0)) + (rng() * 8 - 4)), 44, 99);

  const band = bandOf(total);
  const B = BAND[band];

  /* 시간대 — 시두법으로 뽑은 시천간과 업종·사주 기운 */
  const slots = HOUR_SLOTS.map(s => {
    const hp = hourPillar(P.day.s, s.b);
    const he = STEMS[hp.s].el;
    let sc = (biz.el ? relBonus(biz.el, he) : 0) * 1.4 + (s.b === 6 || s.b === 9 ? 1.5 : 0) + (rng() * 3);
    if (chart) sc += relBonus(STEMS[chart.day.s].el, he) * 0.6;
    return {
      ...s, hp, he, sc,
      label: `${BRANCHES[s.b].ch}時`, kr: BRANCHES[s.b].kr,
      time: hourSpan(s.from, s.to)
    };
  }).sort((a, b) => b.sc - a.sc);

  /* 오늘의 주의 (실제 신살·합충·십성에서) */
  const warnings = [];
  if (P.shin === '破') warnings.push('파(破)일입니다. 오늘은 계약서에 도장을 찍지 마세요.');
  if (P.shin === '閉') warnings.push('폐(閉)일입니다. 새 일을 벌이기보다 닫는 일에 쓰세요.');
  if (branch.type === '충') warnings.push(branch.note);
  if (stem.type === '충') warnings.push(stem.note);
  if (ten === '상관') warnings.push('상관의 날입니다. 손님·직원에게 하는 말이 오해될 수 있으니 한 번 더 다듬어 말하세요.');
  if (ten === '편관') warnings.push('편관의 날입니다. 무리한 압박·독촉은 역효과입니다.');
  if (ten === '겁재') warnings.push('겁재의 날입니다. 동업·지출 약속은 말 대신 문서로 남기세요.');
  if (P.shin === '成' && total >= 85) warnings.push('성(成)일이라 마무리에는 좋지만, 서두른 서명은 피하세요.');

  const cautions = [...pickN(rng, biz.caution, 2), ...warnings].slice(0, 4);

  return {
    date: d, P, biz, bizKey, chart,
    todayEl, bizEl: biz.el || null, bizRel, myRel,
    ten, tenBranch, tenKr: ten ? TEN_KR[ten] : null,
    stem, branch, shin: P.shin, shinKr: SHIN_KR[P.shin], shinIndex: P.shinIndex,
    total, jae, son, seong, band, bandLabel: B.label, seal: B.seal,
    headline: pick(rng, B.lines),
    reading: (biz.el ? elStory(biz, todayEl) : commonStory(todayEl)) + ' ' + pick(rng, biz.advice),
    jaeLine: pick(rng, B.jae), sonLine: pick(rng, B.son), seongLine: pick(rng, B.seong),
    actions: pickN(rng, biz.action, 3),
    cautions,
    growth: pickN(rng, GROWTH, 2),
    best: slots[0], second: slots[1], worst: slots[slots.length - 1],
    hourNote: pick(rng, biz.hours),
    goodShin: GOOD_SHIN.includes(P.shinIndex),
    gz: STEMS[P.day.s].ch + BRANCHES[P.day.b].ch,
    gzKr: STEMS[P.day.s].kr + BRANCHES[P.day.b].kr,
    chung: branch.type === '충'
  };
}

/* 오늘의 가게 체크 — 업종별 후보에서 날짜 시드로 1개, 어제 것 반복 회피 */
function todayCheck(profile, d) {
  const bizKey = profile.biz && BIZ[profile.biz] ? profile.biz : 'common';
  const biz = bizOf(profile.biz);
  const key = ymd(d);
  const saved = state.data.checks[key];
  /* 오늘 저장된 체크가 지금 업종의 것이면 그대로 보여 준다 (예전 기록은 id 앞부분으로 판별) */
  const savedBiz = saved ? (saved.biz || (String(saved.id || '').indexOf(bizKey + '-') === 0 ? bizKey : '')) : '';
  if (saved && saved.text && savedBiz === bizKey) {
    return { id: saved.id, text: saved.text, done: !!saved.done, key, biz: bizKey };
  }
  const rng = mulberry32(hash32('check|' + bizKey + '|' + key));
  const pool = biz.checks.filter(c => c.id !== state.data.lastCheckId);
  const c = pool.length ? pool[Math.floor(rng() * pool.length) % pool.length] : biz.checks[0];
  /* 업종을 바꿔도 오늘 이미 하나 했으면 그 사실은 그대로 둔다 */
  const carried = !!(saved && saved.done);
  return { id: c.id, text: c.text, done: carried, key, biz: bizKey, carried };
}

/* =========================================================
   6. 상태 · 저장
   ========================================================= */
const STORE_KEY = 'sajangnim-jangsawun-b2';
const LEGACY_KEY = 'sajangnim-jangsawun-b1';
const DEFAULT_REGION = {
  sido: '', sidoCd: '', sigungu: '', dong: '',
  signguCd: '', adongCd: '', signguNm: '', adongNm: '', resolved: false, note: ''
};
const DEFAULT_PROFILE = {
  birth: '',            /* 양력 기준 ISO (사주 계산에 쓰는 값) */
  birthRaw: '',         /* 사용자가 넣은 날짜 (음력일 수 있음) */
  birthCal: 'solar',    /* solar | lunar */
  birthLeap: false,
  time: 'unknown',
  gender: '',           /* m | f | '' */
  biz: null,
  region: { ...DEFAULT_REGION }
};

const state = {
  profile: { ...DEFAULT_PROFILE, region: { ...DEFAULT_REGION } },
  data: { v: 2, checks: {}, lastCheckId: null, visits: 0, firstSeen: null, events: {}, planner: {}, plannerOpen: {}, unlocks: {}, proAsk: false },
  fortune: null,
  screen: 'intro',
  entered: false,
  calY: 0, calM: 0, selDay: null,
  dateKey: null,
  shared: null,
  radar: { status: 'idle', data: null, detail: {}, loading: false, open: {} },
  setup: { regionMsg: '', checking: false }
};

function cleanRegion(r) {
  const o = { ...DEFAULT_REGION };
  if (r && typeof r === 'object') {
    ['sido', 'sidoCd', 'sigungu', 'dong', 'signguCd', 'adongCd', 'signguNm', 'adongNm'].forEach(k => {
      if (typeof r[k] === 'string') o[k] = r[k].slice(0, 40);
    });
    o.resolved = !!r.resolved;
    o.note = typeof r.note === 'string' ? r.note.slice(0, 120) : '';
  }
  return o;
}
function cleanProfile(p) {
  const o = { ...DEFAULT_PROFILE, region: { ...DEFAULT_REGION } };
  if (!p || typeof p !== 'object') return o;
  const iso = v => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) ? v : '';
  o.birth = iso(p.birth);
  o.birthRaw = iso(p.birthRaw) || o.birth;
  o.birthCal = p.birthCal === 'lunar' ? 'lunar' : 'solar';
  o.birthLeap = !!p.birthLeap;
  o.time = p.time != null ? String(p.time) : 'unknown';
  o.gender = (p.gender === 'm' || p.gender === 'f') ? p.gender : '';
  o.biz = (p.biz && BIZ[p.biz]) ? p.biz : null;
  o.region = cleanRegion(p.region);
  return o;
}
function profileComplete() {
  const p = state.profile;
  return !!(p.birth && p.biz && p.region && p.region.dong);
}

function loadState() {
  try {
    let raw = localStorage.getItem(STORE_KEY);
    let legacy = false;
    if (!raw) { raw = localStorage.getItem(LEGACY_KEY); legacy = !!raw; }
    if (!raw) return;
    const d = JSON.parse(raw);
    if (!d || typeof d !== 'object') return;
    if (legacy) {
      /* B1 → B2: 업종·생년월일·체크 기록만 이어 받고 동네는 나중에 받는다 */
      state.profile = cleanProfile({ birth: d.profile && d.profile.birth, birthRaw: d.profile && d.profile.birth, time: d.profile && d.profile.time, biz: d.profile && d.profile.biz });
    } else if (d.profile) {
      state.profile = cleanProfile(d.profile);
    }
    if (d.data && typeof d.data === 'object') {
      state.data = {
        v: 2,
        checks: d.data.checks && typeof d.data.checks === 'object' ? d.data.checks : {},
        lastCheckId: d.data.lastCheckId || null,
        visits: Number(d.data.visits) || 0,
        firstSeen: d.data.firstSeen || null,
        events: d.data.events && typeof d.data.events === 'object' ? d.data.events : {},
        planner: d.data.planner && typeof d.data.planner === 'object' ? d.data.planner : {},
        plannerOpen: d.data.plannerOpen && typeof d.data.plannerOpen === 'object' ? d.data.plannerOpen : {},
        unlocks: d.data.unlocks && typeof d.data.unlocks === 'object' ? d.data.unlocks : {},
        proAsk: !!(d.data.proAsk || d.data.plannerAsk)
      };
    }
  } catch (e) { /* 저장이 막혀도 이번 방문은 그대로 동작 */ }
}
function saveState() {
  try {
    /* 체크 기록은 최근 60일만 남긴다 */
    const keys = Object.keys(state.data.checks).sort();
    if (keys.length > 60) keys.slice(0, keys.length - 60).forEach(k => delete state.data.checks[k]);
    localStorage.setItem(STORE_KEY, JSON.stringify({ v: 2, profile: state.profile, data: state.data }));
  } catch (e) { /* 무시 */ }
}
const trackedOnce = {};
function track(name) {
  /* fortune_view·landing_view는 하루 한 번만 센다 */
  const once = name === 'fortune_view' || name === 'landing_view' || name === 'share_landing';
  const onceKey = name + '@' + kstYmd();
  if (once) {
    if (trackedOnce[onceKey]) return;
    trackedOnce[onceKey] = true;
  }
  state.data.events = state.data.events || {};
  state.data.events[name] = (state.data.events[name] || 0) + 1;
  saveState();
}
function streakDays() {
  let n = 0;
  const t = kstToday();
  for (let i = 0; i < 400; i++) {
    const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() - i);
    const rec = state.data.checks[ymd(d)];
    if (rec && rec.done) n++;
    else if (i === 0) continue;      /* 오늘 아직 안 했으면 어제부터 센다 */
    else break;
  }
  return n;
}
function weekDoneCount() {
  const t = kstToday();
  const back = (t.getDay() + 6) % 7;            // 이번 주 월요일까지 거슬러 올라간 일수
  let n = 0;
  for (let i = 0; i <= back; i++) {
    const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() - i);
    const rec = state.data.checks[ymd(d)];
    if (rec && rec.done) n++;
  }
  return n;
}
function totalDoneCount() {
  return Object.keys(state.data.checks).filter(k => state.data.checks[k] && state.data.checks[k].done).length;
}

/* =========================================================
   7. 화면 그리기 — 공통
   ========================================================= */
function timeOptionsHTML(sel) {
  const opts = [`<option value="unknown"${sel === 'unknown' ? ' selected' : ''}>모름</option>`];
  BRANCHES.forEach((br, b) => {
    const from = br.from, to = mod(br.from + 2, 24);
    opts.push(`<option value="${b}"${String(sel) === String(b) ? ' selected' : ''}>${br.ch}시 (${br.kr}시) ${pad2(from)}:00~${pad2(to)}:00</option>`);
  });
  return opts.join('');
}
function bizGridHTML(sel) {
  return BIZ_ORDER.map(k => {
    const b = BIZ[k];
    return `<button type="button" class="biz-btn${k === sel ? ' on' : ''}" data-biz="${k}">
      <span class="bi cjk">${b.ch}</span>
      <span class="bl"><b>${b.label}</b><span>${b.sub}</span></span>
    </button>`;
  }).join('');
}
function bizChipsHTML(sel) {
  return BIZ_ORDER.map(k => `<button type="button" class="chip${k === sel ? ' on' : ''}" data-biz="${k}">${BIZ[k].label}</button>`).join('');
}
function gradeOf(v) {
  if (v >= 92) return ['아주 좋아요', 'hot'];
  if (v >= 85) return ['좋아요', 'good'];
  if (v >= 76) return ['보통이에요', 'mid'];
  if (v >= 68) return ['무난해요', 'mid'];
  return ['쉬어가세요', 'low'];
}
const S_ICONS = {
  biz: '<svg viewBox="0 0 24 24"><path d="M4 17.6 9.4 11.4l3.4 3.1L20 7"/><path d="M15.4 7H20v4.6"/><path d="M4 20.4h16"/></svg>',
  jae: '<svg viewBox="0 0 24 24"><rect x="3.2" y="6.6" width="17.6" height="12" rx="3.2"/><path d="M3.2 10.4h17.6"/><circle cx="16.6" cy="14.4" r="1.3"/></svg>',
  son: '<svg viewBox="0 0 24 24"><circle cx="9.2" cy="8.4" r="3.2"/><path d="M3.4 19.2c.6-3.4 2.9-5.2 5.8-5.2s5.2 1.8 5.8 5.2"/><circle cx="17.2" cy="9.6" r="2.5"/><path d="M16.2 14.5c2.6-.1 4.4 1.4 5 4.1"/></svg>'
};
function setAmuletSeal(seal, suffix) {
  const a = $('#amuletSealA' + (suffix || ''));
  const b = $('#amuletSealB' + (suffix || ''));
  if (a) a.textContent = seal ? seal[0] : '吉';
  if (b) b.textContent = seal && seal[1] ? seal[1] : '';
}

function scoreCardsHTML(f) {
  const cards = [
    { k: 'biz', nm: '사업 운', v: f.total, tone: 'hot' },
    { k: 'jae', nm: '재물 운', v: f.jae, tone: 'gold' },
    { k: 'son', nm: '손님 운', v: f.son, tone: 'gold' }
  ];
  return cards.map(c => {
    const [label, cls] = gradeOf(c.v);
    return `<div class="s-card">
      <span class="s-num ${c.tone}"><b>${c.v}</b><i>점</i></span>
      <span class="s-name">${c.nm}</span>
      <span class="s-grade ${cls}">${label}</span>
    </div>`;
  }).join('');
}

/* ---------- 홈 ---------- */
function bizQuickHTML(sel) {
  return BIZ_ORDER.map(k => {
    const b = BIZ[k];
    const on = sel === k;
    return `<button type="button" class="bq-btn" data-biz="${k}" aria-pressed="${on ? 'true' : 'false'}">
      <span class="bq-ch cjk" aria-hidden="true">${b.ch}</span><span>${BIZ_SHORT[k]}</span>
    </button>`;
  }).join('');
}
function renderBizQuick() {
  const el = $('#bizQuick');
  if (!el) return;
  el.innerHTML = bizQuickHTML(state.profile.biz || null);
}
function renderModeNote() {
  const el = $('#modeNote');
  if (!el) return;
  const p = state.profile;
  const biz = bizOf(p.biz);
  if (p.birth) {
    el.className = 'mode-note personal';
    const raw = p.birthRaw || p.birth;
    el.innerHTML = `<span class="mn-k">사장님 사주 기준</span>
      <span class="mn-t">${esc(raw)}${p.birthCal === 'lunar' ? ' 음력' : ' 양력'}생 · ${esc(biz.label)}${p.biz ? '' : ' (업종 공통)'}</span>`;
  } else {
    el.className = 'mode-note';
    el.innerHTML = p.biz
      ? `<span class="mn-k">오늘의 공통 운세</span>
      <span class="mn-t">날짜·일진에 ${esc(biz.label)} 기운을 더했어요. 생일을 넣기 전에는 사장님 사주 점수가 아닙니다.</span>`
      : `<span class="mn-k">오늘의 공통 운세</span>
      <span class="mn-t">날짜·일진 기준이에요. 생일을 넣기 전에는 사장님 사주 점수가 아닙니다.</span>`;
  }
}
function renderBirthCta() {
  const el = $('#birthCta');
  if (!el) return;
  const p = state.profile;
  if (!p.birth) {
    el.innerHTML = `<div class="birth-cta">
      <button class="btn-ghost" type="button" data-birth-open>내 생일로 맞춤 풀이 보기</button>
      <p class="hint">생일을 넣으면 오늘 일진이 사장님 사주에 어떻게 닿는지까지 봐 드려요.</p>
    </div>`;
  } else {
    el.innerHTML = `<button class="birth-edit" type="button" data-birth-open>생일·태어난 시간 바꾸기</button>`;
  }
}
function renderShareBanner() {
  const el = $('#shareBanner');
  if (!el) return;
  const s = state.shared;
  if (!s || state.sharedDismissed) { el.hidden = true; el.innerHTML = ''; return; }
  const biz = bizOf(s.biz);
  const sameBiz = state.profile.biz === s.biz;
  const from = (s.biz && BIZ[s.biz]) ? `${biz.label} 사장님이` : '사장님이';
  el.hidden = false;
  el.innerHTML = `
    <div class="sb-tx">
      <b>${esc(from)} 보낸 부적이 도착했어요</b>
      <span>${sameBiz ? '같은 업종으로 오늘 부적을 열었어요.' : '내 업종으로 오늘 부적을 먼저 열었어요.'}</span>
    </div>
    <button class="btn-mini" id="btnOpenShared" type="button">받은 부적 보기</button>
    <button class="sb-x" id="sbDismiss" type="button" aria-label="받은 부적 안내 닫기">✕</button>`;
}
/* 프로필이 바뀌었을 때 화면 전체를 다시 그린다 (화면은 그대로 둔다) */
function refreshAll() {
  state.fortune = computeFortune(state.profile, kstToday());
  renderHome();
  renderAnalysis();
  renderCalendar();
  renderMy();
  if (state.screen === 'radar') renderRadar();
}

function captureRadarDraft() {
  const g = id => { const el = document.getElementById(id); return el ? el.value : undefined; };
  const sidoCd = g('rd-sido'), sigungu = g('rd-sigungu'), dong = g('rd-dong');
  if (sigungu === undefined && dong === undefined) return;
  state.radar.draft = { sidoCd: sidoCd || '', sigungu: sigungu || '', dong: dong || '' };
}
function selectBiz(key) {
  if (!BIZ[key]) return;
  if (state.screen === 'radar') captureRadarDraft();
  state.profile.biz = (state.profile.biz === key) ? null : key;
  saveState();
  refreshAll();
  track('biz_pick');
  toast(state.profile.biz ? `${BIZ[key].label} 기준으로 바꿨어요` : '업종 공통으로 돌아왔어요');
}

function renderHome() {
  if (!state.fortune) state.fortune = computeFortune(state.profile, kstToday());
  const f = state.fortune;
  const profile = state.profile;
  const biz = f.biz || bizOf(f.bizKey);

  renderShareBanner();
  renderBizQuick();
  renderModeNote();
  renderBirthCta();

  $('#homeDate').textContent = dateLabel(kstToday());
  $('#homeSubline').textContent = f.headline;
  /* 그날의 부적 — 큰 글씨·부제·도장·색이 날짜·일진·운세 결에 따라 바뀐다 */
  const av = applyAmuletLook(f);
  const sealEl = $('#homeSeal'); if (sealEl) sealEl.textContent = av.seal.charAt(0) || '吉';

  $('#homeRibbon').innerHTML =
    `<span>${esc(biz.label)}</span><span>${f.gzKr}일</span><span class="seal">${esc(f.bandLabel)}</span>`;

  $('#homeScores').innerHTML = scoreCardsHTML(f);

  /* 오늘의 가게 체크 */
  const ck = todayCheck(profile, kstToday());
  const affs = checkAffiliates(f.bizKey);
  const done = ck.done;
  $('#checkCard').innerHTML = `
    <div class="check-top">
      <span class="nm">오늘 하나만 해 보세요</span>
      <span class="cnt">${f.bizKey ? esc(biz.label) : '업종 공통'}</span>
    </div>
    <button class="check-row${done ? ' done' : ''}" id="checkRow" role="checkbox" aria-checked="${done}">
      <span class="check-box" aria-hidden="true">
        <svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.7 9.4 17l9-10"/></svg>
      </span>
      <span class="check-txt">${esc(ck.text)}</span>
    </button>
    <div class="check-meta">
      <span>이번 주 <b>${weekDoneCount()}번</b> · ${streakDays() > 0 ? '<b>' + streakDays() + '일</b>째 이어지는 중' : '오늘부터 시작'} · 지금까지 <b>${totalDoneCount()}번</b></span>
    </div>
    ${ck.carried ? '<p class="hint" style="margin-top:8px">오늘 이미 하나 하셨어요. 업종을 바꿔도 오늘 한 일은 그대로 셉니다.</p>' : ''}
    ${affs.length ? `<div class="affil">
      <span class="ttl">이 체크에 필요한 것</span>
      <div class="affil-chips">
        ${affs.map(a => `<a class="affil-chip" href="${esc(a.url)}" target="_blank" rel="sponsored noopener noreferrer" data-affil="${esc(a.id)}">${esc(a.title)}<em>제휴</em></a>`).join('')}
      </div>
    </div>` : ''}
    ${done ? rewardHTML(f) : `<p class="hint" style="margin-top:12px">체크를 마치면 <b>내일 운세</b>와 <b>금전운 부적</b>을 미리 보여 드려요.</p>`}`;

  const row = $('#checkRow');
  if (row) row.addEventListener('click', () => toggleCheck(ck));
  $$('#checkCard [data-affil]').forEach(a => a.addEventListener('click', () => track('affiliate_click')));
  const rwT = $('#rwTomorrow');
  if (rwT) rwT.addEventListener('click', openTomorrowSheet);
  const rwJ = $('#rwJae');
  if (rwJ) rwJ.addEventListener('click', openJaeAmulet);

  renderRadarMini();

  /* 업종 맞춤 해석 · 주의 · 추천 행동 */
  $('#trio').innerHTML = `
    <div class="card">
      <h4>오늘 ${esc(biz.label)}에는</h4>
      <p>${esc(f.reading)}</p>
    </div>
    <div class="card">
      <h4>오늘 조심할 것</h4>
      <ul style="margin:0;padding:0;list-style:none">
        ${f.cautions.map(t => `<li class="li bad"><span class="n">!</span><span>${esc(t)}</span></li>`).join('')}
      </ul>
    </div>
    <div class="card">
      <h4>오늘 할 일 세 가지</h4>
      <ul style="margin:0;padding:0;list-style:none">
        ${f.actions.map((t, i) => `<li class="li"><span class="n">${i + 1}</span><span>${esc(t)}</span></li>`).join('')}
      </ul>
    </div>`;

  /* 시간대 */
  $('#hourCard').innerHTML = `
    <div class="card-title"><span class="nm">손님이 몰리는 시간</span></div>
    <div class="hour-big"><span class="hb-k">제일 좋음</span><span class="hb-t">${f.best.time}</span><span class="hb-d">${f.best.label}</span></div>
    <div class="hour-big"><span class="hb-k">좋음</span><span class="hb-t">${f.second.time}</span><span class="hb-d">${f.second.label}</span></div>
    <div class="hour-big" style="border-bottom:0"><span class="hb-k bad">피할 때</span><span class="hb-t">${f.worst.time}</span><span class="hb-d">큰 결정은 미루세요</span></div>
    <p style="margin-top:10px">${esc(f.hourNote)}</p>`;

  track('fortune_view');
}

function toggleCheck(ck) {
  const key = ck.key;
  const cur = state.data.checks[key];
  const next = !(cur && cur.done);
  state.data.checks[key] = { id: ck.id, text: ck.text, biz: ck.biz || null, done: next, at: new Date().toISOString() };
  state.data.lastCheckId = ck.id;
  saveState();
  if (next) track('task_completed');
  renderHome();
  toast(next ? '오늘 체크 끝! 내일 운세도 열렸어요' : '체크를 취소했어요');
}

/* ---------- 보상 · 제휴 · 동네 레이더 ---------- */
const CHECK_AFFIL = {
  food: ['food-hygiene', 'food-wrap'], cafe: ['cafe-cup', 'cafe-bean'],
  retail: ['retail-label', 'retail-rack'], factory: ['factory-safety', 'factory-log'],
  beauty: ['beauty-towel', 'beauty-tool'], online: ['online-pack', 'online-label']
};
function checkAffiliates(bizKey) {
  return (CHECK_AFFIL[bizKey] || []).map(id => {
    const a = affilLink(id);
    return a ? { id, ...a } : null;
  }).filter(Boolean);
}
function rewardHTML(f) {
  const tm = new Date(kstToday().getFullYear(), kstToday().getMonth(), kstToday().getDate() + 1);
  const tf = computeFortune(state.profile, tm);
  const jaeOpen = state.data.unlocks && state.data.unlocks.jae === kstYmd();
  return `
    <div class="reward">
      <div class="reward-head">
        <svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.7 9.4 17l9-10"/></svg>
        오늘 체크 끝, 여기부터 보여 드릴게요
      </div>
      <div class="reward-grid">
        <button class="reward-item" id="rwTomorrow" type="button">
          <b>내일 운세 미리 보기</b>
          <span>${dstr(tm)} · ${tf.total}점 ${esc(tf.headline)}</span>
          <span class="mini-tag">체크하면 무료</span>
        </button>
        <button class="reward-item${jaeOpen ? '' : ' locked'}" id="rwJae" type="button">
          <b>금전운 부적 하나 더</b>
          <span>재물운 ${f.jae}점, 오늘 돈 쓸 방향</span>
          <span class="mini-tag">${jaeOpen ? '오늘 열려 있어요' : '광고 보고 열기'}</span>
        </button>
      </div>
    </div>`;
}

function openTomorrowSheet() {
  const t = new Date(kstToday().getFullYear(), kstToday().getMonth(), kstToday().getDate() + 1);
  const f = computeFortune(state.profile, t);
  const tv = amuletFor(f);
  openSheet('내일 운세 미리 보기', `
    <div class="card" style="margin-top:2px;border-color:#EFE6D2;background:#FFFDF7">
      <div class="card-title"><span class="nm">${dateLabel(t)}</span><span class="badge">${f.gzKr}일 · ${f.shinKr}일</span></div>
      <div class="r-big" style="margin-top:8px"><b>${f.total}</b><small>점 · ${f.bandLabel}</small></div>
      <p style="margin-top:8px">${esc(f.headline)}</p>
      <div class="kv"><span>내일 부적</span><b>${esc(tv.l1)} ${esc(tv.l2)} · 도장 ${esc(tv.seal)}</b></div>
      <div class="slot" style="margin-top:10px"><span class="tag hot">대박</span><span class="t">${f.best.time}</span><span class="b">${f.best.label}</span></div>
    </div>
    <div class="card">
      <div class="card-title"><span class="nm">내일 먼저 챙길 것</span></div>
      <ul style="margin:0;padding:0;list-style:none">
        ${f.actions.slice(0, 2).map((x, i) => `<li class="li"><span class="n">${i + 1}</span><span>${esc(x)}</span></li>`).join('')}
      </ul>
      <p class="hint">내일 아침에 새 부적으로 바뀌어요. 체크를 마친 날에만 미리 보여 드려요.</p>
    </div>`);
  track('tomorrow_preview');
}

function openJaeAmulet() {
  const f = state.fortune;
  if (!f) return;
  const show = () => {
    state.data.unlocks = state.data.unlocks || {};
    state.data.unlocks.jae = kstYmd();
    saveState();
    const money = amuletById('money') || amuletFor(f);
    openSheet('추가 금전운 부적', `
      <div class="card" style="margin-top:2px;border-color:#EFDFC0;background:linear-gradient(180deg,#FFFDF8,#FDF6E7)">
        <div class="card-title"><span class="nm">금전운 부적</span><span class="badge">${dateLabel(f.date)}</span></div>
        <div class="sh-amu" id="jaeAmuletHost" style="margin:10px auto 6px"></div>
        <div class="r-big" style="margin-top:8px"><b>${f.jae}</b><small>점 · 재물운</small></div>
        <p style="margin-top:8px">${esc(f.jaeLine)}</p>
        <div class="kv"><span>오늘 쓸 돈</span><b>${f.jae >= 85 ? '씨앗에 쓰면 남습니다' : f.jae >= 76 ? '정해 둔 곳에만' : '오늘은 묶어 두세요'}</b></div>
        <div class="kv"><span>대박 시간</span><b>${f.best.time}</b></div>
      </div>
      <p class="hint" style="text-align:center">오늘 하루만 열려 있어요. 내일 체크를 마치면 다시 열려요.</p>`);
    const jh = $('#jaeAmuletHost');
    if (jh) { jh.innerHTML = ''; const cl = buildAmuletClone('J'); jh.appendChild(cl); paintAmulet(cl, money, 'J'); }
    renderHome();
  };
  const already = state.data.unlocks && state.data.unlocks.jae === kstYmd();
  if (already) { show(); return; }
  showRewardedAd('광고 보고 금전운 부적 열기', show);
}

let adTimer = null;
function showRewardedAd(title, onDone) {
  const modal = $('#adModal');
  if (!modal) { onDone(); return; }
  const secs = Math.max(1, Number((CFG.ads && CFG.ads.rewarded && CFG.ads.rewarded.demoSeconds) || 3));
  $('#adTitle').textContent = title || '광고 보고 열기';
  const cnt = $('#adCount'), done = $('#adDone');
  let left = secs;
  done.disabled = true;
  done.textContent = '열기';
  cnt.textContent = '광고 확인 중... ' + left + '초';
  modal.classList.add('open');
  clearInterval(adTimer);
  adTimer = setInterval(() => {
    left--;
    if (left <= 0) {
      clearInterval(adTimer);
      cnt.textContent = '광고 확인 완료';
      done.disabled = false;
    } else {
      cnt.textContent = '광고 확인 중... ' + left + '초';
    }
  }, 1000);
  const close = () => { clearInterval(adTimer); modal.classList.remove('open'); };
  $('#adClose').onclick = close;
  done.onclick = () => { close(); track('rewarded_ad_complete'); onDone(); };
  track('rewarded_ad_open');
}

/* ---------- 레이더 데이터 ---------- */
function fmtNum(n) {
  if (n === null || n === undefined || n === '') return '-';
  const v = Number(n);
  return Number.isFinite(v) ? v.toLocaleString('ko-KR') : String(n);
}
function ymLabel(ym) {
  if (!ym) return '-';
  const s = String(ym);
  if (/^\d{6}$/.test(s)) return `${s.slice(0, 4)}년 ${Number(s.slice(4, 6))}월`;
  const m = s.match(/^(\d{4})-(\d{2})$/);
  if (m) return `${m[1]}년 ${Number(m[2])}월`;
  return s;
}
function regionLabel() {
  const r = state.profile.region || {};
  if (r.resolved && r.signguNm) {
    return `${r.sido ? r.sido + ' ' : ''}${r.signguNm}${r.dong ? ' · ' + r.dong + ' 일대' : ''}`;
  }
  if (r.dong) return `${r.sido ? r.sido + ' ' : ''}${r.sigungu} ${r.dong}`.replace(/\s+/g, ' ').trim();
  return '동네 미설정';
}
function radarKey() {
  const p = state.profile;
  return [p.biz || '', p.region && p.region.signguCd, p.region && p.region.adongCd, p.region && p.region.dong].join('|');
}
function localDemo(biz) {
  if (API && API.demoFor) return API.demoFor(biz);
  return { ok: true, sample: true, asOf: '-', region: { label: regionLabel() }, competitors: null, trades: null, industry: null };
}
function loadRadar(force) {
  const key = radarKey();
  if (!force && state.radar.data && state.radar.key === key) return Promise.resolve(state.radar);
  if (state.radar.loading && state.radar.promise) return state.radar.promise;
  state.radar.loading = true;
  const p = state.profile;
  state.radar.promise = (async () => {
    let res;
    if (API) {
      res = await API.radar({
        signguCd: p.region.signguCd, adongCd: p.region.adongCd,
        adongNm: p.region.adongNm || p.region.dong, signguNm: p.region.signguNm || p.region.sigungu,
        biz: p.biz || 'food', label: regionLabel()
      });
    } else {
      res = { status: 'unconfigured', message: 'API 클라이언트 없음', data: localDemo(p.biz) };
    }
    state.radar = {
      key, loading: false, status: res.status, message: res.message || '',
      data: res.data || localDemo(p.biz), detail: {}, open: (state.radar && state.radar.open) || {}
    };
    track('radar_view');
    return state.radar;
  })();
  return state.radar.promise;
}
function statusChip(status) {
  const live = status === 'live';
  return `<span class="r-status ${live ? 'live' : 'sample'}">${live ? '공공데이터' : '예시 데이터'}</span>`;
}
function competitorLine(c) {
  if (!c) return '같은 업종 경쟁점 정보를 불러오지 못했어요.';
  if (!c.dong && !c.signgu) return '이 업종은 상가업소 데이터에 잡히지 않아요.';
  return `${c.dong ? c.dong.name + ' ' + fmtNum(c.dong.count) + '곳' : ''}${c.dong && c.signgu ? ' · ' : ''}${c.signgu ? c.signgu.name + ' 전체 ' + fmtNum(c.signgu.count) + '곳' : ''}`;
}
function uniqTrades(list) {
  const seen = new Set();
  return (list || []).filter(x => {
    const k = [x.umd, x.use, x.amountMan, x.ym].join('|');
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
function radarMiniHTML(d, status) {
  const c = d.competitors || {}, tr = d.trades || {}, ind = d.industry || {};
  const primary = ind.primary || (ind.complexes && ind.complexes[0]) || null;
  const hasBiz = !!(state.profile.biz && BIZ[state.profile.biz]);
  const bizLabel = hasBiz ? BIZ[state.profile.biz].label : '같은 업종';
  return `
    <div class="r-head"><span class="nm">우리 동네 장사 분위기</span></div>
    <div class="radar-hero">
      <div class="rh-row"><span class="rh-k">우리 동네 ${esc(bizLabel)}</span><span class="rh-n hot">${hasBiz && c.dong ? fmtNum(c.dong.count) : '-'}</span><span class="rh-u">${hasBiz ? '곳' : ''}</span></div>
      <div class="rh-row"><span class="rh-k">${tr.month ? ymLabel(tr.month) : '최근'} 상가 거래</span><span class="rh-n">${tr.count != null ? fmtNum(tr.count) : '-'}</span><span class="rh-u">건</span></div>
      <div class="rh-row" style="border-bottom:0"><span class="rh-k">근처 산단 가동률</span><span class="rh-n">${primary && primary.opRate != null ? primary.opRate : '-'}</span><span class="rh-u">%</span></div>
    </div>
    ${hasBiz ? '' : '<p class="r-src">업종을 한 번 고르면 같은 업종 가게 수까지 맞춰 드려요.</p>'}
    ${status === 'live' || !hasBiz ? '' : '<p class="r-src">지금은 예시 숫자로 보여 드려요. 동네 실데이터를 연결하면 바뀌어요.</p>'}
    <button class="btn-ghost" id="radarMiniGo" type="button" style="margin-top:16px">동네 레이더 더 보기</button>`;
}
function renderRadarMini() {
  const el = $('#radarMini');
  if (!el) return;
  const reg = state.profile.region || {};
  if (!reg.sigungu && !reg.dong) {
    el.innerHTML = `<div class="r-head"><span class="nm">우리 동네 장사 분위기</span></div>
      <p class="r-sub" style="margin-top:12px">동네만 넣으면 같은 업종 가게 수, 상가 거래, 근처 산단까지 보여 드려요. 생일은 필요 없습니다.</p>
      <button class="btn-ghost" id="radarMiniSetup" type="button" style="margin-top:16px">동네만 넣고 레이더 보기</button>`;
    const b = $('#radarMiniSetup');
    if (b) b.addEventListener('click', () => showScreen('radar'));
    return;
  }
  el.innerHTML = `<div class="r-head"><span class="nm">우리 동네 장사 분위기</span></div>
    <div class="skeleton" style="margin-top:16px"></div>
    <div class="skeleton" style="margin-top:10px;width:74%"></div>
    <div class="skeleton" style="margin-top:10px;width:58%"></div>`;
  loadRadar().then(r => {
    if (state.screen !== 'home' && !$('#radarMini')) return;
    const host = $('#radarMini');
    if (!host) return;
    host.innerHTML = radarMiniHTML(r.data, r.status);
    const go = $('#radarMiniGo');
    if (go) go.addEventListener('click', () => showScreen('radar'));
  });
}

/* ---------- 레이더 화면 ---------- */
const DEEP = [
  { id: 'comp', title: '경쟁점 상세', desc: '업종 소분류·층별 분포와 밀집 구간', kind: 'competitors' },
  { id: 'trend', title: '상가 거래 흐름', desc: '최근 실거래 내역·금액·용도', kind: 'trades' },
  { id: 'park', title: '산단 상세 분석', desc: '인근 산단 가동률·고용 비교', kind: 'industry' }
];
function requiredTip(bizKey, d) {
  const c = d.competitors || {}, tr = d.trades || {}, ind = d.industry || {};
  const primary = ind.primary || (ind.complexes && ind.complexes[0]);
  const tips = {
    common: '우리 동네 손님 흐름을 먼저 보세요. 같은 업종 가게 수와 상가 거래는 업종을 한 번 고르면 더 정확해집니다.',
    food: '점심 회전이 핵심입니다. 인근 산단·오피스 점심 수요를 보고 11시 20분 전 세팅을 마치세요.',
    cafe: '테이크아웃 동선과 시즌 음료가 객단가를 가릅니다. 단체 주문은 거래처·산단 쪽에서 먼저 나옵니다.',
    retail: '경쟁점이 많은 구간은 가격보다 진열·구성이 이깁니다. 입구 진열 한 곳만 바꿔 보세요.',
    factory: '산단 가동률이 곧 납기·수주 온도입니다. 가동률이 높은 단지를 거래처 후보로 두세요.',
    beauty: '예약 밀도가 높은 구간은 재방문 예약을 먼저 잡는 쪽이 남습니다. 단체·기업 고객은 산단·오피스에서 나옵니다.',
    online: '상가 데이터에는 잡히지 않는 업종입니다. 동네 오프라인 수요는 픽업·배송 거점으로 보세요.'
  };
  let tip = tips[bizKey] || tips.food;
  if (primary && primary.opRate != null && bizKey === 'factory') tip += ` 지금 ${primary.name} 가동률은 ${primary.opRate}%입니다.`;
  if (tr.count) tip += ` 이번 달 상가 거래 ${fmtNum(tr.count)}건 — 임대·매매 타이밍을 볼 때 참고하세요.`;
  return tip;
}
/* ---------- 레이더 화면 ----------
   큰 숫자 세 줄과 핵심 안내만 펼쳐 두고, 상세·심화는 접었다 펴는 아코디언으로 둔다. */
function radarOpen(id) {
  return !!(state.radar.open && state.radar.open[id]);
}
function accHTML(id, title, summary, body) {
  const open = radarOpen(id);
  return `
    <section class="acc${open ? ' open' : ''}" data-acc="${id}">
      <button class="acc-head" type="button" data-acc-toggle="${id}" aria-expanded="${open ? 'true' : 'false'}" aria-controls="acc-${id}-body">
        <span class="acc-tx"><b>${title}</b>${summary ? `<span>${summary}</span>` : ''}</span>
        <span class="acc-caret" aria-hidden="true"></span>
      </button>
      <div class="acc-body" id="acc-${id}-body"${open ? '' : ' hidden'}>${body}</div>
    </section>`;
}
function renderRadar() {
  const host = $('#radarBody');
  if (!host) return;
  const reg = state.profile.region || {};
  const ask = (!reg.sigungu && !reg.dong) || !!state.radar.edit;
  $('#radarSub').textContent = ask ? '동네만 넣으면 열립니다' : regionLabel();
  if (ask) {
    host.innerHTML = radarAskHTML();
    const save = $('#rd-save');
    if (save) save.addEventListener('click', saveRegion);
    const cancel = $('#rd-cancel');
    if (cancel) cancel.addEventListener('click', () => { state.radar.edit = false; state.radar.draft = null; renderRadar(); });
    ['rd-sigungu', 'rd-dong'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveRegion(); } });
    });
    return;
  }
  host.innerHTML = `<div class="r-card"><div class="skeleton"></div><div class="skeleton" style="margin-top:10px;width:70%"></div></div>`;
  loadRadar().then(r => {
    if (state.screen !== 'radar') return;
    const d = r.data || {};
    const c = d.competitors || {}, tr = d.trades || {}, ind = d.industry || {};
    const primary = ind.primary || (ind.complexes && ind.complexes[0]) || null;
    const hasBiz = !!(state.profile.biz && BIZ[state.profile.biz]);
    const bizLabel = hasBiz ? BIZ[state.profile.biz].label : '같은 업종';
    const statusLine = r.status === 'live'
      ? `공공데이터 기준 · 상가 ${esc(c.asOf ? ymLabel(c.asOf) : '-')} · 거래 ${esc(tr.month ? ymLabel(tr.month) : '-')} · 산단 ${esc(ind.month ? ymLabel(ind.month) : '-')}`
      : '지금은 예시 숫자로 보여 드려요. 공공데이터가 연결되면 사장님 동네 숫자로 바뀌어요.';

    const summary = `
      <div class="radar-hero">
        <div class="rh-row"><span class="rh-k">${hasBiz ? '같은 업종 ' + esc(bizLabel) : '같은 업종 가게'}</span><span class="rh-n hot">${hasBiz && c.dong ? fmtNum(c.dong.count) : '-'}</span><span class="rh-u">${hasBiz ? '곳' : ''}</span></div>
        <div class="rh-row"><span class="rh-k">${tr.month ? esc(ymLabel(tr.month)) : '최근'} 상가 거래</span><span class="rh-n">${tr.count != null ? fmtNum(tr.count) : '-'}</span><span class="rh-u">건</span></div>
        <div class="rh-row" style="border-bottom:0"><span class="rh-k">근처 산단 가동률</span><span class="rh-n">${primary && primary.opRate != null ? primary.opRate : '-'}</span><span class="rh-u">%</span></div>
      </div>
      <p class="r-src">${statusLine}</p>
      <div class="r-tip r-tip-mini"><b>오늘 써먹을 한마디</b><br>${esc(requiredTip(state.profile.biz || 'common', d))}${hasBiz ? '' : ' 오늘 탭에서 업종을 한 번 골라 주세요.'}</div>`;

    const compBody = `
      <p class="r-sub">${!hasBiz
        ? '업종을 한 번 고르면 우리 동네 같은 업종 가게 수를 맞춰 드려요.'
        : c.dong
        ? `우리 동네에 같은 ${esc(bizLabel)}${josa(bizLabel, '이/가')} <b>${fmtNum(c.dong.count)}곳</b> 있어요.`
        : '이 업종은 상가 데이터에 잘 안 잡혀요.'}</p>
      <div class="r-line"><span>${esc((c.signgu && c.signgu.name) || '시군구')} 전체</span><b>${c.signgu ? fmtNum(c.signgu.count) + '곳' : '-'}</b></div>
      <div class="r-line"><span>기준</span><b>${esc(c.asOf ? ymLabel(c.asOf) : '-')}</b></div>
      <div class="r-src">출처: ${esc(API ? API.sources.stores : '소상공인시장진흥공단 상가정보')}</div>`;

    const tradeBody = `
      <p class="r-sub">${tr.count != null
        ? `${tr.month ? esc(ymLabel(tr.month)) + ' 기준 ' : ''}우리 동네 상가가 <b>${fmtNum(tr.count)}건</b> 거래됐어요.${tr.prevCount != null ? ' ' + esc(tr.prevMonth ? ymLabel(tr.prevMonth) : '그 전 달') + josa(tr.prevMonth ? ymLabel(tr.prevMonth) : '그 전 달', '은/는') + ' ' + fmtNum(tr.prevCount) + '건이었어요.' : ''}`
        : '최근 거래 내역을 아직 받지 못했어요.'}</p>
      ${uniqTrades(tr.recent).slice(0, 3).map(x => `<div class="r-line"><span>${esc(x.umd || '')} · ${esc(x.use || '')}</span><b>${x.amountMan != null ? (Number(x.amountMan) / 10000).toFixed(1) + '억' : '-'}</b></div>`).join('')}
      <div class="r-src">상업·업무용 부동산 매매 신고 기준이라 나중에 달라질 수 있어요.<br>출처: ${esc(API ? API.sources.trades : '국토교통부 상업업무용 실거래가')}</div>`;

    const indBody = `
      ${primary ? `<p class="r-sub"><b>${esc(primary.name)}</b> 가동률이 ${primary.opRate != null ? primary.opRate + '%' : '-'}예요.${primary.emp != null ? ' 여기서 일하는 사람이 약 ' + fmtNum(primary.emp) + '명입니다.' : ''}</p>
      <div class="r-line"><span>종사자</span><b>${primary.emp != null ? fmtNum(primary.emp) + '명' : '-'}</b></div>`
      : `<p class="r-sub">근처 국가산단 통계를 찾지 못했어요.</p>`}
      <div class="r-line"><span>기준</span><b>${esc(ind.month ? ymLabel(ind.month) : '-')}</b></div>
      <p class="r-sub">산단 사람들이 점심·단체·거래처 수요로 이어집니다.</p>
      <div class="r-src">출처: ${esc(API ? API.sources.industry : '한국산업단지공단 산업동향조사')} · 분기 단위</div>`;

    const deepRows = DEEP.map(it => {
      const open = state.data.unlocks && state.data.unlocks.radar && state.data.unlocks.radar[it.id] === kstYmd();
      return `<div class="r-lock">
        <span class="tx"><b>${esc(it.title)}</b><span>${esc(it.desc)}</span></span>
        <span class="go">
          <button class="btn-mini" data-deep="${it.id}" type="button">${open ? '다시 보기' : '광고 보고 열기'}</button>
          <button class="btn-mini pro" data-pro="${it.id}" type="button">PRO 준비 중</button>
        </span>
      </div>`;
    }).join('');
    const deepBody = `
      ${deepRows}
      <div id="deepDetail"></div>
      <p class="r-src">심화 자료는 광고를 한 번 보면 오늘 하루 열려요.</p>`;

    host.innerHTML = `
      ${summary}
      <div class="acc-list">
        ${accHTML('comp', '같은 업종 가게', hasBiz && c.dong ? fmtNum(c.dong.count) + '곳' : '', compBody)}
        ${accHTML('trade', '최근 상가 거래', tr.count != null ? fmtNum(tr.count) + '건' : '', tradeBody)}
        ${accHTML('ind', '근처 산단', primary && primary.opRate != null ? primary.opRate + '%' : '', indBody)}
        ${accHTML('deep', '더 깊이 보기', '심화 3종', deepBody)}
      </div>
      <p class="foot-note">공공데이터는 신고·조사 기준이라 지금 가게와 다를 수 있어요.<br>참고용으로만 봐 주세요.</p>`;

    $$('#radarBody [data-acc-toggle]').forEach(btn => btn.addEventListener('click', () => {
      const id = btn.dataset.accToggle;
      const body = $('#acc-' + id + '-body');
      const open = !!(body && body.hasAttribute('hidden'));
      state.radar.open = state.radar.open || {};
      state.radar.open[id] = open;
      if (body) { if (open) body.removeAttribute('hidden'); else body.setAttribute('hidden', ''); }
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      const sec = btn.closest('.acc');
      if (sec) sec.classList.toggle('open', open);
      track('radar_accordion');
    }));
    $$('#radarBody [data-deep]').forEach(b => b.addEventListener('click', () => unlockDeep(b.dataset.deep)));
    $$('#radarBody [data-pro]').forEach(b => b.addEventListener('click', () => {
      state.data.proAsk = true; saveState();
      toast('PRO 리포트가 열리면 먼저 알려 드릴게요');
      track('pro_interest');
    }));
    paintDeepDetail();
  });
}
function unlockDeep(id) {
  const it = DEEP.find(x => x.id === id);
  if (!it) return;
  const open = state.data.unlocks && state.data.unlocks.radar && state.data.unlocks.radar[id] === kstYmd();
  const go = async () => {
    state.data.unlocks = state.data.unlocks || {};
    state.data.unlocks.radar = state.data.unlocks.radar || {};
    state.data.unlocks.radar[id] = kstYmd();
    saveState();
    await fetchDeep(it);
  };
  if (open) { fetchDeep(it); return; }
  showRewardedAd(it.title + ' — 광고 보고 열기', go);
}
async function fetchDeep(it) {
  const p = state.profile;
  state.radar.detail = state.radar.detail || {};
  state.radar.detail[it.id] = { loading: true };
  paintDeepDetail();
  const res = API ? await API.detail(it.kind, {
    signguCd: p.region.signguCd, adongCd: p.region.adongCd, biz: p.biz || 'food'
  }) : { status: 'unconfigured', data: null };
  state.radar.detail[it.id] = { loading: false, status: res.status, data: res.data };
  paintDeepDetail();
  const host = $('#deepDetail');
  if (host) host.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
function paintDeepDetail() {
  const host = $('#deepDetail');
  if (!host) return;
  const entries = Object.keys(state.radar.detail || {});
  if (!entries.length) { host.innerHTML = ''; return; }
  host.innerHTML = entries.map(id => {
    const it = DEEP.find(x => x.id === id);
    const st = state.radar.detail[id];
    if (!it) return '';
    if (st.loading) return `<div class="r-card"><div class="skeleton"></div></div>`;
    const d = st.data || {};
    let body = '';
    if (id === 'comp') {
      const mix = (d.mix && d.mix.length ? d.mix : (d.bySub || [])).slice(0, 6);
      const max = Math.max(1, ...mix.map(r => r.count));
      body = mix.length ? `<p class="r-sub" style="margin-top:0">이 동네 업종 구성 ${d.mixSampled ? '(표본)' : ''}</p>` +
        mix.map(r => `<div class="r-bar"><span class="t">${esc(r.name)}</span><span class="b"><i style="width:${Math.round(r.count / max * 100)}%"></i></span><span class="n">${fmtNum(r.count)}</span></div>`).join('')
        : '<p class="r-sub">세부 업종 분포를 불러오지 못했어요.</p>';
      if (d.byFloor && d.byFloor.length) body += `<div class="r-detail">${d.byFloor.map(f => `<div class="r-line"><span>같은 업종 · ${esc(f.name)}</span><b>${fmtNum(f.count)}곳</b></div>`).join('')}</div>`;
    } else if (id === 'trend') {
      body = uniqTrades(d.recent).map(x => `<div class="r-line"><span>${esc(x.umd || '')} · ${esc(x.use || '')} · ${esc(x.ym ? ymLabel(x.ym) : '')}</span><b>${x.amountMan != null ? (Number(x.amountMan) / 10000).toFixed(1) + '억' : '-'}</b></div>`).join('') || '<p class="r-sub">최근 거래 내역을 불러오지 못했어요.</p>';
    } else {
      const rows = (d.complexes || []).slice(0, 8);
      body = rows.map(c => `<div class="r-line"><span>${esc(c.name)}</span><b>${c.opRate != null ? c.opRate + '%' : '-'}${c.emp != null ? ' · ' + fmtNum(c.emp) + '명' : ''}</b></div>`).join('') || '<p class="r-sub">산단 통계를 불러오지 못했어요.</p>';
    }
    return `<div class="r-card" style="border-color:#EFDFC0">
      <div class="r-head"><span class="nm">${esc(it.title)}</span>${statusChip(st.status)}</div>
      <div class="r-detail" style="border-top:0;margin-top:8px;padding-top:0">${body}</div>
      <p class="r-src">오늘 하루만 열려 있어요.</p>
    </div>`;
  }).join('');
}

/* ---------- 분석 ---------- */
function pillarBoxHTML(k, pl, cls, chart) {
  if (!pl) {
    return `<div class="pillar"><div class="p-k">${k}</div><div class="p-s" style="color:#C9C2B4">?</div><div class="p-ch">모름</div></div>`;
  }
  const ten = (chart && k !== '日') ? tenGod(chart.day.s, pl.s) : '';
  return `<div class="pillar ${cls || ''}"><div class="p-k">${k}</div><div class="p-s">${STEMS[pl.s].ch}<br>${BRANCHES[pl.b].ch}</div><div class="p-ch">${STEMS[pl.s].kr}${BRANCHES[pl.b].kr}</div>${ten ? `<div class="p-ss">${ten}</div>` : ''}</div>`;
}
function renderAnalysis() {
  const f = state.fortune;
  const today = kstToday();
  $('#anDate').textContent = dateLabel(today);
  const chart = f.chart;

  const saju = chart ? `<div class="saju">
      ${pillarBoxHTML('時', chart.hour, '', chart)}
      ${pillarBoxHTML('日', chart.day, 'me', chart)}
      ${pillarBoxHTML('月', chart.month, '', chart)}
      ${pillarBoxHTML('年', chart.year, '', chart)}
    </div>
    <p class="hint" style="margin-top:12px">일간 <b style="color:#8A6A1F">${STEMS[chart.day.s].ch}(${STEMS[chart.day.s].kr}·${STEMS[chart.day.s].el})</b>${josa(STEMS[chart.day.s].el, '이/가')} 사장님의 중심 기운이에요. 아래 글자는 그 기운에서 본 십성입니다.</p>`
    : `<div class="card" style="border-color:#EFDFC0;background:#FFFDF7;margin-top:0">
        <p>생일을 넣으면 사장님 사주와 십성까지 같이 봐 드려요. 지금은 오늘 일진과 업종 기운만 반영한 공통 운세예요.</p>
        <button class="btn-ghost" type="button" data-birth-open style="margin-top:10px">내 생일로 맞춤 풀이 보기</button>
      </div>`;

  /* 오행 분포 — 사주 여섯~여덟 글자의 오행 개수 */
  const elCount = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
  if (chart) {
    [chart.year, chart.month, chart.day, chart.hour].filter(Boolean).forEach(p => {
      elCount[STEMS[p.s].el] += 1;
      const mainCh = HIDDEN[BRANCHES[p.b].ch][0];
      const mi = STEMS.findIndex(s => s.ch === mainCh);
      if (mi >= 0) elCount[STEMS[mi].el] += 1;
    });
  }
  const elMax = Math.max(1, ...Object.values(elCount));
  const elBar = Object.keys(elCount).map(k => `
    <div>${k}<b>${elCount[k]}</b>
      <div class="b"><i style="width:${Math.round(elCount[k] / elMax * 100)}%"></i></div>
    </div>`).join('');

  /* 십성 표 (일진 기준) */
  const tenRows = (() => {
    if (!chart) return '';
    const rows = [];
    rows.push(['오늘 천간 ' + STEMS[f.P.day.s].kr, tenGod(chart.day.s, f.P.day.s)]);
    const hid = HIDDEN[BRANCHES[f.P.day.b].ch][0];
    rows.push(['오늘 지지 ' + BRANCHES[f.P.day.b].kr + '의 속 기운', tenGod(chart.day.s, STEMS.findIndex(s => s.ch === hid))]);
    rows.push(['올해 천간 ' + STEMS[f.P.year.s].kr, tenGod(chart.day.s, f.P.year.s)]);
    rows.push(['이번 달 천간 ' + STEMS[f.P.month.s].kr, tenGod(chart.day.s, f.P.month.s)]);
    return `<div class="ten-list">${rows.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>`;
  })();

  $('#anBody').innerHTML = `
    ${chart ? '' : `<div class="guest-note">
      <div class="gn-tx"><b>지금은 날짜·일진 기준 공통 운세</b><span>사장님 사주로 본 점수는 생일을 넣어야 나옵니다.</span></div>
      <button class="btn-mini" type="button" data-birth-open>생일 넣기</button>
    </div>`}
    <div class="hero">
      <div class="big">${f.total}<small>점</small></div>
      <div class="cap">오늘의 운세 · ${f.gzKr}일 · ${f.shinKr}일 · ${f.bandLabel}</div>
      <div class="sub-scores">
        <div><div class="k">재물운</div><div class="v">${f.jae}</div></div>
        <div><div class="k">손님운</div><div class="v">${f.son}</div></div>
        <div><div class="k">성장운</div><div class="v">${f.seong}</div></div>
      </div>
    </div>

    <div class="card">
      <div class="card-title"><span class="nm">사장님 사주</span><span class="badge">${chart ? '생일로 계산' : '생일 미입력'}</span></div>
      ${saju}
      ${chart ? `<div class="el-bar" style="margin-top:14px">${elBar}</div><p class="hint" style="text-align:center">사주 글자의 오행 분포입니다.</p>` : ''}
    </div>

    <div class="card">
      <div class="card-title"><span class="nm">오늘 일진</span></div>
      <div class="kv"><span>오늘 간지</span><b>${f.gzKr}일 · ${f.shinKr}일</b></div>
      <div class="kv"><span>올해 · 이번 달</span><b>${STEMS[f.P.year.s].kr}${BRANCHES[f.P.year.b].kr}년 · ${STEMS[f.P.month.s].kr}${BRANCHES[f.P.month.b].kr}월</b></div>
      ${chart ? `<div class="kv"><span>일진이 내게</span><b>${f.ten} · ${TEN_GROUP[f.ten]}</b></div>` : ''}
      ${chart ? `<div class="kv"><span>천간 · 지지</span><b>${[f.stem.type ? '천간 ' + f.stem.type : '천간 무난', f.branch.type === 'same' ? '지지 같음' : f.branch.type ? '지지 ' + f.branch.type : '지지 무난'].join(' · ')}</b></div>` : ''}
      <div class="kv"><span>업종 기운</span><b>${f.bizEl ? `${f.biz.label} · ${EL_KR[f.bizEl]}` : '업종 공통 · 날짜·일진 기준'}</b></div>
      <p style="margin-top:10px">${esc(f.reading)}</p>
    </div>

    ${tenRows ? `<div class="card">
      <div class="card-title"><span class="nm">십성으로 본 오늘</span><span class="badge">일간 기준</span></div>
      ${tenRows}
      <p class="hint">${f.tenKr ? esc(f.tenKr) : ''} — 오늘은 이 기운이 사장님 사업에 먼저 닿아요.</p>
    </div>` : ''}

    <div class="card">
      <div class="card-title"><span class="nm">손님이 몰리는 시간</span></div>
      <div class="slot"><span class="tag hot">대박</span><span class="t">${f.best.time}</span><span class="b">${f.best.label} · ${f.best.he} 기운</span></div>
      <div class="slot"><span class="tag">좋음</span><span class="t">${f.second.time}</span><span class="b">${f.second.label} · ${f.second.he} 기운</span></div>
      <div class="slot"><span class="tag warn">피할 시간</span><span class="t">${f.worst.time}</span><span class="b">${f.worst.label} · ${f.worst.he} 기운</span></div>
      <p style="margin-top:10px">${esc(f.hourNote)}</p>
    </div>

    <div class="card">
      <div class="card-title"><span class="nm">재물 · 손님 · 성장</span></div>
      <p><b style="color:#A87F2C">재물</b> ${esc(f.jaeLine)}</p>
      <p><b style="color:#A87F2C">손님</b> ${esc(f.sonLine)}</p>
      <p><b style="color:#A87F2C">성장</b> ${esc(f.seongLine)}</p>
    </div>

    <div class="card" style="border-color:#F3D6D0">
      <div class="card-title"><span class="nm">오늘 피할 것</span></div>
      <ul style="margin:0;padding:0;list-style:none">
        ${f.cautions.map(t => `<li class="li bad"><span class="n">!</span><span>${esc(t)}</span></li>`).join('')}
      </ul>
    </div>

    <div class="card">
      <div class="card-title"><span class="nm">이번 주에 남길 것</span></div>
      <ul style="margin:0;padding:0;list-style:none">
        ${f.growth.map((t, i) => `<li class="li"><span class="n">${i + 1}</span><span>${esc(t)}</span></li>`).join('')}
      </ul>
    </div>

    <button class="btn-ghost" id="anSaveBtn">오늘 부적 저장 · 공유하기</button>
    <p class="hint" style="text-align:center;margin-top:12px">일진·사주는 만세력 계산(60갑자·십성)으로 봐요. 월주는 절기 근사일 기준이라 절기 하루 전후는 하루 차이가 날 수 있습니다.</p>
  `;
  const b = $('#anSaveBtn');
  if (b) b.addEventListener('click', openShareSheet);
  $$('#anBody [data-go]').forEach(el => el.addEventListener('click', () => showScreen(el.dataset.go)));
}

/* ---------- 달력 ---------- */
function dayReasons(f) {
  const out = [];
  const tEl = f.todayEl;
  if (f.chart) {
    const dEl = STEMS[f.chart.day.s].el;
    const myCh = STEMS[f.chart.day.s].ch;
    if (dEl === tEl) out.push(['같은 기운', `오늘 일진의 ${EL_KR[tEl]} 기운이 사장님 일간 ${myCh}(${EL_KR[dEl]})와 같습니다. 힘이 겹쳐 밀어붙인 만큼 남는 날입니다.`]);
    else if (SAENG[tEl] === dEl) out.push(['상생', `오늘의 ${EL_KR[tEl]} 기운이 사장님의 ${EL_KR[dEl]} 기운을 살립니다(상생). 준비해 둔 일을 꺼내기 좋습니다.`]);
    else if (SAENG[dEl] === tEl) out.push(['기운 나감', `사장님의 ${EL_KR[dEl]} 기운이 오늘 ${EL_KR[tEl]} 기운으로 흘러 나갑니다. 벌이기보다 지키는 날입니다.`]);
    else if (GEUK[tEl] === dEl) out.push(['기운 눌림', `오늘의 ${EL_KR[tEl]} 기운이 사장님의 ${EL_KR[dEl]} 기운을 누릅니다. 확인·점검이 먼저입니다.`]);
    else out.push(['기운 씀', `사장님의 ${EL_KR[dEl]} 기운이 오늘 ${EL_KR[tEl]} 기운을 이깁니다. 미뤄 둔 결단을 처리하기 좋습니다.`]);
  } else {
    out.push(['사주 미입력', '생년월일을 넣으면 사장님 일간과 오늘 일진의 상생·합까지 함께 봐요.']);
  }
  if (f.stem && f.stem.type) out.push(['천간 ' + f.stem.type, f.stem.note]);
  if (f.branch && f.branch.type) out.push(['지지 ' + (f.branch.type === 'same' ? '같음' : f.branch.type), f.branch.note]);
  out.push(['12직성', `${f.shin}(${f.shinKr})일 — ${SHIN_DESC[f.shin] || ''}`]);
  out.push(['점수', `사업 <b>${f.total}</b>점, 재물 <b>${f.jae}</b>점, 손님 <b>${f.son}</b>점. 이 세 숫자로 대박일인지, 계약하기 좋은 날인지, 쉬는 날인지 정해요.`]);
  return out;
}
function purposeChips(f, kind) {
  const on = new Set();
  if (kind === 'daebak') { on.add('개업'); on.add('재물'); }
  if (kind === 'contract') { on.add('계약'); on.add('인사'); }
  if (f.total >= 88 && f.goodShin) on.add('개업');
  if (f.jae >= 85) on.add('재물');
  if (f.son >= 85) on.add('인사');
  const active = ['재물', '계약', '개업', '인사'].filter(k => on.has(k));
  return `<p class="purpose-line">어울리는 일 — <b>${active.join(', ')}</b></p>`;
}
function kindOf(f) {
  if (f.chung) return f.total >= 86 ? 'contract' : 'rest';
  if (f.total >= 88 && f.goodShin) return 'daebak';
  if (f.total >= 82 && f.goodShin) return 'contract';
  if (f.total >= 88) return 'contract';
  if (f.total <= 66 || f.shin === '破') return 'rest';
  return 'normal';
}
function calData(y, m) {
  const days = new Date(y, m, 0).getDate();
  const out = [];
  for (let d = 1; d <= days; d++) {
    const f = computeFortune(state.profile, new Date(y, m - 1, d));
    out.push({ d, f, kind: kindOf(f) });
  }
  return out;
}
function renderCalendar() {
  const y = state.calY, m = state.calM;
  $('#calMonth').textContent = `${y}년 ${m}월`;
  const data = calData(y, m);
  const nDae = data.filter(x => x.kind === 'daebak').length;
  const nCon = data.filter(x => x.kind === 'contract').length;
  const nRest = data.filter(x => x.kind === 'rest').length;
  const note = $('#calNote');
  if (note) {
    note.innerHTML = state.profile.birth ? '' : `<div class="guest-note" style="margin-top:0">
      <div class="gn-tx"><b>지금은 날짜·일진 기준 공통 길일</b><span>생일을 넣으면 사장님 사주 기준 길일로 바뀝니다.</span></div>
      <button class="btn-mini" type="button" data-birth-open>생일 넣기</button>
    </div>`;
  }
  $('#calSummary').innerHTML = `
    <span><i class="dotm g"></i>대박일<b>${nDae}일</b></span>
    <span><i class="dotm c"></i>계약길일<b>${nCon}일</b></span>
    <span><i class="dotm r"></i>휴식일<b>${nRest}일</b></span>`;

  const first = new Date(y, m - 1, 1).getDay();
  let html = DOW.map((w, i) => `<div class="dow${i === 0 ? ' sun' : ''}">${w}</div>`).join('');
  for (let i = 0; i < first; i++) html += '<div class="day empty"></div>';
  const todayStr = kstYmd();
  data.forEach(x => {
    const ds = `${y}-${pad2(m)}-${pad2(x.d)}`;
    const ck = state.data.checks[ds];
    const cls = ['day', x.kind !== 'normal' ? x.kind : '', ds === todayStr ? 'today' : '',
      new Date(y, m - 1, x.d).getDay() === 0 ? 'sun' : '',
      state.selDay === ds ? 'sel' : '', ck && ck.done ? 'ckdone' : ''].filter(Boolean).join(' ');
    html += `<button class="${cls}" data-day="${ds}"><span class="dn">${x.d}</span><i class="bar"></i></button>`;
  });
  $('#calGrid').innerHTML = html;
  $$('#calGrid .day[data-day]').forEach(el => {
    el.addEventListener('click', () => { state.selDay = el.dataset.day; renderCalendar(); });
  });

  if (!state.selDay) state.selDay = todayStr;
  const [sy, sm, sd] = state.selDay.split('-').map(Number);
  const sf = computeFortune(state.profile, new Date(sy, sm - 1, sd));
  const k = kindOf(sf);
  const kt = {
    daebak: '개업·오픈·판촉을 걸기 좋은 날',
    contract: '계약·거래처 미팅·서명에 좋은 날',
    rest: '무리한 확장보다 정비와 휴무에 쓰는 날',
    normal: '루틴을 지키면 무리 없는 날'
  }[k];
  const dayRecord = state.data.checks[state.selDay];

  $('#calDetail').innerHTML = `
    <div class="card day-detail">
      <div class="dd-top">
        <span class="dd-date">${sm}월 ${sd}일 (${DOW[new Date(sy, sm - 1, sd).getDay()]})</span>
        <span class="dd-gz">${sf.gzKr}일 · ${sf.shinKr}일</span>
      </div>
      <div class="r-big" style="margin-top:10px"><b>${sf.total}</b><small>점 · ${sf.bandLabel}</small></div>
      <p style="margin-top:10px">${kt}</p>
      <p style="margin-top:8px" class="gold">${esc(sf.headline)}</p>
      <div class="purpose" aria-label="추천 목적">${purposeChips(sf, k)}</div>
      <div class="why-card">
        <h5>왜 이 날인가 <span style="font-size:14px;color:#6E6357;font-weight:500">사장님 일간 × 그날 일진</span></h5>
        <div class="reason-list">
          ${dayReasons(sf).map(([rk, rx]) => `<div class="reason"><span class="rk">${esc(rk)}</span><span class="rx">${rx}</span></div>`).join('')}
        </div>
      </div>
      <div class="slot" style="margin-top:12px;padding-top:12px;border-bottom:0">
        <span class="tag">대박 시간</span><span class="t">${sf.best.time}</span><span class="b">${sf.best.label}</span>
      </div>
      ${dayRecord ? `<p class="hint" style="margin-top:10px">이날의 가게 체크: ${dayRecord.done ? '✔ 완료' : '미완료'} — ${esc(dayRecord.text || '')}</p>` : ''}
    </div>`;

  const daeList = data.filter(x => x.kind === 'daebak').slice(0, 4);
  const conList = data.filter(x => x.kind === 'contract').slice(0, 5);
  $('#calList').innerHTML = `
    <div class="card">
      <div class="card-title"><span class="nm">${m}월 추천</span></div>
      <p><span style="color:#A87F2C;font-weight:600">대박일</span> ${daeList.length ? daeList.map(x => `${x.d}일(${DOW[new Date(y, m - 1, x.d).getDay()]})`).join(' · ') : '이번 달은 없습니다'}</p>
      <p><span style="color:#A87F2C;font-weight:600">계약길일</span> ${conList.length ? conList.map(x => `${x.d}일`).join(', ') : '이번 달은 없습니다'}</p>
      <p style="color:#6E6357;font-size:14.5px">사장님 사주와 그날 일진을 함께 본 결과예요. 계약처럼 되돌리기 어려운 일은 하루 더 두고 결정하세요.</p>
      <button class="btn-ghost" id="btnCalWhy" style="margin-top:10px">길일 기준 보기</button>
    </div>`;
  const why = $('#btnCalWhy');
  if (why) why.addEventListener('click', openCalendarWhy);
}

function openCalendarWhy() {
  openSheet('길일은 이렇게 골라요', `
    <div class="card" style="border-top:0;padding-top:0">
      <p><b>점수</b> — 사장님 사주와 그날 일진이 잘 맞는지, 열두 직성을 함께 봐서 45~99점을 매겨요.</p>
      <p><b>대박일</b> — 88점이 넘고 成·開·定 같은 좋은 날이 겹치면 골라요. 개업이나 판촉을 걸기 좋은 날이에요.</p>
      <p><b>계약길일</b> — 82점이 넘으면서 마무리에 좋은 날이에요. 다만 사장님과 그날이 부딪치면(충) 계약일에서 빼고 쉬는 날로 돌려요.</p>
      <p><b>휴식일</b> — 66점 이하이거나 破(파)일이에요. 새 일을 벌이기보다 정비하는 날입니다.</p>
    </div>
    <div class="card">
      <div class="card-title"><span class="nm">쉬운 말로</span></div>
      <p><b>상생</b> — 나무→불→흙→쇠→물→나무 순서로 서로 도와주는 사이예요. 오늘 기운이 사장님을 살리면 준비한 일을 꺼내기 좋아요.</p>
      <p><b>합</b> — 서로 잘 맞는 짝이에요. 일이 부드럽게 풀립니다.</p>
      <p><b>충</b> — 부딪치는 날이에요. 일정이 바뀌거나 말실수가 나올 수 있으니 서두른 서명은 피하세요.</p>
    </div>
    <p class="foot-note">재미로 보는 참고값이에요.<br>월주는 절기 하루 전후로 하루쯤 달라질 수 있습니다.</p>`);
}

/* ---------- MY ---------- */
function renderMy() {
  const p = state.profile, f = state.fortune;
  const chart = f ? f.chart : myChart(p);
  const bizLabel = p.biz ? BIZ[p.biz].label : '업종 공통';
  $('#mySub').textContent = `${bizLabel}${p.birth ? ' · ' + p.birth + '생' : ''}`;

  const saju = chart ? `<div class="saju">
      ${pillarBoxHTML('時', chart.hour, '', chart)}
      ${pillarBoxHTML('日', chart.day, 'me', chart)}
      ${pillarBoxHTML('月', chart.month, '', chart)}
      ${pillarBoxHTML('年', chart.year, '', chart)}
    </div>` : `<p class="hint" style="margin-top:0">지금은 날짜·일진 기준 공통 운세입니다. 생일을 넣으면 사주 네 기둥까지 보여 드려요.</p>
    <button class="btn-ghost" type="button" data-birth-open>내 생일로 맞춤 풀이 보기</button>`;

  const last7 = (() => {
    const t = kstToday(); const rows = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() - i);
      const rec = state.data.checks[ymd(d)];
      rows.push(`<div class="kv"><span>${dstr(d)}</span><b>${rec ? (rec.done ? '✔ 완료' : '—') : '—'}</b></div>`);
    }
    return rows.join('');
  })();

  $('#myBody').innerHTML = `
    <div class="card" style="margin-top:6px">
      <div class="card-title"><span class="nm">사주 팔자</span>${chart ? `<span class="pct" style="font-size:15px;color:#6E6357;font-weight:600">일간 ${STEMS[chart.day.s].ch}(${STEMS[chart.day.s].el})</span>` : ''}</div>
      ${saju}
    </div>

    <div class="card">
      <div class="card-title"><span class="nm">오늘의 일진</span></div>
      <div class="kv"><span>날짜</span><b>${dateLabel(kstToday())}</b></div>
      <div class="kv"><span>일진</span><b>${f ? `${f.gzKr}일 · ${f.shinKr}일` : '-'}</b></div>
      ${chart && f ? `<div class="kv"><span>일진이 내게</span><b>${f.ten}</b></div>` : ''}
      <div class="kv"><span>오늘의 총운</span><b>${f ? `${f.total}점 · ${f.bandLabel}` : '-'}</b></div>
    </div>

    <div class="card">
      <div class="card-title"><span class="nm">저장된 정보</span><span class="badge">${p.region.dong ? esc(regionLabel()) : '동네 미설정'}</span></div>      <div class="kv"><span>생년월일</span><b>${p.birth ? esc(p.birthRaw || p.birth) + (p.birthCal === 'lunar' ? ' (음력' + (p.birthLeap ? '·윤달' : '') + ')' : ' (양력)') : '미입력'}</b></div>
      ${p.birthCal === 'lunar' && p.birth && p.birth !== p.birthRaw ? `<div class="kv"><span>양력 변환</span><b>${esc(p.birth)}</b></div>` : ''}
      <div class="kv"><span>태어난 시간</span><b>${p.time === 'unknown' || p.time === '' ? '모름' : (BRANCHES[Number(p.time)] ? BRANCHES[Number(p.time)].ch + '시 (' + BRANCHES[Number(p.time)].kr + '시)' : '-')}</b></div>
      <div class="kv"><span>성별</span><b>${p.gender === 'm' ? '남' : p.gender === 'f' ? '여' : '선택 안 함'}</b></div>
      <div class="kv"><span>업종</span><b>${p.biz ? esc(BIZ[p.biz].label) : '업종 공통'}</b></div>
      <div class="kv"><span>가게 동네</span><b>${p.region.dong ? esc(regionLabel()) : '미설정'}</b></div>
      <button class="btn-ghost" type="button" data-birth-open style="margin-top:12px">${p.birth ? '생일·태어난 시간 바꾸기' : '내 생일로 맞춤 풀이 보기'}</button>
      <button class="btn-ghost" id="btnMyRegion" type="button" style="margin-top:10px">${p.region.dong ? '가게 동네 바꾸기' : '동네 넣고 레이더 보기'}</button>
      <button class="birth-edit" id="btnMyEdit" type="button">가게 정보 한 번에 입력·수정</button>
    </div>

    <div class="card">
      <div class="card-title"><span class="nm">데이터 연결 상태</span><span class="badge">${API && API.configured ? '연결됨' : '예시 데이터'}</span></div>
      <div class="kv"><span>공공데이터 연결</span><b>${API && API.configured ? '연결됨' : '아직 연결 전 (예시로 보여 드려요)'}</b></div>
      <div class="kv"><span>상가·상권</span><b>${esc(API ? API.sources.stores : '-')}</b></div>
      <div class="kv"><span>상업업무용 실거래</span><b>${esc(API ? API.sources.trades : '-')}</b></div>
      <div class="kv"><span>산단 동향</span><b>${esc(API ? API.sources.industry : '-')}</b></div>
      <p class="hint">인증키는 프록시 서버에만 있고, 이 페이지·저장소에는 없습니다.</p>
    </div>

    <div class="card">
      <div class="card-title"><span class="nm">오늘의 가게 체크 기록</span><span class="badge">최근 7일</span></div>
      ${last7}
      <p class="hint" style="margin-top:8px">이번 주 ${weekDoneCount()}번 · 연속 ${streakDays()}일 · 누적 ${totalDoneCount()}일 완료</p>
    </div>

    <button class="btn-ghost" id="mySaveAmulet">오늘 부적 저장 · 공유하기</button>
    <button class="btn-ghost" id="myReset" style="border-color:#F0CFC9;color:#C22722">저장한 정보 지우고 처음부터</button>
    <p class="hint" style="text-align:center;margin-top:16px">운세는 재미로 보는 오늘의 참고입니다.<br>계약·투자 같은 큰 결정은 사장님 판단으로.</p>
  `;

  const edit = $('#btnMyEdit');
  if (edit) edit.addEventListener('click', () => {
    state.setup.returnTo = 'my';
    showScreen('setup');
  });
  const myRegion = $('#btnMyRegion');
  if (myRegion) myRegion.addEventListener('click', () => {
    state.radar.edit = true;
    state.radar.draft = null;
    showScreen('radar');
  });
  $('#mySaveAmulet').addEventListener('click', openShareSheet);
  $('#myReset').addEventListener('click', () => {
    if (!window.confirm('이 기기에 저장한 정보를 모두 지우고 처음 화면으로 돌아갑니다. 계속할까요?')) return;
    state.profile = { ...DEFAULT_PROFILE, region: { ...DEFAULT_REGION } };
    state.data = { v: 2, checks: {}, lastCheckId: null, visits: 0, firstSeen: null, events: {}, planner: {}, plannerOpen: {}, unlocks: {}, proAsk: false };
    state.entered = false;
    state.fortune = null;
    state.radar = { status: 'idle', data: null, detail: {}, loading: false, open: {} };
    saveState();
    fillSetup();
    showScreen('intro');
    toast('저장한 정보를 지웠어요');
  });
}

/* ---------- 첫 화면 · 정보 입력 ---------- */
function sidoOptionsHTML(sel) {
  return ['<option value="">시/도 선택</option>'].concat(
    SIDO.map(s => `<option value="${s.cd}"${sel === s.cd ? ' selected' : ''}>${s.nm}</option>`)
  ).join('');
}
function fillSetup() {
  const p = state.profile;
  const sid = $('#st-sido');
  if (sid) sid.innerHTML = sidoOptionsHTML(p.region.sidoCd || '');
  const sg = $('#st-sigungu');
  if (sg) sg.value = p.region.sigungu || '';
  const dg = $('#st-dong');
  if (dg) dg.value = p.region.dong || '';
  const b = $('#st-birth');
  if (b) { b.value = p.birthRaw || p.birth || ''; b.max = kstYmd(); }
  const t = $('#st-time');
  if (t) t.innerHTML = timeOptionsHTML(p.time || 'unknown');
  const g = $('#ob-biz');
  if (g) g.innerHTML = bizGridHTML(p.biz);
  setSeg('#st-cal', 'cal', p.birthCal || 'solar');
  setSeg('#st-gender', 'gender', p.gender || '');
  syncLunarUI();
  updateRegionStatus(p.region.note || '');
}
function setSeg(sel, key, val) {
  $$(sel + ' .seg-btn').forEach(btn => {
    const v = btn.dataset[key] != null ? btn.dataset[key] : '';
    btn.classList.toggle('on', v === String(val));
    btn.setAttribute('aria-pressed', v === String(val) ? 'true' : 'false');
  });
}
function currentCal() {
  const on = $('#st-cal .seg-btn.on');
  return on ? on.dataset.cal : 'solar';
}
function syncLunarUI() {
  const lunar = currentCal() === 'lunar';
  const row = $('#st-leap-row');
  if (row) row.hidden = !lunar;
  const hint = $('#st-birth-hint');
  if (!hint) return;
  const b = $('#st-birth');
  const y = b && b.value ? Number(b.value.slice(0, 4)) : 0;
  if (!lunar) {
    hint.textContent = '양력 생일을 넣어 주세요. 예: 1982-01-02';
    return;
  }
  const leap = y ? lunarLeapMonth(y) : 0;
  hint.textContent = leap
    ? `${y}년 음력에는 윤${leap}월이 있어요. 윤달 생일이면 아래를 체크해 주세요.`
    : '음력 생일을 넣으면 양력으로 바꿔서 계산해요.';
  if (row && !leap) { const cb = $('#st-leap'); if (cb) cb.checked = false; }
}
function updateRegionStatus(msg) {
  const el = $('#st-region-status');
  if (!el) return;
  if (msg) { el.textContent = msg; return; }
  const r = state.profile.region;
  el.textContent = r && r.dong && r.resolved
    ? `${regionLabel()} 기준으로 저장됨`
    : '동네를 확인하면 같은 업종 가게 수와 상가 거래가 열려요.';
}
function readSetup() {
  const sidoSel = $('#st-sido');
  const sidoCd = sidoSel ? sidoSel.value : '';
  const sidoNm = sidoCd ? (SIDO.find(s => s.cd === sidoCd) || {}).nm || '' : '';
  const raw = $('#st-birth') ? $('#st-birth').value : '';
  const cal = currentCal();
  const leap = !!($('#st-leap') && $('#st-leap').checked && cal === 'lunar');
  const time = $('#st-time') ? $('#st-time').value : 'unknown';
  const g = $('#st-gender .seg-btn.on');
  const bis = $('#ob-biz .biz-btn.on');
  return {
    sidoCd, sidoNm,
    sigungu: ($('#st-sigungu') ? $('#st-sigungu').value : '').trim(),
    dong: ($('#st-dong') ? $('#st-dong').value : '').trim(),
    raw, cal, leap, time,
    gender: g ? g.dataset.gender : '',
    biz: bis ? bis.dataset.biz : null
  };
}
function toSolarFromInput(raw, cal, leap) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  if (cal !== 'lunar') return raw;
  const [y, m, d] = raw.split('-').map(Number);
  const dt = lunarToSolar(y, m, d, leap);
  return dt ? isoOf(dt) : null;
}
async function checkRegion(manual) {
  const s = readSetup();
  if (!s.sigungu) { if (manual) toast('시/군/구를 먼저 넣어 주세요'); return; }
  if (!API) { updateRegionStatus('지금은 예시 숫자로 보여 드려요. 저장하면 입력한 동네 그대로 열립니다.'); return; }
  updateRegionStatus('동네 확인 중… (법정동은 최대 10초)');
  const run = (async () => {
  const res = await API.region({ sido: s.sidoNm, sigungu: s.sigungu, dong: s.dong });
  const d = res.data || {};
  if (d.resolved && d.matched) {
    state.setup.region = {
      sido: s.sidoNm, sidoCd: s.sidoCd,
      sigungu: s.sigungu, dong: s.dong,
      signguCd: d.matched.signguCd || '', adongCd: d.matched.adongCd || '',
      signguNm: d.matched.signguNm || s.sigungu, adongNm: d.matched.adongNm || '',
      resolved: true, note: ''
    };
    const label = `${s.sidoNm} ${d.matched.signguNm || s.sigungu}${d.matched.adongNm ? ' · ' + d.matched.adongNm : ''}`;
    updateRegionStatus(`${label} 기준으로 확인했습니다.${d.matched.dong && d.matched.dong !== s.dong ? ' (입력한 ' + s.dong + josa(s.dong, '은/는') + ' ' + d.matched.adongNm + '에 속합니다)' : ''}`);
    track('region_resolved');
  } else {
    state.setup.region = {
      sido: s.sidoNm, sidoCd: s.sidoCd, sigungu: s.sigungu, dong: s.dong,
      signguCd: '', adongCd: '', signguNm: '', adongNm: '', resolved: false,
      note: (d.note || '동네를 확인하지 못했어요. 시/군/구까지만 저장하고 예시로 보여 드려요.')
    };
    updateRegionStatus(state.setup.region.note);
  }
  if (manual) track('region_check');
  })();
  state.setup.pending = run;
  try { await run; } finally { if (state.setup.pending === run) state.setup.pending = null; }
}
async function saveProfile() {
  const s = readSetup();
  if (!s.raw) { toast('생년월일을 넣어 주세요'); return; }
  const solar = toSolarFromInput(s.raw, s.cal, s.leap);
  if (!solar) { toast(s.cal === 'lunar' ? '음력 날짜를 확인해 주세요 (윤달 포함)' : '생년월일을 확인해 주세요'); return; }
  if (!s.biz) { toast('업종을 먼저 골라 주세요'); return; }
  if (!s.sigungu || !s.dong) { toast('가게 동네(시/군/구·동)를 넣어 주세요'); return; }

  const btn = $('#btnSetupSave');
  if (btn) btn.disabled = true;
  try {
    if (state.setup.pending) { toast('동네를 확인하고 있어요…'); await state.setup.pending; }
    const upToDate = state.setup.region && state.setup.region.sigungu === s.sigungu
      && state.setup.region.dong === s.dong && state.setup.region.sido === s.sidoNm;
    if (!upToDate && API && API.configured) await checkRegion(false);
  } finally {
    if (btn) btn.disabled = false;
  }

  const prev = state.profile.region;
  let region;
  if (state.setup.region && state.setup.region.sigungu === s.sigungu && state.setup.region.dong === s.dong && state.setup.region.sido === s.sidoNm) {
    region = { ...state.setup.region };
  } else {
    region = {
      sido: s.sidoNm, sidoCd: s.sidoCd, sigungu: s.sigungu, dong: s.dong,
      signguCd: '', adongCd: '', signguNm: '', adongNm: '', resolved: false, note: ''
    };
  }
  const samePlace = prev && prev.sigungu === region.sigungu && prev.dong === region.dong && prev.sido === region.sido;
  if (!region.resolved && samePlace && prev.resolved) region = { ...prev };

  state.profile = {
    birth: solar,
    birthRaw: s.raw,
    birthCal: s.cal,
    birthLeap: s.cal === 'lunar' ? s.leap : false,
    time: s.time || 'unknown',
    gender: s.gender || '',
    biz: s.biz,
    region
  };
  state.setup.region = null;
  state.entered = true;
  saveState();
  state.fortune = computeFortune(state.profile, kstToday());
  state.calY = kstToday().getFullYear(); state.calM = kstToday().getMonth() + 1; state.selDay = kstYmd();
  state.radar = { status: 'idle', data: null, detail: {}, loading: false, open: {} };
  renderHome(); renderAnalysis(); renderMy(); renderCalendar();
  track('setup_complete');
  const back = state.setup.returnTo;
  state.setup.returnTo = null;
  showScreen(back === 'my' ? 'my' : 'home');
  toast(back === 'my' ? '저장했어요' : '저장했어요. 오늘 운세 열었어요');
  if (!region.resolved) {
    setTimeout(() => toast('동네를 확인하지 못했어요. 내 정보에서 다시 해 볼 수 있어요.'), 2600);
  }
}
/* 기존 호출 호환 */
function applyProfile(p, msg) { saveProfile(); if (msg) toast(msg); }

/* ---------- 점진적 입력 1: 생일만 받는 시트 (맞춤 풀이를 원할 때만) ---------- */
function syncBirthLeap() {
  const on = $('#bs-cal .seg-btn.on');
  const row = $('#bs-leap-row');
  if (row) row.hidden = !(on && on.dataset.cal === 'lunar');
}
function openBirthSheet() {
  const p = state.profile;
  openSheet('내 생일로 맞춤 풀이', `
    <p class="hint" style="margin-top:0">생일을 넣으면 오늘 일진이 사장님 사주에 어떻게 닿는지까지 봐 드려요. 넣지 않아도 지금 부적은 그대로 볼 수 있어요.</p>
    <div class="form-card" style="border-top:0;padding-top:8px">
      <div class="field">
        <label>생년월일</label>
        <div class="seg" id="bs-cal" role="group" aria-label="양력 음력 선택">
          <button type="button" class="seg-btn${p.birthCal === 'lunar' ? '' : ' on'}" data-cal="solar">양력</button>
          <button type="button" class="seg-btn${p.birthCal === 'lunar' ? ' on' : ''}" data-cal="lunar">음력</button>
        </div>
        <input class="input" type="date" id="bs-birth" value="${esc(p.birthRaw || p.birth || '')}" min="1930-01-01" max="${kstYmd()}">
        <label class="leap-row" id="bs-leap-row"${p.birthCal === 'lunar' ? '' : ' hidden'}>
          <input type="checkbox" id="bs-leap"${p.birthLeap ? ' checked' : ''}> <span>윤달(음력)로 입력</span>
        </label>
      </div>
      <div class="field">
        <label>태어난 시간 <span class="opt">(모르면 그냥 두세요)</span></label>
        <select class="input" id="bs-time">${timeOptionsHTML(p.time || 'unknown')}</select>
      </div>
      <div class="field">
        <label>성별 <span class="opt">(안 넣어도 돼요)</span></label>
        <div class="seg" id="bs-gender" role="group" aria-label="성별 선택">
          <button type="button" class="seg-btn${p.gender === 'm' ? ' on' : ''}" data-gender="m">남</button>
          <button type="button" class="seg-btn${p.gender === 'f' ? ' on' : ''}" data-gender="f">여</button>
          <button type="button" class="seg-btn${p.gender ? '' : ' on'}" data-gender="">선택 안 함</button>
        </div>
      </div>
    </div>
    <button class="btn-primary" id="bs-save" type="button">이 생일로 맞춤 풀이 보기</button>
    <p class="hint" style="text-align:center">생일은 이 폰에만 저장되고, 공유 링크에는 담기지 않아요.</p>
  `);
  $$('#bs-cal .seg-btn').forEach(b => b.addEventListener('click', () => { setSeg('#bs-cal', 'cal', b.dataset.cal); syncBirthLeap(); }));
  $$('#bs-gender .seg-btn').forEach(b => b.addEventListener('click', () => setSeg('#bs-gender', 'gender', b.dataset.gender)));
  const save = $('#bs-save');
  if (save) save.addEventListener('click', saveBirth);
}
function saveBirth() {
  const raw = ($('#bs-birth') || {}).value || '';
  const calBtn = $('#bs-cal .seg-btn.on');
  const cal = calBtn ? calBtn.dataset.cal : 'solar';
  const leap = !!($('#bs-leap') && $('#bs-leap').checked);
  const solar = toSolarFromInput(raw, cal, leap);
  if (!solar) { toast(cal === 'lunar' ? '음력 날짜를 확인해 주세요 (윤달 포함)' : '생년월일을 넣어 주세요'); return; }
  const p = state.profile;
  p.birth = solar;
  p.birthRaw = raw;
  p.birthCal = cal;
  p.birthLeap = cal === 'lunar' ? leap : false;
  p.time = ($('#bs-time') || {}).value || 'unknown';
  const gBtn = $('#bs-gender .seg-btn.on');
  p.gender = gBtn ? gBtn.dataset.gender : '';
  saveState();
  closeSheet();
  refreshAll();
  if (state.screen === 'intro' || state.screen === 'setup') { state.entered = true; showScreen('home'); }
  track('birth_saved');
  toast('생일을 넣었어요. 사장님 사주로 다시 봤어요');
}

/* ---------- 점진적 입력 2: 동네만 받는 레이더 폼 ---------- */
function hasRegion() {
  const r = state.profile.region || {};
  return !!(r.sigungu || r.dong);
}
function radarAskHTML() {
  const base = state.profile.region || {};
  const draft = state.radar.draft || null;
  const r = draft ? { ...base, ...draft } : base;
  const edit = !!state.radar.edit;
  return `
    <div class="radar-ask">
      <b>${edit ? '가게 동네 바꾸기' : '동네만 알려 주세요'}</b>
      <p>같은 업종 가게 수, 이번 달 상가 거래, 근처 산단 가동률은 동네를 알아야 보여 드려요. 생일은 필요 없습니다.</p>
      <div class="field" style="margin-top:16px">
        <label>업종 <span class="opt">(한 번만 누르면 맞춰 드려요)</span></label>
        <div class="biz-quick" id="rdBizQuick">${bizQuickHTML(state.profile.biz || null)}</div>
      </div>
      <div class="region-grid">
        <select class="input" id="rd-sido" aria-label="시/도">${sidoOptionsHTML(r.sidoCd || '')}</select>
        <input class="input" id="rd-sigungu" placeholder="시/군/구 (예: 천안시 동남구)" value="${esc(r.sigungu || '')}" autocomplete="off">
        <input class="input" id="rd-dong" placeholder="동/읍/면 (예: 청당동)" value="${esc(r.dong || '')}" autocomplete="off">
      </div>
      <button class="btn-primary" id="rd-save" type="button">이 동네로 레이더 보기</button>
      ${edit ? '<button class="btn-ghost" id="rd-cancel" type="button" style="margin-top:10px">바꾸지 않고 돌아가기</button>' : ''}
      <p class="hint" id="rd-status">동네는 시/군/구까지만 확인에 쓰고, 서버에 저장하지 않아요.</p>
    </div>
    <div class="r-card">
      <div class="r-head"><span class="nm">무엇을 보여 드리나요</span></div>
      <div class="r-line"><span>같은 업종 가게 수</span><b>상가정보</b></div>
      <div class="r-line"><span>이번 달 상가 거래</span><b>실거래가</b></div>
      <div class="r-line"><span>근처 산단 가동률</span><b>산업동향</b></div>
    </div>`;
}
async function saveRegion() {
  const sidoSel = $('#rd-sido');
  const sidoCd = sidoSel ? sidoSel.value : '';
  const sidoNm = sidoCd ? ((SIDO.filter(s => s.cd === sidoCd)[0] || {}).nm || '') : '';
  const sigungu = (($('#rd-sigungu') || {}).value || '').trim();
  const dong = (($('#rd-dong') || {}).value || '').trim();
  const st = $('#rd-status');
  if (!sigungu) {
    if (st) st.innerHTML = '<span class="rd-err">시/군/구를 먼저 넣어 주세요.</span>';
    toast('시/군/구를 먼저 넣어 주세요');
    return;
  }
  const btn = $('#rd-save');
  if (btn) btn.disabled = true;
  if (st) st.textContent = '동네 확인 중… (법정동은 최대 10초)';
  let region = {
    sido: sidoNm, sidoCd, sigungu, dong,
    signguCd: '', adongCd: '', signguNm: '', adongNm: '', resolved: false, note: ''
  };
  try {
    if (API && API.configured) {
      const res = await API.region({ sido: sidoNm, sigungu, dong });
      const d = (res && res.data) || {};
      if (d.resolved && d.matched) {
        region = {
          sido: sidoNm, sidoCd, sigungu, dong,
          signguCd: d.matched.signguCd || '', adongCd: d.matched.adongCd || '',
          signguNm: d.matched.signguNm || sigungu, adongNm: d.matched.adongNm || '',
          resolved: true, note: ''
        };
      } else {
        region.note = d.note || '동네를 확인하지 못했어요. 시/군/구까지만 저장하고 예시로 보여 드려요.';
      }
    }
  } catch (e) {
    region.note = '동네 확인이 지연되고 있어요. 시/군/구까지 저장하고 예시로 보여 드려요.';
  }
  state.profile.region = region;
  state.radar = { status: 'idle', data: null, detail: {}, loading: false, open: {}, edit: false };
  saveState();
  refreshAll();
  renderRadar();
  track('region_saved');
  toast(region.resolved ? '동네 레이더를 열었어요' : '저장했어요. 지금은 예시 숫자로 보여 드려요');
}

/* ---------- 화면 전환 ---------- */
function showScreen(name) {
  state.screen = name;
  if (name === 'home') state.entered = true;
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + name));
  $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.screen === name));
  /* B5: 생일·동네를 넣지 않아도 부적 화면은 탭과 함께 열린다 */
  const showTabs = state.entered && ['home', 'calendar', 'radar', 'planner', 'my'].indexOf(name) >= 0;
  $('#tabbar').classList.toggle('show', showTabs);
  if (name === 'home') renderHome();
  if (name === 'analysis') renderAnalysis();
  if (name === 'calendar') renderCalendar();
  if (name === 'radar') renderRadar();
  if (name === 'planner') renderPlanner();
  if (name === 'my') renderMy();
  if (name === 'setup') fillSetup();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ---------- 시트 ---------- */
function openSheet(title, html) {
  $('#sheetTitle').textContent = title;
  $('#sheetBody').innerHTML = html;
  $('#overlay').classList.add('open');
  $('#sheet').classList.add('open');
  document.body.style.overflow = 'hidden';
}
function closeSheet() {
  $('#overlay').classList.remove('open');
  $('#sheet').classList.remove('open');
  document.body.style.overflow = '';
}

/* ---------- 개업 체크리스트 (무료) ---------- */
const PLANNER_STEPS = [
  {
    id: 'biz', n: 1, title: '사업자등록·인허가',
    desc: '영업 전에 반드시 끝내야 하는 가장 앞 단계입니다.',
    tip: '사업자등록은 개업일부터 20일 안에 하면 됩니다. 홈택스에서 서류 없이 10분이면 끝나요.',
    todos: ['사업자등록 신청 (홈택스 또는 세무서)', '업종 인허가 확인 (식품위생·미용업·제조 등)', '사업용 계좌 만들기'],
    affil: [], ad: '세무·노무 상담 광고 자리'
  },
  {
    id: 'lease', n: 2, title: '위치·임대차 계약',
    desc: '나중에 바꾸기 가장 어려운 결정입니다. 문서로 확인하세요.',
    tip: '권리금은 말로만 주고받지 말고 계약서에 금액과 돌려받는 조건을 적어 두세요.',
    todos: ['보증금·월세·권리금·관리비 조건 확인', '건물 용도와 업종 허가가 맞는지 확인', '전기·수도·가스 용량 확인'],
    affil: [], ad: '상가 임대 매물 광고 자리'
  },
  {
    id: 'sign', n: 3, title: '간판·인테리어',
    desc: '첫인상을 정하는 단계. 공정 일정을 먼저 잡아 두세요.',
    tip: '간판은 허가 대상일 수 있어요. 구청에 먼저 물어보면 뜯어 고치는 일을 막습니다.',
    todos: ['간판·시트지 견적 2곳 이상 비교', '전기 공사 일정과 인테리어 일정 맞추기', '소방·피난 기준 확인'],
    affil: ['plan-sign'], ad: '인테리어 업체 광고 자리'
  },
  {
    id: 'pos', n: 4, title: '단말기·POS·주방 설비',
    desc: '오픈 날 결제가 막히면 하루가 날아갑니다.',
    tip: '카드 단말기는 개통까지 며칠 걸릴 수 있어요. 오픈 날짜에서 거꾸로 계산해 신청하세요.',
    todos: ['카드 단말기 신청·개통', 'POS·키오스크 설치와 메뉴 입력', '주방 설비 시운전 해 보기'],
    affil: ['plan-pos', 'plan-kitchen'], ad: '카드단말기·POS 광고 자리'
  },
  {
    id: 'fire', n: 5, title: '화재보험·배상책임',
    desc: '한 번의 사고로 오픈 전 자금이 날아가지 않게.',
    tip: '화재보험은 건물주 보험과 따로예요. 손님 배상까지 되는지 꼭 확인하세요.',
    todos: ['화재보험 가입 (건물주 보험과 별도 확인)', '배상책임보험 조건 확인', '소화기·경보기 설치'],
    affil: ['plan-fire'], ad: '보험 비교 광고 자리'
  },
  {
    id: 'hygiene', n: 6, title: '위생·비품·소모품',
    desc: '첫 손님을 받기 전 마지막 점검입니다.',
    tip: '첫 발주는 최소 수량으로. 손님 반응을 보고 두 번째 발주에서 늘리세요.',
    todos: ['위생용품·소모품 첫 발주', '청소·방역 한 번 돌리기', '쓰레기·분리배출 방식 확인'],
    affil: ['plan-clean'], ad: '비품 도매 광고 자리'
  },
  {
    id: 'open', n: 7, title: '오픈 알리기',
    desc: '가게가 지도에 뜨지 않으면 없는 가게입니다.',
    tip: '지도 등록은 사진 5장과 영업시간이 핵심이에요. 오픈 하루 전에 올려 두세요.',
    todos: ['네이버 플레이스·카카오맵 등록', '영업시간·메뉴·사진 올리기', '단골 후보 20명에게 오픈 소식 보내기'],
    affil: [], ad: '지역 광고 자리'
  }
];
function plannerState(id) {
  const v = state.data.planner && state.data.planner[id];
  return Array.isArray(v) ? v : [];
}
function plannerProgress() {
  let done = 0, total = 0;
  PLANNER_STEPS.forEach(st => {
    const v = plannerState(st.id);
    st.todos.forEach((_, i) => { total++; if (v[i]) done++; });
  });
  return { done, total, steps: PLANNER_STEPS.filter(st => {
    const v = plannerState(st.id);
    return st.todos.every((_, i) => v[i]);
  }).length };
}
/* 단계별로 제목·체크박스·제휴 한 줄만 펼쳐 두고, 설명·팁은 눌러서 연다 */
function renderPlanner() {
  const host = $('#plannerBody');
  if (!host) return;
  const pr = plannerProgress();
  const pct = pr.total ? Math.round(pr.done / pr.total * 100) : 0;

  host.innerHTML = `
    <div class="pl-progress">
      <div class="top"><b>개업 준비 ${pr.steps}/${PLANNER_STEPS.length}단계</b><span>${pr.done}/${pr.total}개 완료</span></div>
      <div class="pl-bar"><i id="plBar" style="width:${pct}%"></i></div>
      <p class="hint" style="margin-top:8px">무료로 하나씩 짚어 볼 수 있어요. 필요한 비품은 제휴 링크로 연결돼요.</p>
    </div>
    ${PLANNER_STEPS.map(st => {
      const v = plannerState(st.id);
      const stepDone = st.todos.every((_, i) => v[i]);
      const open = !!(state.data.plannerOpen && state.data.plannerOpen[st.id]);
      const affs = (st.affil || []).map(id => { const a = affilLink(id); return a ? { id, ...a } : null; }).filter(Boolean);
      return `<div class="pl-step${stepDone ? ' done' : ''}${open ? ' open' : ''}" data-step="${st.id}">
        <div class="pl-head">
          <button class="pl-toggle" type="button" data-pl-toggle="${st.id}" aria-expanded="${open ? 'true' : 'false'}" aria-controls="pl-${st.id}-detail">
            <span class="pl-num">${stepDone ? '✓' : st.n}</span>
            <span class="tx"><b>${esc(st.title)}</b></span>
            <span class="pl-more">${open ? '접기' : '설명·팁'}</span>
            <span class="pl-caret" aria-hidden="true"></span>
          </button>
        </div>
        <ul class="pl-todos">
          ${st.todos.map((td, i) => `<label class="pl-todo${v[i] ? ' on' : ''}"><input type="checkbox" data-step="${st.id}" data-i="${i}"${v[i] ? ' checked' : ''}><span>${esc(td)}</span></label>`).join('')}
        </ul>
        ${affs.length ? `<div class="pl-foot">
          <a class="pl-affil" href="${esc(affs[0].url)}" target="_blank" rel="sponsored noopener noreferrer" data-affil="${esc(affs[0].id)}">${esc(affs[0].title)}<em>제휴</em></a>
        </div>` : ''}
        <div class="pl-detail" id="pl-${st.id}-detail"${open ? '' : ' hidden'}>
          <p class="pl-desc">${esc(st.desc)}</p>
          <p class="pl-tip">${esc(st.tip)}</p>
          <div class="ad-slot"><b>광고</b>${esc(st.ad)}</div>
        </div>
      </div>`;
    }).join('')}
    <div class="card">
      <div class="card-title"><span class="nm">개업 날짜 정하기</span></div>
      <p>개업·오픈 날짜는 길일 달력에서 사장님 사주와 그날 일진으로 고르세요. 왜 그 날이 좋은지 근거까지 보여 드려요.</p>
      <button class="btn-ghost" data-go="calendar" style="margin-top:10px">길일 달력에서 날짜 고르기</button>
    </div>
    <p class="hint" style="text-align:center;margin-top:14px">제휴, 광고 표시가 붙은 항목은 해당 업체와의 제휴로 수익이 생길 수 있어요.</p>`;

  $$('#plannerBody [data-pl-toggle]').forEach(btn => btn.addEventListener('click', () => {
    const id = btn.dataset.plToggle;
    const body = $('#pl-' + id + '-detail');
    const open = !!(body && body.hasAttribute('hidden'));
    state.data.plannerOpen = state.data.plannerOpen || {};
    state.data.plannerOpen[id] = open;
    saveState();
    if (body) { if (open) body.removeAttribute('hidden'); else body.setAttribute('hidden', ''); }
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    const card = btn.closest('.pl-step');
    if (card) card.classList.toggle('open', open);
    const more = btn.querySelector('.pl-more');
    if (more) more.textContent = open ? '접기' : '설명·팁';
    track('planner_detail');
  }));

  $$('#plannerBody input[type=checkbox]').forEach(cb => cb.addEventListener('change', () => {
    const id = cb.dataset.step, i = Number(cb.dataset.i);
    state.data.planner = state.data.planner || {};
    const v = plannerState(id).slice();
    v[i] = cb.checked;
    state.data.planner[id] = v;
    saveState();
    const label = cb.closest('.pl-todo');
    if (label) label.classList.toggle('on', cb.checked);
    const st = PLANNER_STEPS.find(x => x.id === id);
    const stepDone = st.todos.every((_, k) => v[k]);
    const card = cb.closest('.pl-step');
    if (card) {
      card.classList.toggle('done', stepDone);
      const num = card.querySelector('.pl-num');
      if (num) num.textContent = stepDone ? '✓' : st.n;
    }
    const pr2 = plannerProgress();
    const bar = $('#plBar');
    if (bar) bar.style.width = (pr2.total ? Math.round(pr2.done / pr2.total * 100) : 0) + '%';
    const top = host.querySelector('.pl-progress .top');
    if (top) top.innerHTML = `<b>개업 준비 ${pr2.steps}/${PLANNER_STEPS.length}단계</b><span>${pr2.done}/${pr2.total}개 완료</span>`;
    track('planner_step');
    if (stepDone) toast(st.title + ' 단계를 마쳤어요');
  }));
  $$('#plannerBody [data-affil]').forEach(a => a.addEventListener('click', () => track('affiliate_click')));
  $$('#plannerBody [data-go]').forEach(el => el.addEventListener('click', () => showScreen(el.dataset.go)));
}

/* =========================================================
   8. 공유 · PNG
   ========================================================= */
function shareUrl(f) {
  const base = location.origin + location.pathname;
  const band = f.band || bandOf(f.total);
  const av = amuletFor({ date: f.date, bizKey: f.bizKey || null, band });
  const q = new URLSearchParams({
    d: ymd(f.date), b: f.bizKey || '',
    t: String(f.total), m: String(f.jae), c: String(f.son), g: String(f.seong),
    v: '1', a: av.id
  });
  const bi = BAND[band].lines.indexOf(f.headline);
  if (bi >= 0) q.set('h', String(bi));
  return base + '?' + q.toString();
}
function kakaoText(f) {
  return [
    `[부자되는 사장님 운세] ${dstr(f.date)} · ${f.biz.label}`,
    `오늘 ${f.total}점 · ${f.bandLabel}`,
    `"${f.headline}"`,
    `재물 ${f.jae} · 손님 ${f.son} · 성장 ${f.seong}`,
    '',
    `나도 오늘 부적 뽑기 → ${shareUrl(f)}`
  ].join('\n');
}
async function copyText(text, okMsg) {
  let ok = false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      ok = true;
    }
  } catch (e) { ok = false; }
  if (!ok) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.left = '-9999px'; ta.style.top = '0';
      document.body.appendChild(ta); ta.focus(); ta.select();
      ok = document.execCommand('copy'); ta.remove();
    } catch (e) { ok = false; }
  }
  if (ok) { toast(okMsg || '복사했어요'); return true; }
  toast('복사가 막혔어요. 카톡에 직접 붙여 넣어 주세요');
  return false;
}

const SERIF = '"Nanum Myeongjo","Noto Serif KR","Noto Serif CJK KR","AppleMyungjo","Batang",serif';
const SANS = '"Pretendard","Apple SD Gothic Neo","Noto Sans KR","Noto Sans CJK KR","Malgun Gothic",sans-serif';

function loadImage(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function wrapText(ctx, text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy); line = w; yy += lh;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}

async function buildPngCanvas() {
  const f = state.fortune;
  const svgEl = $('#amuletSvg').cloneNode(true);
  svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svgEl.setAttribute('width', '640');
  svgEl.setAttribute('height', '960');
  const svgStr = new XMLSerializer().serializeToString(svgEl);
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgStr);
  const img = await loadImage(url);

  const W = 900, H = 1600;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');

  const bg = ctx.createRadialGradient(W / 2, 300, 80, W / 2, 700, 980);
  bg.addColorStop(0, '#FFFFFF'); bg.addColorStop(.5, '#FDF9F1'); bg.addColorStop(1, '#F6F0E2');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = 'rgba(200,164,92,.55)'; ctx.lineWidth = 2;
  roundRect(ctx, 26, 26, W - 52, H - 52, 26); ctx.stroke();
  ctx.strokeStyle = 'rgba(200,164,92,.28)'; ctx.lineWidth = 1;
  roundRect(ctx, 36, 36, W - 72, H - 72, 20); ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#A87F2C'; ctx.font = `600 22px ${SANS}`;
  ctx.fillText('부 자 되 는   사 장 님   운 세', W / 2, 108);
  ctx.fillStyle = '#8C8578'; ctx.font = `18px ${SANS}`;
  ctx.fillText(`${f.date.getFullYear()}.${pad2(f.date.getMonth() + 1)}.${pad2(f.date.getDate())} (${DOW[f.date.getDay()]}) · ${f.biz.label}`, W / 2, 144);

  const aw = 430, ah = aw * 480 / 320, ay = 186;
  ctx.drawImage(img, (W - aw) / 2, ay, aw, ah);

  const y0 = ay + ah + 86;
  ctx.fillStyle = '#1C1917'; ctx.font = `500 34px ${SERIF}`;
  ctx.fillText('오늘의 운세', W / 2 - 96, y0);
  ctx.fillStyle = '#C22722'; ctx.font = `700 60px ${SERIF}`;
  ctx.fillText(String(f.total), W / 2 + 104, y0 + 2);
  ctx.fillStyle = '#8C8578'; ctx.font = `24px ${SANS}`;
  ctx.fillText('점', W / 2 + 160, y0);

  ctx.fillStyle = '#8C8578'; ctx.font = `20px ${SANS}`;
  ctx.fillText(`${f.gz}(${f.gzKr})日 · ${f.bandLabel}`, W / 2, y0 + 42);

  ctx.fillStyle = '#5D574D'; ctx.font = `24px ${SANS}`;
  const endY = wrapText(ctx, f.headline, W / 2, y0 + 92, W - 190, 36);

  const bars = [['재물운', f.jae], ['손님운', f.son], ['성장운', f.seong]];
  let by = Math.max(endY + 74, y0 + 200);
  bars.forEach(([nm, v]) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#221F1B'; ctx.font = `24px ${SANS}`;
    ctx.fillText(nm, 112, by + 6);
    const bx = 255, bw = 460;
    ctx.fillStyle = '#F3EEE3'; roundRect(ctx, bx, by - 8, bw, 13, 7); ctx.fill();
    const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    grad.addColorStop(0, '#D2AE6B'); grad.addColorStop(.5, '#E8CB94'); grad.addColorStop(1, '#F6E6C6');
    ctx.fillStyle = grad; roundRect(ctx, bx, by - 8, bw * v / 100, 13, 7); ctx.fill();
    ctx.textAlign = 'right';
    ctx.fillStyle = '#5D574D'; ctx.font = `24px ${SANS}`;
    ctx.fillText(v + '', 820, by + 6);
    by += 66;
  });

  ctx.strokeStyle = 'rgba(210,174,107,.5)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(150, 1400); ctx.lineTo(W - 150, 1400); ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#8C8578'; ctx.font = `19px ${SANS}`;
  ctx.fillText(`오늘의 가게 체크 · ${todayCheck(state.profile, f.date).text.slice(0, 34)}`, W / 2, 1444);
  ctx.fillStyle = '#9A9386'; ctx.font = `17px ${SANS}`;
  ctx.fillText('매일 아침, 부자되는 사장님 운세', W / 2, 1480);
  ctx.fillStyle = '#B5AC9C'; ctx.font = `15px ${SANS}`;
  ctx.fillText('chosangki21-svg.github.io/saju-biz-preview', W / 2, 1512);
  return c;
}

async function exportPng() {
  try {
    const c = await buildPngCanvas();
    const a = document.createElement('a');
    a.download = `사장님운세_${ymd(state.fortune.date)}.png`;
    a.href = c.toDataURL('image/png');
    document.body.appendChild(a); a.click(); a.remove();
    toast('부적 이미지를 저장했어요');
  } catch (err) {
    toast('이미지 저장이 막혔어요. 화면을 캡처해 주세요');
  }
}

async function shareCard() {
  const f = state.fortune;
  track('share_clicked');
  const url = shareUrl(f);
  const text = kakaoText(f);
  if (navigator.share) {
    try {
      /* 파일을 동봉하면 일부 브라우저가 링크를 빼고 보낸다. 링크가 반드시 가도록 글·링크만 보낸다. */
      await navigator.share({ title: '부자되는 사장님 운세 — 오늘의 부적', text, url });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;   /* 사용자가 공유를 취소함 */
    }
  }
  await copyText(text, '공유 문구와 링크를 복사했어요. 카톡에 붙여 넣으세요');
}

function openShareSheet() {
  const f = state.fortune;
  openSheet('오늘 부적 저장 · 공유', `
    <div class="share-wrap">
      <div class="share-card">
        <div class="sh-top">부 자 되 는  사 장 님  운 세</div>
        <div class="sh-date">${f.date.getFullYear()}.${pad2(f.date.getMonth() + 1)}.${pad2(f.date.getDate())} (${DOW[f.date.getDay()]})</div>
        <div class="sh-amu" id="shareAmuletHost"></div>
        <div class="sh-score">오늘의 총운 <b>${f.total}</b>점</div>
        <div class="sh-line">${esc(f.headline)}</div>
        <div class="sh-bars">
          <span>재물 <b>${f.jae}</b></span><span>손님 <b>${f.son}</b></span><span>성장 <b>${f.seong}</b></span>
        </div>
        <div class="sh-foot">${esc(f.biz.label)} · 매일 아침 한 장</div>
      </div>
    </div>
    <p class="hint" style="text-align:center">가게 카운터에 두거나 휴대폰 배경화면으로 쓰세요.</p>
    <button class="btn-kakao" id="sheetShare">
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3C6.8 3 2.6 6.4 2.6 10.6c0 2.7 1.8 5 4.4 6.4-.2.7-.7 2.5-.8 2.9 0 .4.3.5.6.3.3-.2 3-2 3.4-2.2.6.1 1.2.1 1.8.1 5.2 0 9.4-3.4 9.4-7.5S17.2 3 12 3z"/></svg>
      카톡으로 보내기
    </button>
    <div class="btn-row">
      <button class="btn-ghost" id="sheetPng">이미지 저장</button>
      <button class="btn-ghost" id="sheetCopy">문구 복사</button>
    </div>
    <p class="hint" style="text-align:center;margin-top:12px">보내는 링크에는 날짜·업종·점수만 담깁니다.<br>생년월일은 링크에 담기지 않습니다.</p>
  `);
  const host = $('#shareAmuletHost');
  /* 복제본은 지금 화면의 부적(그날의 큰 글씨·색)을 그대로 가져간다 */
  if (host) { host.innerHTML = ''; host.appendChild(buildAmuletClone('S')); }
  $('#sheetShare').addEventListener('click', shareCard);
  $('#sheetPng').addEventListener('click', exportPng);
  $('#sheetCopy').addEventListener('click', () => copyText(kakaoText(f), '카톡에 붙여 넣을 문구를 복사했어요'));
}

/* 부적 SVG 복제 — defs id 충돌을 피하려고 접미사를 붙인다 */
function buildAmuletClone(suffix, newId) {
  const src = $('#amuletSvg');
  if (!src) return document.createElement('span');
  const clone = src.cloneNode(true);
  clone.removeAttribute('aria-label');
  clone.setAttribute('aria-hidden', 'true');
  const defs = ['gRed', 'gRedGlow', 'gRedVig', 'pWave', 'cardClip'];
  const map = {};
  if (suffix) {
    defs.forEach(id => {
      const el = clone.querySelector('[id="' + id + '"]');
      if (el) { el.id = id + suffix; map[id] = id + suffix; }
    });
    ['amuletSealA', 'amuletSealB', 'amuletT1', 'amuletT2', 'amuletSubA', 'amuletSubB'].forEach(id => {
      const el = clone.querySelector('[id="' + id + '"]');
      if (el) el.id = id + suffix;
    });
    clone.querySelectorAll('*').forEach(el => {
      Array.from(el.attributes).forEach(a => {
        if (a.value.indexOf('url(#') < 0) return;
        let v = a.value;
        Object.keys(map).forEach(k => { v = v.split('url(#' + k + ')').join('url(#' + map[k] + ')'); });
        if (v !== a.value) el.setAttribute(a.name, v);
      });
    });
  }
  if (newId) clone.id = newId; else clone.removeAttribute('id');
  clone.classList.add('amulet-clone');
  return clone;
}

/* =========================================================
   9. 공유 링크로 들어온 사람
   ========================================================= */
function parseShare() {
  let p;
  try { p = new URLSearchParams(location.search); } catch (e) { return null; }
  const d = p.get('d'), b = p.get('b') || '';
  if (!d) return null;
  if (b && !BIZ[b]) return null;   /* 업종을 고르지 않은 공통 부적 링크는 b가 비어 있다 */
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const num = k => {
    const raw = p.get(k);
    if (raw == null || raw === '') return null;
    const n = Number(raw);
    return Number.isFinite(n) ? clamp(Math.round(n), 0, 100) : null;
  };
  const t = num('t');
  if (t == null) return null;
  const date = new Date(Number(d.slice(0, 4)), Number(d.slice(5, 7)) - 1, Number(d.slice(8, 10)));
  if (isNaN(date.getTime())) return null;
  const h = Number(p.get('h'));
  return {
    date, biz: b || 'common', total: t,
    jae: num('m') != null ? num('m') : t,
    son: num('c') != null ? num('c') : t,
    seong: num('g') != null ? num('g') : t,
    h: Number.isFinite(h) ? h : -1,
    variant: p.get('a') || ''
  };
}
function renderShared(s) {
  state.shared = s;
  const biz = bizOf(s.biz);
  const band = bandOf(s.total);
  const B = BAND[band];
  const today = kstToday();
  const isToday = ymd(today) === ymd(s.date);
  const rng = mulberry32(hash32('shared|' + s.biz + '|' + ymd(s.date) + '|' + s.total));

  $('#sharedFrom').textContent = (s.biz && BIZ[s.biz]) ? `${biz.label} 사장님이 보낸 부적` : '사장님이 보낸 부적';
  $('#sharedTitle').textContent = isToday
    ? '오늘의 사업운 부적이 도착했어요'
    : `${dstr(s.date)}에 뽑은 부적이 도착했어요`;
  $('#sharedDesc').textContent = isToday
    ? '보내 주신 오늘 부적이에요. 아래 버튼을 누르면 생일 없이 바로 내 오늘 부적이 열립니다.'
    : '그날 뽑은 부적이에요. 아래 버튼을 누르면 오늘 내 부적이 바로 열립니다.';
  $('#sharedAmuletSvg') && $('#sharedAmuletSvg').remove();
  const stage = $('#sharedAmuletStage');
  if (stage) { stage.innerHTML = ''; stage.appendChild(buildAmuletClone('X', 'sharedAmuletSvg')); }
  const sv = amuletById(s.variant) || amuletFor({ date: s.date, bizKey: s.biz, band });
  paintAmulet($('#sharedAmuletSvg'), sv, 'X');
  $('#sharedRibbon').innerHTML = `<span>${esc(biz.label)}</span><span>${dateLabel(s.date)}</span><span class="seal">${esc(B.label)}</span>`;
  $('#sharedScores').innerHTML = scoreCardsHTML({ total: s.total, jae: s.jae, son: s.son });
  $('#sharedLine').textContent = (s.h >= 0 && B.lines[s.h]) ? B.lines[s.h] : pick(rng, B.lines);
  const seal = $('#sharedSeal'); if (seal) seal.textContent = B.label === '휴식' ? '休' : B.label === '평' ? '平' : '吉';
  $('#btnSharedStart').textContent = '내 오늘 부적 보러 가기';
  $('#btnSharedCopy').onclick = () => copyText(shareUrl({
    date: s.date, bizKey: s.biz, total: s.total, jae: s.jae, son: s.son, seong: s.seong, biz
  }), '부적 링크를 복사했어요');
  $('#btnSharedStart').onclick = () => {
    /* B5: 받은 부적에서도 입력 폼이 아니라 바로 내 오늘 부적을 연다 */
    if (!state.profile.biz && BIZ[s.biz]) state.profile.biz = s.biz;
    state.entered = true;
    saveState();
    refreshAll();
    showScreen('home');
  };
  track('share_landing');
  showScreen('shared');
}

/* =========================================================
   10. 이벤트 연결
   ========================================================= */
function bindEvents() {
  /* 첫 화면 — 입력 폼 없이 바로 오늘 부적을 연다 */
  const btnIntro = $('#btnIntroStart');
  if (btnIntro) btnIntro.addEventListener('click', () => {
    state.entered = true;
    state.fortune = computeFortune(state.profile, kstToday());
    refreshAll();
    showScreen('home');
    track('guest_home_open');
  });
  const btnIntroBirth = $('#btnIntroBirth');
  if (btnIntroBirth) btnIntroBirth.addEventListener('click', openBirthSheet);

  /* 업종 한 번 · 생일 넣기 · 받은 부적 — 화면을 다시 그려도 살아 있게 문서 위임 */
  document.addEventListener('click', e => {
    const bizBtn = e.target.closest('.biz-quick [data-biz]');
    if (bizBtn) { selectBiz(bizBtn.dataset.biz); return; }
    const birthBtn = e.target.closest('[data-birth-open]');
    if (birthBtn) { openBirthSheet(); return; }
    const openShared = e.target.closest('#btnOpenShared');
    if (openShared && state.shared) { renderShared(state.shared); return; }
    const dismiss = e.target.closest('#sbDismiss');
    if (dismiss) { state.sharedDismissed = true; renderShareBanner(); return; }
  });

  /* 정보 입력 */
  const obBiz = $('#ob-biz');
  if (obBiz) obBiz.addEventListener('click', e => {
    const b = e.target.closest('.biz-btn'); if (!b) return;
    $$('#ob-biz .biz-btn').forEach(c => c.classList.remove('on'));
    b.classList.add('on');
  });
  $$('#st-cal .seg-btn').forEach(b => b.addEventListener('click', () => { setSeg('#st-cal', 'cal', b.dataset.cal); syncLunarUI(); }));
  $$('#st-gender .seg-btn').forEach(b => b.addEventListener('click', () => setSeg('#st-gender', 'gender', b.dataset.gender)));
  const bd = $('#st-birth');
  if (bd) bd.addEventListener('change', syncLunarUI);
  const leap = $('#st-leap');
  if (leap) leap.addEventListener('change', syncLunarUI);
  const btnRegion = $('#btnRegionCheck');
  if (btnRegion) btnRegion.addEventListener('click', () => checkRegion(true));
  const btnSave = $('#btnSetupSave');
  if (btnSave) btnSave.addEventListener('click', saveProfile);
  ['st-sigungu', 'st-dong'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); checkRegion(true); } });
  });

  /* 시트 */
  $('#overlay').addEventListener('click', closeSheet);
  $('#sheetClose').addEventListener('click', closeSheet);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSheet(); });

  /* 탭 */
  $$('.tab').forEach(t => t.addEventListener('click', () => showScreen(t.dataset.screen)));

  /* 홈 버튼 */
  $('#btnShareMain').addEventListener('click', shareCard);
  $('#btnPngMain').addEventListener('click', exportPng);
  $('#btnCopyMain').addEventListener('click', () => copyText(kakaoText(state.fortune), '카톡에 붙여 넣을 문구를 복사했어요'));
  $('#btnMore').addEventListener('click', () => showScreen('analysis'));
  $('#btnAnBack').addEventListener('click', () => showScreen('home'));
  const setupBack = $('#btnSetupBack');
  if (setupBack) setupBack.addEventListener('click', () => {
    const back = state.setup.returnTo;
    state.setup.returnTo = null;
    showScreen(back === 'my' ? 'my' : (state.entered ? 'home' : 'intro'));
  });
  $('#btnSaveAmuletTop').addEventListener('click', openShareSheet);
  $('#btnAnSave').addEventListener('click', openShareSheet);
  $('#btnMenu').addEventListener('click', openMenu);
  $('#btnBell').addEventListener('click', openBell);

  /* 달력 */
  $('#calPrev').addEventListener('click', () => {
    state.calM--; if (state.calM < 1) { state.calM = 12; state.calY--; }
    state.selDay = null; renderCalendar();
  });
  $('#calNext').addEventListener('click', () => {
    state.calM++; if (state.calM > 12) { state.calM = 1; state.calY++; }
    state.selDay = null; renderCalendar();
  });

  /* 플래너 — 카드별로 직접 바인딩한다 */
  $$('[data-go]').forEach(el => {
    if (el.closest('#anBody')) return;
    el.addEventListener('click', () => showScreen(el.dataset.go));
  });
}

function openMenu() {
  const f = state.fortune || computeFortune(state.profile, kstToday());
  openSheet('부자되는 사장님 운세', `
    <div class="card" style="margin-top:2px">
      <p class="gold">${dateLabel(kstToday())} · ${esc(regionLabel())}</p>
      <p style="margin-top:6px">${f.total}점 · ${f.bandLabel} — ${esc(f.headline)}</p>
    </div>
    <div class="card">
      <button class="btn-ghost" data-sheet-go="analysis" style="margin-top:0">오늘 자세히 (사주·일진)</button>
      <button class="btn-ghost" data-sheet-go="calendar" style="margin-top:8px">길일 달력</button>
      <button class="btn-ghost" data-sheet-go="radar" style="margin-top:8px">동네 레이더</button>
      <button class="btn-ghost" data-sheet-go="planner" style="margin-top:8px">개업 체크리스트</button>
      <button class="btn-ghost" data-sheet-go="my" style="margin-top:8px">내 정보, 내 사주</button>
      <button class="btn-ghost" id="mSave" style="margin-top:8px">오늘 부적 저장 · 공유</button>
    </div>
    <p class="hint" style="text-align:center">오늘 운은 오늘 일진과 사장님 사주로 봐요.<br>날이 바뀌면 새로 뽑힙니다.</p>
  `);
  $$('#sheetBody [data-sheet-go]').forEach(el => el.addEventListener('click', () => {
    const go = el.dataset.sheetGo;
    closeSheet();
    setTimeout(() => showScreen(go), 180);
  }));
  const s = $('#mSave'); if (s) s.addEventListener('click', openShareSheet);
}
function openBell() {
  const f = state.fortune;
  openSheet('오늘의 알림', `
    <div class="card" style="margin-top:2px">
      <div class="card-title"><span class="nm">대박 시간</span><span class="pct">${f.best.label}</span></div>
      <p>${f.best.time} — ${esc(f.hourNote)}</p>
    </div>
    <div class="card">
      <div class="card-title"><span class="nm">${f.goodShin ? '계약해도 좋은 날' : '계약은 미루세요'}</span></div>
      <p>${f.goodShin ? `오늘은 ${f.shinKr}일이에요. 서명하고 마무리하기 좋아요.` : `오늘은 ${f.shinKr}일이에요. 계약서는 하루 더 두고 보세요.`}</p>
    </div>
    <div class="card" style="border-color:#F3D6D0">
      <div class="card-title"><span class="nm">오늘 조심할 것</span></div>
      <ul style="margin:0;padding:0;list-style:none">
        ${f.cautions.slice(0, 2).map(t => `<li class="li bad"><span class="n">!</span><span>${esc(t)}</span></li>`).join('')}
      </ul>
    </div>
  `);
}

/* =========================================================
   11. 토스트 · 날짜 변경 감지 · 시작
   ========================================================= */
let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

function checkDateRollover() {
  const now = kstYmd();
  if (state.dateKey && now !== state.dateKey) {
    state.dateKey = now;
    state.fortune = computeFortune(state.profile, kstToday());
    state.calY = kstToday().getFullYear();
    state.calM = kstToday().getMonth() + 1;
    state.selDay = now;
    if (state.entered) {
      renderHome(); renderAnalysis(); renderMy(); renderCalendar();
      toast('날짜가 바뀌어 오늘 부적을 새로 뽑았어요');
    }
  }
}

function init() {
  loadState();
  state.dateKey = kstYmd();
  const t = kstToday();
  state.calY = t.getFullYear(); state.calM = t.getMonth() + 1; state.selDay = kstYmd();

  state.data.visits = (state.data.visits || 0) + 1;
  if (!state.data.firstSeen) state.data.firstSeen = kstYmd();
  saveState();
  track('landing_view');

  bindEvents();
  fillSetup();
  /* 화면을 열기 전에 오늘 부적을 미리 칠해 둔다 (첫 화면 미리보기·홈 모두 같은 날 카드) */
  state.fortune = computeFortune(state.profile, t);
  applyAmuletLook(state.fortune);
  paintIntroAmulet();

  /* B5: 카톡 공유 링크·?share=1·?ref= 로 와도 폼이 아니라 오늘 부적을 바로 연다 */
  const shared = parseShare();
  let shareMark = false, ref = null;
  try {
    const p = new URLSearchParams(location.search);
    shareMark = p.has('share') || p.has('ref') || p.has('d');
    ref = p.get('ref');
  } catch (e) { /* 무시 */ }
  if (shared) {
    state.shared = shared;
    if (!state.profile.biz && BIZ[shared.biz]) { state.profile.biz = shared.biz; saveState(); }
  } else if (ref && BIZ[ref] && !state.profile.biz) {
    state.profile.biz = ref;
    saveState();
  }

  const hasAny = profileComplete() || !!state.profile.biz || !!state.profile.birth || !!shared || shareMark;
  if (hasAny) {
    state.entered = true;
    state.fortune = computeFortune(state.profile, t);
    refreshAll();
    showScreen('home');
    track(shared ? 'share_home_open' : (state.profile.birth ? 'fortune_open' : 'guest_home_open'));
  } else {
    showScreen('intro');
    track('intro_view');
  }

  setInterval(checkDateRollover, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDateRollover(); });
  /* 안드로이드 WebView 뒤로가기 — 앱이 window.JangsaBack() 을 부르면 화면부터 닫는다 */
  window.JangsaBack = function () {
    if (document.querySelector('#sheet.open')) { closeSheet(); return true; }
    const ad = document.querySelector('#adModal.open');
    if (ad) { const c = $('#adClose'); if (c) c.click(); return true; }
    const cur = state.screen;
    if (cur && ['home', 'calendar', 'radar', 'planner', 'my'].indexOf(cur) < 0) {
      showScreen(state.entered ? 'home' : 'intro');
      return true;
    }
    return false;
  };
  window.addEventListener('popstate', () => { /* 링크로 들어온 뒤 뒤로가기는 화면 상태를 유지 */ });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

})();
