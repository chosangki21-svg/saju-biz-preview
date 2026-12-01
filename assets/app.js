/* =========================================================================
   사장님 장사운 — B1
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
    label: '음식점', el: '화', ch: '火', sub: '주방 화력·회전',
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
    label: '카페', el: '수', ch: '水', sub: '테이크아웃·시즌 음료',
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
    label: '소매/매장', el: '금', ch: '金', sub: '진열·재고 회전',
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
    label: '제조/공장', el: '토', ch: '土', sub: '설비·공정·납기',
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
    label: '온라인/기타', el: '금', ch: '金', sub: '상세·광고·재구매',
    metrics: ['상품 상세', '광고 효율', '객단가', '재구매'],
    advice: [
      '상품 상세 첫 문장만 고쳐도 전환이 달라지는 날입니다.',
      '오늘 올린 콘텐츠는 사흘 뒤 주문으로 돌아옵니다. 하나만 끝내세요.',
      '광고 예산은 넓히기보다 잘 되는 소재에 몰아 주세요.',
      '장바구니 이탈 고객에게 알림 한 번, 오늘은 효과가 있습니다.',
      '배송 안내 문구를 손보면 문의가 줄어듭니다.'
    ],
    caution: [
      '새 채널을 동시에 벌이면 어느 것도 안 됩니다.',
      '무계획 광고 예산 증액은 돈만 태웁니다.',
      '재고 없는 상품을 노출하면 취소·클레임이 붙습니다.',
      '하루에 여러 번 가격을 바꾸면 신뢰가 깎입니다.',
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

const GROWTH = [
  '이번 주 안에 단골 20명에게 안부를 돌려 보세요. 재방문이 가장 싼 매출입니다.',
  '가장 잘 팔리는 상품 하나를 골라 이야기를 붙여 보세요. 값이 아니라 이유가 팔립니다.',
  '가격표를 다시 쓰면 마진이 보입니다. 원가 3개만 다시 계산해 보세요.',
  '재고 목록을 한 장으로 정리해 두면 다음 발주가 가벼워집니다.',
  '리뷰에 답글을 다는 것만으로도 다음 손님이 결정을 빨리 합니다.',
  '직원 한 명에게 오늘의 목표를 하나만 정해 주세요. 그게 교육입니다.'
];

/* 사업 기운과 오늘 기운의 이야기 */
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

