# 공공데이터 프록시 (Cloudflare Workers)

사장님 장사운의 상권·실거래·산단 데이터를 브라우저에 전달하는 얇은 프록시입니다.
**공공데이터포털 인증키는 이 Worker의 secret에만 있고, GitHub Pages(정적 파일)에는 없습니다.**

## 연동한 API 3종

| # | 서비스 | data.go.kr | 실제 호출 주소 |
|---|---|---|---|
| 1 | 소상공인시장진흥공단_상가(상권)정보_API | `15012005` | `apis.data.go.kr/B553077/api/open/sdsc2/storeListInDong` (+ `baroApi` 행정동 목록) |
| 2 | 국토교통부_상업업무용 부동산 매매 실거래가 자료 | `15126463` | `apis.data.go.kr/1613000/RTMSDataSvcNrgTrade/getRTMSDataSvcNrgTrade` |
| 3 | 한국산업단지공단_산업동향조사 통계 조회 서비스 | `15152884` | `apis.data.go.kr/B550624/indparkstats/kicoxOpRateByIndustryStatsService`, `kicoxEmpByIndustryStatsService` |

> 요청서에는 2번이 `15152884`, 3번이 `15057513`으로 적혀 있었지만, 포털에서 확인한 결과
> `15152884`는 산단 산업동향, `15057513`은 국토교통부 일반산업단지(지도 LINK 서비스)입니다.
> 그래서 **서비스 이름 기준으로 실제 주소를 맞춰 구현**했습니다. 승인 목록에 다른 서비스가 있다면 알려 주세요.

## 배포

```bash
cd worker
npx wrangler login                 # 최초 1회 (브라우저 로그인)
npx wrangler secret put DATA_GO_KR_KEY   # 공공데이터포털 일반 인증키 입력
npx wrangler deploy
```

배포되면 `https://jangsawun-api.<계정>.workers.dev` 주소가 나옵니다.
그 주소를 `assets/app-config.js`의 `apiBase`에 넣고 커밋하면 GitHub Pages가 실데이터를 씁니다.

```js
window.JANGSAWUN_CONFIG = { apiBase: 'https://jangsawun-api.xxxx.workers.dev', ... };
```

## 로컬에서 먼저 확인

키를 환경변수로만 넣고 로컬 프록시(정적 파일까지 같이 서빙)를 띄웁니다.

```bash
DATA_GO_KR_KEY=... python3 worker/local_proxy.py
# http://127.0.0.1:8787
```

정적 사이트를 따로 띄울 때는 `?api=http://127.0.0.1:8787`을 붙여도 됩니다(테스트용).

## 라우트

| 라우트 | 설명 |
|---|---|
| `GET /health` | 키 설정 여부 확인 |
| `GET /api/region?sido=충청남도&sigungu=천안시 동남구&dong=청당동` | 동네 → 행정동·시군구 코드 (법정동은 상가데이터로 역추적) |
| `GET /api/radar?signguCd=44131&adongCd=44131580&biz=cafe` | 무료 미리보기 3종 묶음 |
| `GET /api/competitors?biz=cafe&adongCd=44131580` | 경쟁점 소분류·층 분포 (심화) |
| `GET /api/trades?lawdCd=44131&dealYmd=202611` | 상업업무용 실거래 |
| `GET /api/industry?months=202403,202402` | 산단 가동률·고용 |

## 확인된 응답 특성 (2026-12-02 실제 호출)

- 상가(상권)정보: `stdrYm=202609`, json. `body.totalCount`로 개수, `body.items[]`로 목록.
  업종 코드: 음식 `I2`, 카페 `I212`, 소매 `G2`, 이용·미용 `S207`. 공장·온라인은 상가업소 데이터에 없음.
- 실거래가: XML 고정(`resultCode=000`), `dealAmount`는 만원 단위 콤마 문자열. 계약월 기준이라 최근 달은 덜 찼다.
- 산단 통계: `type=json`을 줘도 XML로 응답. 2024년 1~3월만 제공(2024-04 이후 빈 응답).
  필드: `irsttTyNm`, `irsttNm`, `induty01~09`, `total`(가동률 % 또는 고용 인원). `numOfRows`는 무시됨.
- 일일 한도: 상가 10,000 / 실거래 10,000 / 산단 500회(개발계정).

## 보안

- 키는 `env.DATA_GO_KR_KEY`(secret)로만 읽고 응답·로그에 쓰지 않습니다.
- CORS는 `ALLOWED_ORIGINS`에 있는 오리진만 허용합니다.
- 브라우저는 시군구·행정동 코드와 업종만 보냅니다. 생년월일·성별은 전송하지 않습니다.
- `caches.default`로 6~24시간 캐시해 호출 한도를 아낍니다.
