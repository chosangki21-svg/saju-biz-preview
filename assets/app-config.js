/* =========================================================================
   부자되는 사장님 운세 — 공개 설정
   ---------------------------------------------------------------------------
   · 여기에는 비밀 값(공공데이터포털 인증키, 광고 SDK 키 등)을 절대 넣지 않습니다.
     인증키는 프록시(Cloudflare Worker)의 secret으로만 보관합니다.
   · apiBase 를 비워 두면 화면은 '예시 데이터'로 동작합니다(프록시 미연결 상태 표시).
   ========================================================================= */
window.JANGSAWUN_CONFIG = {
  /* 배포한 프록시 주소. 예: 'https://jangsawun-api.<계정>.workers.dev' */
apiBase: 'https://jangsawun-api.chosangki21.workers.dev',

  /* 보상형 광고 슬롯 (실제 SDK 연결 전에는 데모 화면으로 동작) */
  ads: {
    rewarded: { enabled: false, provider: 'none', demoSeconds: 3 }
  },

  /* 제휴(쿠팡 파트너스). 실제 수익 추적은 파트너스에서 발급한 딥링크로 교체합니다. */
  affiliate: {
    coupang: {
      partnerId: 'AF5068078',
      tracked: false,
      searchBase: 'https://www.coupang.com/np/search?q='
    },
    /* 단계·체크별 딥링크를 발급받으면 여기에 넣으면 검색 링크 대신 사용됩니다. */
    items: {
      'food-hygiene': { title: '위생장갑·앞치마', q: '위생장갑 일회용 앞치마', url: '' },
      'food-wrap': { title: '포장용기·랩', q: '일회용 포장용기 랩', url: '' },
      'cafe-cup': { title: '테이크아웃 컵·홀더', q: '테이크아웃 종이컵 홀더', url: '' },
      'cafe-bean': { title: '원두 보관용기', q: '원두 보관 용기 밀폐', url: '' },
      'retail-label': { title: '가격표·라벨', q: '가격표 라벨 스티커', url: '' },
      'retail-rack': { title: '진열 선반', q: '매장 진열 선반', url: '' },
      'factory-safety': { title: '안전 보호구', q: '산업용 안전장갑 보호구', url: '' },
      'factory-log': { title: '설비 점검 태그', q: '설비 점검표 태그', url: '' },
      'beauty-towel': { title: '위생 타월', q: '미용실 위생 타월', url: '' },
      'beauty-tool': { title: '소독 용품', q: '미용 도구 소독기', url: '' },
      'online-pack': { title: '포장·완충재', q: '택배 포장 완충재', url: '' },
      'online-label': { title: '송장 라벨 용지', q: '택배 송장 라벨 용지', url: '' },
      'plan-sign': { title: '간판·조명', q: '매장 간판 LED 조명', url: '' },
      'plan-pos': { title: '카드단말기·POS', q: '카드단말기 포스기', url: '' },
      'plan-fire': { title: '소화기·화재 예방', q: '매장 소화기 화재', url: '' },
      'plan-clean': { title: '청소·위생 비품', q: '매장 청소 위생 비품', url: '' },
      'plan-kitchen': { title: '주방 비품', q: '업소용 주방 비품', url: '' }
    }
  },

  /* PRO 리포트(예정) */
  pro: { enabled: false }
};