function computeFortune(profile, d) {
  const P = pillars(d);
  const bizKey = profile.biz && BIZ[profile.biz] ? profile.biz : 'food';
  const biz = BIZ[bizKey];
  const chart = myChart(profile);
  const key = `${profile.birth || 'none'}|${profile.time || 'unknown'}|${bizKey}|${ymd(d)}`;
  const rng = mulberry32(hash32(key));

  const todayEl = STEMS[P.day.s].el;
  const bizRel = relBonus(biz.el, todayEl);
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
    let sc = relBonus(biz.el, he) * 1.4 + (s.b === 6 || s.b === 9 ? 1.5 : 0) + (rng() * 3);
    if (chart) sc += relBonus(STEMS[chart.day.s].el, he) * 0.6;
    return {
      ...s, hp, he, sc,
      label: `${BRANCHES[s.b].ch}時`, kr: BRANCHES[s.b].kr,
      time: `${fmtHour(s.from)} ~ ${fmtHour(s.to)}`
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
    todayEl, bizEl: biz.el, bizRel, myRel,
    ten, tenBranch, tenKr: ten ? TEN_KR[ten] : null,
    stem, branch, shin: P.shin, shinKr: SHIN_KR[P.shin], shinIndex: P.shinIndex,
    total, jae, son, seong, band, bandLabel: B.label, seal: B.seal,
    headline: pick(rng, B.lines),
    reading: elStory(biz, todayEl) + ' ' + pick(rng, biz.advice),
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
  const bizKey = profile.biz && BIZ[profile.biz] ? profile.biz : 'food';
  const biz = BIZ[bizKey];
  const key = ymd(d);
  const saved = state.data.checks[key];
  if (saved && saved.text) return { id: saved.id, text: saved.text, done: !!saved.done, key };
  const rng = mulberry32(hash32('check|' + bizKey + '|' + key));
  const pool = biz.checks.filter(c => c.id !== state.data.lastCheckId);
  const c = pool.length ? pool[Math.floor(rng() * pool.length) % pool.length] : biz.checks[0];
  return { id: c.id, text: c.text, done: false, key };
}

/* =========================================================
   6. 상태 · 저장
   ========================================================= */
const STORE_KEY = 'sajangnim-jangsawun-b1';
const DEFAULT_PROFILE = { birth: '', time: 'unknown', biz: null };

const state = {
  profile: { ...DEFAULT_PROFILE },
  data: { v: 1, checks: {}, lastCheckId: null, visits: 0, firstSeen: null, events: {}, plannerAsk: false },
  fortune: null,
  screen: 'onboarding',
  entered: false,
  calY: 0, calM: 0, selDay: null,
  dateKey: null,
  shared: null
};

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    if (!d || typeof d !== 'object') return;
    if (d.profile && typeof d.profile === 'object') {
      state.profile = {
        birth: typeof d.profile.birth === 'string' ? d.profile.birth : '',
        time: d.profile.time != null ? String(d.profile.time) : 'unknown',
        biz: d.profile.biz && BIZ[d.profile.biz] ? d.profile.biz : null
      };
    }
    if (d.data && typeof d.data === 'object') {
      state.data = {
        v: 1,
        checks: d.data.checks && typeof d.data.checks === 'object' ? d.data.checks : {},
        lastCheckId: d.data.lastCheckId || null,
        visits: Number(d.data.visits) || 0,
        firstSeen: d.data.firstSeen || null,
        events: d.data.events && typeof d.data.events === 'object' ? d.data.events : {},
        plannerAsk: !!d.data.plannerAsk
      };
    }
  } catch (e) { /* 저장이 막혀도 이번 방문은 그대로 동작 */ }
}
function saveState() {
  try {
    /* 체크 기록은 최근 60일만 남긴다 */
    const keys = Object.keys(state.data.checks).sort();
    if (keys.length > 60) keys.slice(0, keys.length - 60).forEach(k => delete state.data.checks[k]);
    localStorage.setItem(STORE_KEY, JSON.stringify({ v: 1, profile: state.profile, data: state.data }));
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
  if (v >= 92) return ['아주 좋음', 'hot'];
  if (v >= 85) return ['좋음', 'good'];
  if (v >= 76) return ['보통', 'mid'];
  if (v >= 68) return ['무난', 'mid'];
  return ['쉬어가기', 'low'];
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
      <span class="s-ico" aria-hidden="true">${S_ICONS[c.k]}</span>
      <span class="s-name">${c.nm}</span>
      <span class="s-num ${c.tone}"><b>${c.v}</b><i>점</i></span>
      <span class="s-grade ${cls}"><i></i>${label}</span>
    </div>`;
  }).join('');
}

/* ---------- 홈 ---------- */
function renderHome() {
  const f = state.fortune;
  const profile = state.profile;
  const biz = BIZ[f.bizKey];

  $('#homeDate').textContent = dateLabel(kstToday());
  $('#homeSubline').textContent = f.headline;
  const sealEl = $('#homeSeal'); if (sealEl) sealEl.textContent = f.bandLabel === '휴식' ? '休' : f.bandLabel === '평' ? '平' : '吉';
  setAmuletSeal(f.seal);

  $('#homeRibbon').innerHTML =
    `<span>${esc(biz.label)}</span><span>${f.gz}(${f.gzKr})일 · ${f.shin}(${f.shinKr})</span><span class="seal">${esc(f.bandLabel)}</span>`;

  $('#homeScores').innerHTML = scoreCardsHTML(f);

  /* 오늘의 가게 체크 */
  const ck = todayCheck(profile, kstToday());
  $('#checkCard').innerHTML = `
    <div class="check-top">
      <span class="nm">오늘의 가게 체크</span>
      <span class="cnt">${biz.label} · 1가지</span>
    </div>
    <button class="check-row${ck.done ? ' done' : ''}" id="checkRow" role="checkbox" aria-checked="${ck.done}">
      <span class="check-box" aria-hidden="true">
        <svg viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.7 9.4 17l9-10"/></svg>
      </span>
      <span class="check-txt">${esc(ck.text)}</span>
    </button>
    <div class="check-meta">
      <span>이번 주 <b>${weekDoneCount()}번</b> 완료</span><i class="dot"></i>
      <span>연속 <b>${streakDays()}일</b></span><i class="dot"></i>
      <span>누적 <b>${totalDoneCount()}일</b></span>
    </div>`;
  const row = $('#checkRow');
  if (row) row.addEventListener('click', () => toggleCheck(ck));

  /* 업종 맞춤 해석 · 주의 · 추천 행동 */
  $('#trio').innerHTML = `
    <div class="card">
      <h4><span class="k">해석</span>오늘 ${esc(biz.label)}에는</h4>
      <p>${esc(f.reading)}</p>
    </div>
    <div class="card">
      <h4><span class="k warn">주의</span>오늘 조심할 것</h4>
      <ul style="margin:0;padding:0;list-style:none">
        ${f.cautions.map(t => `<li class="li bad"><span class="n">✕</span><span>${esc(t)}</span></li>`).join('')}
      </ul>
    </div>
    <div class="card">
      <h4><span class="k action">행동</span>오늘 할 일 3가지</h4>
      <ul style="margin:0;padding:0;list-style:none">
        ${f.actions.map((t, i) => `<li class="li"><span class="n">${i + 1}</span><span>${esc(t)}</span></li>`).join('')}
      </ul>
    </div>`;

  /* 시간대 */
  $('#hourCard').innerHTML = `
    <div class="card-title"><span class="nm">오늘의 시간대</span><span class="badge">${f.gz}일 기준</span></div>
    <div class="slot"><span class="tag hot">대박</span><span class="t">${f.best.time}</span><span class="b">${f.best.label} · 가장 강한 흐름</span></div>
    <div class="slot"><span class="tag">좋음</span><span class="t">${f.second.time}</span><span class="b">${f.second.label} · 보조 흐름</span></div>
    <div class="slot"><span class="tag warn">피할 시간</span><span class="t">${f.worst.time}</span><span class="b">${f.worst.label} · 큰 결정은 피하세요</span></div>
    <p style="margin-top:10px">${esc(f.hourNote)}</p>`;

  track('fortune_view');
}

function toggleCheck(ck) {
  const key = ck.key;
  const cur = state.data.checks[key];
  const next = !(cur && cur.done);
  state.data.checks[key] = { id: ck.id, text: ck.text, done: next, at: new Date().toISOString() };
  state.data.lastCheckId = ck.id;
  saveState();
  if (next) track('task_completed');
  renderHome();
  toast(next ? '오늘의 가게 체크를 마쳤습니다' : '체크를 취소했습니다');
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
    <p class="hint" style="margin-top:10px">일간 <b style="color:#A87F2C">${STEMS[chart.day.s].ch}(${STEMS[chart.day.s].kr}·${STEMS[chart.day.s].el})</b>이 사장님의 중심 기운입니다. 아래 작은 글씨는 그 기운에서 본 십성입니다.</p>`
    : `<div class="card" style="border-color:#EFDFC0;background:#FFFDF7;margin-top:0">
        <p>생년월일을 넣으면 사장님 사주(사주팔자)와 십성까지 함께 봅니다. 지금은 오늘 일진과 업종 기운만 반영했습니다.</p>
        <button class="btn-ghost" data-go="my" style="margin-top:10px">생년월일 넣기</button>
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
    rows.push(['오늘 천간 ' + STEMS[f.P.day.s].ch, tenGod(chart.day.s, f.P.day.s)]);
    const hid = HIDDEN[BRANCHES[f.P.day.b].ch][0];
    rows.push(['오늘 지지 ' + BRANCHES[f.P.day.b].ch + '의 정기', tenGod(chart.day.s, STEMS.findIndex(s => s.ch === hid))]);
    rows.push(['올해 천간 ' + STEMS[f.P.year.s].ch, tenGod(chart.day.s, f.P.year.s)]);
    rows.push(['이번 달 천간 ' + STEMS[f.P.month.s].ch, tenGod(chart.day.s, f.P.month.s)]);
    return `<div class="ten-list">${rows.map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>`;
  })();

  $('#anBody').innerHTML = `
    <div class="hero">
      <div class="big">${f.total}<small>점</small></div>
      <div class="cap">오늘의 장사운 · ${f.gz}(${f.gzKr})日 ${f.shin}(${f.shinKr})일</div>
      <div class="badge">${f.bandLabel} · ${f.seal}</div>
      <div class="sub-scores">
        <div><div class="k">재물운</div><div class="v">${f.jae}</div></div>
        <div><div class="k">손님운</div><div class="v">${f.son}</div></div>
        <div><div class="k">성장운</div><div class="v">${f.seong}</div></div>
      </div>
    </div>

    <div class="card">
      <div class="card-title"><span class="nm">사장님 사주</span><span class="badge">${chart ? '만세력 계산' : '생년월일 미입력'}</span></div>
      ${saju}
      ${chart ? `<div class="el-bar" style="margin-top:14px">${elBar}</div><p class="hint" style="text-align:center">사주 글자의 오행 분포입니다.</p>` : ''}
    </div>

    <div class="card">
      <div class="card-title"><span class="nm">오늘 일진과 사장님</span></div>
      <div class="kv"><span>오늘 일진</span><b>${f.gz}(${f.gzKr})日 · ${f.shin}(${f.shinKr})일</b></div>
      <div class="kv"><span>연주 · 월주</span><b>${STEMS[f.P.year.s].ch}${BRANCHES[f.P.year.b].ch}년 · ${STEMS[f.P.month.s].ch}${BRANCHES[f.P.month.b].ch}월</b></div>
      ${chart ? `<div class="kv"><span>일진이 내게</span><b>${f.ten} · ${TEN_GROUP[f.ten]}</b></div>` : ''}
      ${chart ? `<div class="kv"><span>천간 · 지지</span><b>${[f.stem.type ? '천간 ' + f.stem.type : '천간 무난', f.branch.type === 'same' ? '지지 같음' : f.branch.type ? '지지 ' + f.branch.type : '지지 무난'].join(' · ')}</b></div>` : ''}
      <div class="kv"><span>업종 기운</span><b>${f.biz.label} · ${EL_KR[f.bizEl]}</b></div>
      <p style="margin-top:10px">${esc(f.reading)}</p>
    </div>

    ${tenRows ? `<div class="card">
      <div class="card-title"><span class="nm">십성으로 본 오늘</span><span class="badge">일간 기준</span></div>
      ${tenRows}
      <p class="hint">${f.tenKr ? esc(f.tenKr) : ''} — 오늘은 이 기운이 사장님 사업에 먼저 닿습니다.</p>
    </div>` : ''}

    <div class="card">
      <div class="card-title"><span class="nm">대박 시간대</span></div>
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
        ${f.cautions.map(t => `<li class="li bad"><span class="n">✕</span><span>${esc(t)}</span></li>`).join('')}
      </ul>
    </div>

    <div class="card">
      <div class="card-title"><span class="nm">이번 주에 남길 것</span></div>
      <ul style="margin:0;padding:0;list-style:none">
        ${f.growth.map((t, i) => `<li class="li"><span class="n">${i + 1}</span><span>${esc(t)}</span></li>`).join('')}
      </ul>
    </div>

    <button class="btn-ghost" id="anSaveBtn">오늘 부적 저장 · 공유하기</button>
    <p class="hint" style="text-align:center;margin-top:12px">일진·사주는 만세력 계산(60갑자·십성)으로 봅니다. 월주는 절기 근사일 기준이라 절기 하루 전후는 하루 차이가 날 수 있습니다.</p>
  `;
  const b = $('#anSaveBtn');
  if (b) b.addEventListener('click', openShareSheet);
  $$('#anBody [data-go]').forEach(el => el.addEventListener('click', () => showScreen(el.dataset.go)));
}

/* ---------- 달력 ---------- */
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
  $('#calSummary').innerHTML = `
    <span><i class="dotm g"></i>대박일 ${nDae}일</span>
    <span><i class="dotm c"></i>계약길일 ${nCon}일</span>
    <span><i class="dotm r"></i>휴식일 ${nRest}일</span>`;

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
    rest: '무리한 확장보다 정비·휴무에 두는 날',
    normal: '루틴을 지키면 무리 없는 날'
  }[k];
  const dayRecord = state.data.checks[state.selDay];

  $('#calDetail').innerHTML = `
    <div class="card day-detail">
      <div class="dd-top">
        <span class="dd-date">${sm}월 ${sd}일 (${DOW[new Date(sy, sm - 1, sd).getDay()]})</span>
        <span class="dd-gz">${sf.gz}日 · ${sf.shin}(${sf.shinKr})일</span>
      </div>
      <div style="display:flex;align-items:baseline;gap:8px;margin-top:10px">
        <span style="font-family:var(--serif);font-size:30px;color:#C22722;font-weight:700">${sf.total}</span>
        <span style="font-size:11px;color:#8C8578">점 · ${sf.bandLabel}</span>
      </div>
      <p style="margin-top:8px">${kt}</p>
      <p style="margin-top:6px;color:#A87F2C">${esc(sf.headline)}</p>
      <div class="slot" style="margin-top:10px;border-top:1px dashed #F1EADD;padding-top:10px;border-bottom:0">
        <span class="tag">대박 시간</span><span class="t">${sf.best.time}</span><span class="b">${sf.best.label}</span>
      </div>
      ${dayRecord ? `<p class="hint" style="margin-top:8px">이날의 가게 체크: ${dayRecord.done ? '✔ 완료' : '미완료'} — ${esc(dayRecord.text || '')}</p>` : ''}
    </div>`;

  const daeList = data.filter(x => x.kind === 'daebak').slice(0, 4);
  const conList = data.filter(x => x.kind === 'contract').slice(0, 5);
  $('#calList').innerHTML = `
    <div class="card">
      <div class="card-title"><span class="nm">${m}월 추천</span></div>
      <p><span style="color:#A87F2C;font-weight:600">대박일</span> ${daeList.length ? daeList.map(x => `${x.d}일(${DOW[new Date(y, m - 1, x.d).getDay()]})`).join(' · ') : '이번 달은 없습니다'}</p>
      <p><span style="color:#A87F2C;font-weight:600">계약길일</span> ${conList.length ? conList.map(x => `${x.d}일`).join(', ') : '이번 달은 없습니다'}</p>
      <p style="color:#9A9386;font-size:11px">사장님 사주와 그날의 일진(간지)을 함께 본 결과입니다. 계약처럼 되돌리기 어려운 일은 하루 더 두고 결정하세요.</p>
    </div>`;
}

/* ---------- MY ---------- */
function renderMy() {
  const p = state.profile, f = state.fortune;
  const chart = f ? f.chart : myChart(p);
  const bizLabel = p.biz ? BIZ[p.biz].label : '미선택';
  $('#mySub').textContent = `${bizLabel}${p.birth ? ' · ' + p.birth + '생' : ''}`;

  const saju = chart ? `<div class="saju">
      ${pillarBoxHTML('時', chart.hour, '', chart)}
      ${pillarBoxHTML('日', chart.day, 'me', chart)}
      ${pillarBoxHTML('月', chart.month, '', chart)}
      ${pillarBoxHTML('年', chart.year, '', chart)}
    </div>` : '<p class="hint" style="margin-top:0">생년월일을 넣으면 사주 네 기둥을 보여 드립니다.</p>';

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
      <div class="card-title"><span class="nm">사주 팔자</span>${chart ? `<span class="pct" style="font-size:11px;color:#9A9386;font-weight:400">일간 ${STEMS[chart.day.s].ch}(${STEMS[chart.day.s].el})</span>` : ''}</div>
      ${saju}
    </div>

    <div class="card">
      <div class="card-title"><span class="nm">오늘의 일진</span></div>
      <div class="kv"><span>날짜</span><b>${dateLabel(kstToday())}</b></div>
      <div class="kv"><span>일진</span><b>${f ? `${f.gz}日 · ${f.shin}(${f.shinKr})일` : '-'}</b></div>
      ${chart && f ? `<div class="kv"><span>일진이 내게</span><b>${f.ten}</b></div>` : ''}
      <div class="kv"><span>오늘의 총운</span><b>${f ? `${f.total}점 · ${f.bandLabel}` : '-'}</b></div>
    </div>

    <div class="card">
      <div class="card-title"><span class="nm">내 정보</span></div>
      <div class="field">
        <label>생년월일 <span class="opt">(선택)</span></label>
        <input class="input" type="date" id="my-birth" value="${esc(p.birth || '')}" max="${kstYmd()}">
      </div>
      <div class="field">
        <label>태어난 시간 <span class="opt">(모르면 '모름')</span></label>
        <select class="input" id="my-time">${timeOptionsHTML(p.time)}</select>
      </div>
      <div class="field">
        <label>업종</label>
        <div class="chips" id="my-biz">${bizChipsHTML(p.biz)}</div>
      </div>
      <button class="btn-primary" id="mySave" style="margin-top:14px">저장하고 다시 뽑기</button>
      <p class="hint">입력한 정보는 이 기기 안에만 저장되고 서버로 보내지 않습니다.</p>
    </div>

    <div class="card">
      <div class="card-title"><span class="nm">오늘의 가게 체크 기록</span><span class="badge">최근 7일</span></div>
      ${last7}
      <p class="hint" style="margin-top:8px">이번 주 ${weekDoneCount()}번 · 연속 ${streakDays()}일 · 누적 ${totalDoneCount()}일 완료</p>
    </div>

    <button class="btn-ghost" id="mySaveAmulet">오늘 부적 저장 · 공유하기</button>
    <button class="btn-ghost" id="myReset" style="border-color:#F0CFC9;color:#C22722">저장한 정보 지우고 처음부터</button>
    <p class="hint" style="text-align:center;margin-top:16px">장사운은 재미로 보는 오늘의 참고입니다.<br>계약·투자 같은 큰 결정은 사장님 판단으로.</p>
  `;

  $('#my-biz').addEventListener('click', e => {
    const b = e.target.closest('.chip'); if (!b) return;
    $$('#my-biz .chip').forEach(c => c.classList.remove('on'));
    b.classList.add('on');
  });
  $('#mySave').addEventListener('click', () => {
    const birth = $('#my-birth').value || '';
    const time = $('#my-time').value;
    const chip = $('#my-biz .chip.on');
    applyProfile({ birth, time, biz: chip ? chip.dataset.biz : p.biz }, '저장했습니다. 오늘 부적을 새로 뽑았습니다');
  });
  $('#mySaveAmulet').addEventListener('click', openShareSheet);
  $('#myReset').addEventListener('click', () => {
    if (!window.confirm('이 기기에 저장한 정보를 모두 지우고 처음 화면으로 돌아갑니다. 계속할까요?')) return;
    state.profile = { ...DEFAULT_PROFILE };
    state.data = { v: 1, checks: {}, lastCheckId: null, visits: 0, firstSeen: null, events: {}, plannerAsk: false };
    saveState();
    fillOnboarding();
    showScreen('onboarding');
    toast('저장한 정보를 지웠습니다');
  });
}

/* ---------- 온보딩 ---------- */
function fillOnboarding() {
  const b = $('#ob-birth');
  if (b) { b.value = state.profile.birth || ''; b.max = kstYmd(); }
  const t = $('#ob-time');
  if (t) t.innerHTML = timeOptionsHTML(state.profile.time || 'unknown');
  const g = $('#ob-biz');
  if (g) g.innerHTML = bizGridHTML(state.profile.biz);
}
function applyProfile(p, msg) {
  const birth = (p.birth && /^\d{4}-\d{2}-\d{2}$/.test(p.birth)) ? p.birth : '';
  state.profile = { birth, time: p.time || 'unknown', biz: (p.biz && BIZ[p.biz]) ? p.biz : 'food' };
  state.entered = true;
  saveState();
  state.fortune = computeFortune(state.profile, kstToday());
  renderHome(); renderAnalysis(); renderMy();
  state.calY = kstToday().getFullYear(); state.calM = kstToday().getMonth() + 1;
  state.selDay = kstYmd();
  renderCalendar();
  if (msg) toast(msg);
}

/* ---------- 화면 전환 ---------- */
function showScreen(name) {
  state.screen = name;
  $$('.screen').forEach(s => s.classList.toggle('active', s.id === 'screen-' + name));
  $$('.tab').forEach(t => t.classList.toggle('active', t.dataset.screen === name));
  const showTabs = state.entered && name !== 'onboarding' && name !== 'shared';
  $('#tabbar').classList.toggle('show', showTabs);
  if (name === 'home') renderHome();
  if (name === 'analysis') renderAnalysis();
  if (name === 'calendar') renderCalendar();
  if (name === 'my') renderMy();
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

/* =========================================================
   8. 공유 · PNG
   ========================================================= */
function shareUrl(f) {
  const base = location.origin + location.pathname;
  const q = new URLSearchParams({
    d: ymd(f.date), b: f.bizKey,
    t: String(f.total), m: String(f.jae), c: String(f.son), g: String(f.seong),
    v: '1'
  });
  const bi = BAND[f.band || bandOf(f.total)].lines.indexOf(f.headline);
  if (bi >= 0) q.set('h', String(bi));
  return base + '?' + q.toString();
}
function kakaoText(f) {
  return [
    `[사장님 장사운] ${dstr(f.date)} · ${f.biz.label}`,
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
  if (ok) { toast(okMsg || '복사했습니다'); return true; }
  toast('복사가 막혔습니다. 카톡에 직접 붙여 넣어 주세요');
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
  ctx.fillText('사 장 님   장 사 운', W / 2, 108);
  ctx.fillStyle = '#8C8578'; ctx.font = `18px ${SANS}`;
  ctx.fillText(`${f.date.getFullYear()}.${pad2(f.date.getMonth() + 1)}.${pad2(f.date.getDate())} (${DOW[f.date.getDay()]}) · ${f.biz.label}`, W / 2, 144);

  const aw = 430, ah = aw * 480 / 320, ay = 186;
  ctx.drawImage(img, (W - aw) / 2, ay, aw, ah);

  const y0 = ay + ah + 86;
  ctx.fillStyle = '#1C1917'; ctx.font = `500 34px ${SERIF}`;
  ctx.fillText('오늘의 장사운', W / 2 - 96, y0);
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
  ctx.fillText('매일 아침, 사장님의 장사운', W / 2, 1480);
  ctx.fillStyle = '#B5AC9C'; ctx.font = `15px ${SANS}`;
  ctx.fillText('chosangki21-svg.github.io/saju-biz-preview', W / 2, 1512);
  return c;
}

async function exportPng() {
  try {
    const c = await buildPngCanvas();
    const a = document.createElement('a');
    a.download = `장사운_${ymd(state.fortune.date)}.png`;
    a.href = c.toDataURL('image/png');
    document.body.appendChild(a); a.click(); a.remove();
    toast('부적 이미지를 저장했습니다');
  } catch (err) {
    toast('이미지 저장이 막혔습니다. 화면을 캡처해 주세요');
  }
}

async function canvasToFile() {
  const c = await buildPngCanvas();
  return new Promise(res => {
    c.toBlob(blob => {
      if (!blob) return res(null);
      res(new File([blob], `장사운_${ymd(state.fortune.date)}.png`, { type: 'image/png' }));
    }, 'image/png');
  });
}

async function shareCard() {
  const f = state.fortune;
  track('share_clicked');
  const url = shareUrl(f);
  const text = kakaoText(f);
  if (navigator.share) {
    try {
      const data = { title: '사장님 장사운 — 오늘의 부적', text, url };
      try {
        if (navigator.canShare) {
          const file = await canvasToFile();
          if (file && navigator.canShare({ files: [file] })) data.files = [file];
        }
      } catch (e) { /* 이미지 동봉 실패 → 링크만 */ }
      await navigator.share(data);
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return;   /* 사용자가 공유를 취소함 */
    }
  }
  await copyText(text, '공유 문구와 링크를 복사했습니다. 카톡에 붙여 넣으세요');
}

function openShareSheet() {
  const f = state.fortune;
  openSheet('오늘 부적 저장 · 공유', `
    <div class="share-wrap">
      <div class="share-card">
        <div class="sh-top">사 장 님  장 사 운</div>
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
  if (host) { host.innerHTML = ''; host.appendChild(buildAmuletClone('S')); }
  setAmuletSeal(f.seal, 'S');
  $('#sheetShare').addEventListener('click', shareCard);
  $('#sheetPng').addEventListener('click', exportPng);
  $('#sheetCopy').addEventListener('click', () => copyText(kakaoText(f), '카톡에 붙여 넣을 문구를 복사했습니다'));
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
    ['amuletSealA', 'amuletSealB'].forEach(id => {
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
  const d = p.get('d'), b = p.get('b');
  if (!d || !b || !BIZ[b]) return null;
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
    date, biz: b, total: t,
    jae: num('m') != null ? num('m') : t,
    son: num('c') != null ? num('c') : t,
    seong: num('g') != null ? num('g') : t,
    h: Number.isFinite(h) ? h : -1
  };
}
function renderShared(s) {
  state.shared = s;
  const biz = BIZ[s.biz];
  const band = bandOf(s.total);
  const B = BAND[band];
  const today = kstToday();
  const isToday = ymd(today) === ymd(s.date);
  const rng = mulberry32(hash32('shared|' + s.biz + '|' + ymd(s.date) + '|' + s.total));

  $('#sharedFrom').textContent = `${biz.label} 사장님이 보낸 부적`;
  $('#sharedTitle').textContent = isToday
    ? '오늘의 사업운 부적이 도착했습니다'
    : `${dstr(s.date)}에 뽑은 부적이 도착했습니다`;
  $('#sharedDesc').textContent = isToday
    ? '아래는 보내주신 오늘의 부적입니다. 나도 업종만 고르면 바로 내 부적을 받을 수 있습니다.'
    : '보낸 날의 부적입니다. 아래 버튼을 누르면 오늘 내 부적을 바로 뽑을 수 있습니다.';
  $('#sharedAmuletSvg') && $('#sharedAmuletSvg').remove();
  const stage = $('#sharedAmuletStage');
  if (stage) { stage.innerHTML = ''; stage.appendChild(buildAmuletClone('X', 'sharedAmuletSvg')); }
  setAmuletSeal(B.seal, 'X');
  $('#sharedRibbon').innerHTML = `<span>${esc(biz.label)}</span><span>${dateLabel(s.date)}</span><span class="seal">${esc(B.label)}</span>`;
  $('#sharedScores').innerHTML = scoreCardsHTML({ total: s.total, jae: s.jae, son: s.son });
  $('#sharedLine').textContent = (s.h >= 0 && B.lines[s.h]) ? B.lines[s.h] : pick(rng, B.lines);
  const seal = $('#sharedSeal'); if (seal) seal.textContent = B.label === '휴식' ? '休' : B.label === '평' ? '平' : '吉';
  $('#btnSharedStart').textContent = state.profile.biz ? '내 부적 보러 가기' : '나도 내 부적 받기';
  $('#btnSharedCopy').addEventListener('click', () => copyText(shareUrl({
    date: s.date, bizKey: s.biz, total: s.total, jae: s.jae, son: s.son, seong: s.seong, biz
  }), '부적 링크를 복사했습니다'));
  $('#btnSharedStart').addEventListener('click', () => {
    if (state.profile.biz) { showScreen('home'); return; }
    state.profile.biz = s.biz;
    fillOnboarding();
    showScreen('onboarding');
  });
  track('share_landing');
  showScreen('shared');
}

/* =========================================================
   10. 이벤트 연결
   ========================================================= */
function bindEvents() {
  /* 온보딩 */
  const obBiz = $('#ob-biz');
  if (obBiz) obBiz.addEventListener('click', e => {
    const b = e.target.closest('.biz-btn'); if (!b) return;
    $$('#ob-biz .biz-btn').forEach(c => c.classList.remove('on'));
    b.classList.add('on');
  });
  const btnStart = $('#btnStart');
  if (btnStart) btnStart.addEventListener('click', () => {
    const chip = $('#ob-biz .biz-btn.on');
    if (!chip) { toast('업종을 먼저 골라 주세요'); return; }
    applyProfile({ birth: $('#ob-birth').value, time: $('#ob-time').value, biz: chip.dataset.biz });
    showScreen('home');
    track('first_fortune');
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
  $('#btnCopyMain').addEventListener('click', () => copyText(kakaoText(state.fortune), '카톡에 붙여 넣을 문구를 복사했습니다'));
  $('#btnMore').addEventListener('click', () => showScreen('analysis'));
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

  /* 플래너 */
  const pn = $('#btnPlannerNotify');
  if (pn) pn.addEventListener('click', () => {
    state.data.plannerAsk = true; saveState();
    toast('열리면 이 기기에서 먼저 알려 드릴게요');
  });
  $$('[data-go]').forEach(el => {
    if (el.closest('#anBody')) return;
    el.addEventListener('click', () => showScreen(el.dataset.go));
  });
}

function openMenu() {
  const f = state.fortune;
  openSheet('사장님 장사운', `
    <div class="card" style="margin-top:2px">
      <p class="gold">${dateLabel(kstToday())}</p>
      <p style="margin-top:6px">${f.total}점 · ${f.bandLabel} — ${esc(f.headline)}</p>
    </div>
    <div class="card">
      <button class="btn-ghost" data-sheet-go="analysis" style="margin-top:0">오늘 자세히 (사주·일진)</button>
      <button class="btn-ghost" data-sheet-go="calendar" style="margin-top:8px">길일 달력</button>
      <button class="btn-ghost" data-sheet-go="planner" style="margin-top:8px">개업 플래너</button>
      <button class="btn-ghost" data-sheet-go="my" style="margin-top:8px">MY · 내 사주</button>
      <button class="btn-ghost" id="mSave" style="margin-top:8px">오늘 부적 저장 · 공유</button>
    </div>
    <p class="hint" style="text-align:center">오늘의 운은 오늘 일진(60갑자)과 사장님 사주로 계산됩니다.<br>날이 바뀌면 새로 뽑힙니다.</p>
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
      <div class="card-title"><span class="nm">대박 시간</span><span class="pct" style="font-size:11px">${f.best.label}</span></div>
      <p>${f.best.time} — ${esc(f.hourNote)}</p>
    </div>
    <div class="card">
      <div class="card-title"><span class="nm">${f.goodShin ? '계약해도 좋은 날' : '계약은 미루세요'}</span></div>
      <p>${f.goodShin ? `오늘은 ${f.shin}(${f.shinKr})일입니다. 서명과 마무리에 좋습니다.` : `오늘은 ${f.shin}(${f.shinKr})일입니다. 계약서는 하루 더 두고 보세요.`}</p>
    </div>
    <div class="card" style="border-color:#F3D6D0">
      <div class="card-title"><span class="nm">오늘 조심할 것</span></div>
      <ul style="margin:0;padding:0;list-style:none">
        ${f.cautions.slice(0, 2).map(t => `<li class="li bad"><span class="n">✕</span><span>${esc(t)}</span></li>`).join('')}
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
      toast('날짜가 바뀌어 오늘 부적을 새로 뽑았습니다');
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
  fillOnboarding();

  const shared = parseShare();
  if (state.profile.biz) {
    state.entered = true;
    state.fortune = computeFortune(state.profile, t);
    if (shared) {
      state.fortune = state.fortune || computeFortune(state.profile, t);
      renderShared(shared);
    } else {
      renderHome(); renderAnalysis(); renderMy(); renderCalendar();
      showScreen('home');
    }
  } else if (shared) {
    renderShared(shared);
  } else {
    showScreen('onboarding');
  }

  setInterval(checkDateRollover, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDateRollover(); });
  window.addEventListener('popstate', () => { /* 링크로 들어온 뒤 뒤로가기는 화면 상태를 유지 */ });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

})();
