# 콘텐츠 스튜디오 v1.4 (content-studio) — 0원 백엔드 세팅 가이드 (Google Sheet + Apps Script)

전부 무료로 돌아가는 구조입니다. 유료 서비스·서버·DB가 필요 없습니다.

```
[학생 앱 index.html]  [코칭 보드 admin.html]        ← GitHub Pages (정적 파일)
          │  POST fetch / GET fetch·JSONP
          ▼
[Apps Script 웹 앱 /exec]  (backend/Code.gs)        ← Google 무료
          │
          ▼
[Google 스프레드시트]
  ├─ requests         : 제작 요청 큐 (v1.3 23열 유지)
  ├─ logs             : 발행 로그 (v1.3 12열 유지)
  ├─ peers            : (v1.4) 동료 소통 매칭 풀 (운영이 직접 작성)
  ├─ peer_completions : (v1.4) 동료 소통 완료 기록
  └─ accounts         : (v1.4) 플랫폼별 다계정 설정
          ▲
          │  GET ?action=queue  /  POST update_status
[사무실 PC worker/compose_clip.py]  (Edge TTS + FFmpeg 9.1)
```

---

## 1. 5분 세팅 (최초 1회)

1. **새 Google 스프레드시트 만들기**
   - 이름은 자유 (예: `clip-studio-backend`). 탭은 만들 필요 없이 비워 두세요.
   - `requests` · `logs` 탭과 머리글은 첫 요청 때 자동 생성됩니다.

2. **확장 프로그램 → Apps Script** 클릭
   - 시트 상단 메뉴 `확장 프로그램` → `Apps Script`.

3. **Code.gs 붙여넣기**
   - 기본으로 열린 `Code.gs` 내용을 모두 지우고 이 저장소의 `backend/Code.gs` 전체를 붙여넣습니다.
   - 저장(Ctrl+S). 프로젝트 이름은 예: `clip-studio-backend`.

4. **웹 앱으로 배포**
   - 오른쪽 위 `배포` → `새 배포`.
   - 왼쪽 톱니바퀴 `유형 선택` → **웹 앱**.
   - 설명: `clip-studio-v1`
   - 실행 계정: **나**
   - 액세스 권한: **모든 사용자** (Anyone)
     - 학생들 폰에서 구글 로그인 없이 쓰려면 이 값이어야 합니다.
   - `배포` 클릭 → 최초 1회 권한 승인:
     `권한 검토` → 계정 선택 → `고급` → `(프로젝트 이름)(으)로 이동(안전하지 않음)` → `허용`.
   - 나오는 **웹 앱 URL**을 복사합니다. (`https://script.google.com/macros/s/.../exec`)
     - 반드시 **`/exec`**로 끝나는 URL입니다. (`/dev`는 본인만 접근 가능하므로 쓰지 않음)

5. **URL 1줄 붙여넣기 (두 파일 상단)**
   - `index.html` 상단과 `admin.html` 상단에 각각 있는 아래 설정의 `endpoint`에 같은 URL을 붙여넣습니다.

   ```html
   <script>
     window.CLIP_STUDIO_CONFIG = { endpoint: "https://script.google.com/macros/s/여기까지/exec", version: "v1.4" };
   </script>
   ```

   - 비워 두면 앱은 **데모 모드(로컬 저장)**로 동작하고, 코칭 보드는 **샘플 데이터**를 보여 줍니다.
   - 설정을 바꾸려면 `index.html`·`admin.html` 상단 `window.CLIP_STUDIO_CONFIG`만 수정하면 됩니다.

6. **(참고) 코드를 나중에 고쳤을 때**
   - `배포` → `배포 관리` → 오른쪽 편집(연필) → 버전 `새 버전` → `배포`.
   - URL은 그대로 유지됩니다. (새 배포를 만들면 URL이 새로 나오므로 config도 갱신)

---

## 2. 연결 확인 (1분)

브라우저 주소창에 순서대로 열어 봅니다.

| 확인 | 주소 | 정상 응답 예 |
|---|---|---|
| 연결 | `WEB_APP_URL?action=ping` | `{"ok":true,"data":{"service":"content-studio-backend","version":"v1.4",...}}` |
| 집계(빈 시트) | `WEB_APP_URL?action=summary` | `{"ok":true,"data":{...,"students":[]}}` |
| 대기열 | `WEB_APP_URL?action=queue` | `{"ok":true,"data":{"count":0,"requests":[]}}` |
| 동료 소통 매칭(v1.4) | `WEB_APP_URL?action=peerMatches` | `{"ok":true,"data":{"matches":[],"poolSize":0,...}}` |

그다음:
1. `index.html` 접속 → 닉네임 입력 + **공유 동의 체크** → ② 내 이야기에서 `📝 글 먼저` 또는 `🎬 바로 영상` 선택 → 시트 `requests`에 행이 생깁니다.
2. `admin.html` 접속 → 수강생 카드가 보입니다.
3. `index.html`의 ④ 완성·발행에서 채널을 체크하고 발행 버튼 클릭 → 시트 `logs`에 행이 생기고 `admin.html`의 이번 주/누적 수가 올라갑니다.

> **동의(consent) 원칙:** 공유 동의를 체크하지 않으면 앱은 서버로 아무것도 보내지 않고 브라우저 `localStorage`에만 기록합니다. 서버도 `consent:true`가 아닌 요청은 거절·제외합니다.

---

## 3. 시트 구조 (자동 생성)

### `requests` — 제작 요청 큐

| 컬럼 | 설명 |
|---|---|
| `requestId` | 서버 자동 생성 (`req_yyyyMMdd-HHmmss-xxxxxx`) |
| `createdAt` / `updatedAt` | ISO 시각 (UTC) |
| `studentId` | 학생 앱이 만든 기기 고유 ID (`stu_...`) |
| `nickname` | 수강생 닉네임 (최대 20자) |
| `topic` | 선택한 오늘의 주제 |
| `story` | 내 이야기 / 대본 텍스트 |
| `platforms` | 선택 플랫폼 (쉼표 구분: `naver_blog,instagram,youtube_shorts,tiktok,naver_clip` 등) |
| `mode` | 제작 모드: `marketing` (마케팅) 또는 `affiliate` (브랜드 커넥트·제휴). 없으면 `marketing` |
| `disclosureAuto` | 공정위 대가성 문구 자동 삽입 체크 (`TRUE`/`FALSE`, `affiliate` 모드에서만 `TRUE` 가능) |
| `outputType` | v1.1 갈래: `text_first` (📝 글 먼저) 또는 `video_first` (🎬 바로 영상). 빈칸(기존 v1.0 행)은 `video_first`로 해석 |
| `sourceTypes` | v1.2 소재 소스 (쉼표 구분: `industry,hot_issue,hq_strategy`). 선택 필드 — 기존 행·생략 시 빈칸 |
| `industry` | v1.2 ① 소재 `내 업종` 입력값 (최대 80자). 선택 필드 — 없으면 빈칸 |
| `keyword` | v1.2 ① 소재 `핵심 키워드` 입력값 (최대 80자). 선택 필드 — 없으면 빈칸 |
| `bridgeLine` | v1.3 핫이슈 ↔ 내 사진 브리징 1줄 (최대 200자). 선택 필드 — 기존 행·생략 시 빈칸 |
| `voiceClipName` | v1.3 내 목소리 10초 업로드 파일명 (최대 200자). 선택 필드 — 빈칸이면 사무실 PC Edge TTS 자동 폴백 |
| `aiDisclosureChecked` | v1.3 네이버 AI 활용 표기 확인 체크 (`TRUE`/`FALSE`, 2026-06-29 강화 기준 대응). 선택 필드 — 기존 행·생략 시 `FALSE` |
| `consent` | 공유 동의 여부 (`TRUE`만 저장) |
| `status` | `queued` → `processing` → `done` / `error` / `published` |
| `mp4Url` | 완성 MP4 주소 (워커가 기록) |
| `caption` | 복붙용 제목·설명·해시태그 (워커/피클이 기록) |
| `videoDurationSec` | 완성 영상 길이(초) |
| `workerNote` | 워커 메모/오류 사유 |

### `logs` — 발행 로그

| 컬럼 | 설명 |
|---|---|
| `logId` | 앱이 만든 로그 ID (재전송 시 중복 방지 키) |
| `timestamp` | ISO 시각 (UTC) |
| `dateKey` | 한국 시간 기준 `YYYY-MM-DD` (주간 집계용) |
| `studentId` / `nickname` | 수강생 |
| `topic` | 발행한 클립 주제 |
| `requestId` | 연결된 제작 요청 (없으면 빈 값) |
| `platforms` | 해당 발행에 체크한 플랫폼 |
| `mode` | 그 발행의 모드 (`marketing` / `affiliate`) — 코칭 보드 모드별 필터·건수 표시용 |
| `disclosureAuto` | 공정위 대가성 문구 자동 삽입 체크 여부 |
| `outputType` | 그 발행의 갈래 (`text_first` / `video_first`, 빈칸은 `video_first`) |
| `consent` | `TRUE`만 저장 |

### `peers` — (v1.4) 동료 소통 매칭 풀 (운영이 직접 작성)

| 컬럼 | 설명 |
|---|---|
| `peerId` | 매칭 키 (예: `peer_cafe_soso`). 비어 있으면 매칭에서 제외 |
| `createdAt` | ISO 시각 |
| `nickname` | 동료 닉네임 |
| `industry` | 동료 업종 |
| `title` | 동료 글 제목 |
| `url` | `[글 열어 보기]` 링크 (`https://...`) |
| `draft` | AI 댓글 초안 (최대 500자) |
| `accountLabel` | 동료 계정 이름 (예: `cafe_soso`). 기본 `블로그1·블로그2·블로그3`와 학생의 `accounts` 계정 이름은 자동 제외 |
| `ownerStudentId` | (선택) 운영자/매칭 주인의 `studentId` — 같으면 자동 제외 |
| `platform` | `naver_blog` / `youtube` / `instagram` / `threads` (기본 `naver_blog`) |
| `active` | `FALSE`면 매칭 제외 (빈칸·TRUE는 참여) |

### `peer_completions` — (v1.4) 동료 소통 완료 기록

| 컬럼 | 설명 |
|---|---|
| `completionId` | 서버 자동 생성 ID (`peer_...`) |
| `createdAt` / `updatedAt` | ISO 시각 (UTC) |
| `dateKey` | 한국 시간 기준 완료 날짜 `YYYY-MM-DD` |
| `studentId` / `nickname` | 수강생 |
| `peerId` / `peerNickname` | 완료한 동료 글 |
| `commentText` | 실제로 다듬은 댓글 문구 (최대 500자) |
| `consent` | `TRUE`만 저장 |

같은 `studentId` + `dateKey`의 기존 행은 새 목록으로 교체됩니다(재전송·등록 해제 모두 멱등). `summary`는 이 탭의 `dateKey`별 행 수로 오늘 완료 수(`peer.todayCount`), 5/5 완료(`peer.done5Today`), `peerSummary`를 계산합니다.

### `accounts` — (v1.4) 플랫폼별 다계정 설정

| 컬럼 | 설명 |
|---|---|
| `accountId` | 앱이 만든 계정 ID (`acc_...`) |
| `updatedAt` | ISO 시각 |
| `studentId` / `nickname` | 수강생 |
| `platform` | `naver_blog` / `youtube` / `instagram` / `threads` |
| `accountName` | 계정 이름 (예: `블로그2`) |
| `topic` | 주제 (최대 60자) |
| `tone` | 말투 (최대 60자) |
| `publishTime` | 발행 시간대 (최대 30자) |
| `dailyLimit` | 일일 상한 (1~10) |
| `chromeProfile` | PC 크롬 프로필 (예: `Default`, `Profile Blog2`) |
| `consent` | `TRUE`만 저장 |

같은 `studentId`의 기존 행은 새 목록으로 교체됩니다(최대 10계정). `peerMatches`는 이 탭의 계정 이름을 본인 계정으로 보고 매칭에서 제외합니다.

집계 기준:
- **이번 주**: 한국 시간 월요일 시작 ~ 오늘.
- **3일 미발행 경고**: 마지막 발행일로부터 오늘이 3일 이상 지났거나 발행 기록이 없는 경우.
- 제작 요청만 있고 발행 기록이 없는 수강생도 `이번 주 0건`으로 보드에 표시됩니다.
- **모드별 집계**: 각 수강생의 `byMode.marketing` / `byMode.affiliate` 안에 모드별 이번 주·누적·마지막 발행일·경고가 함께 들어갑니다. `admin.html` 상단 필터(`전체 / 마케팅 / 브랜드 커넥트·제휴`)는 이 값으로 거르고, 그 모드 기준으로 숫자를 다시 계산해 보여 줍니다.
- **(v1.4) 동료 소통 집계**: 각 수강생에 `peer: { todayCount, done5Today, lastPeerDate, totalCompletions }`, 응답 상단에 `peerSummary: { today, participantsToday, done5Today, totalCompletions }`가 추가됩니다. `admin.html`의 `🤝 동료 소통 5/5` 칸은 이 값으로 오늘 5/5를 채운 인원을 보여 줍니다. `peer_completions` 탭이 없으면 이 값은 모두 0으로 반환됩니다(기존 동작 그대로).

---

## 4. API 레퍼런스

모든 응답은 `{ "ok": true, "data": {...} }` 또는 `{ "ok": false, "code": "...", "message": "..." }` 형식입니다.
POST는 CORS preflight를 피하려고 `Content-Type: text/plain;charset=utf-8`로 JSON 본문을 보냅니다.

### POST `enqueue`

```bash
curl -s -X POST "WEB_APP_URL" \
  -H "Content-Type: text/plain;charset=utf-8" \
  -d '{"action":"enqueue","studentId":"stu_abc123","nickname":"꽃집사장님","topic":"단골 손님이 친구를 데려오는 진짜 이유","story":"우리 가게는 매주 화요일 원두를 직접 볶아요.","platforms":["naver_blog","instagram"],"mode":"marketing","disclosureAuto":false,"outputType":"text_first","sourceTypes":["industry","hq_strategy"],"industry":"카페","keyword":"원두","bridgeLine":"연말 마감으로 바쁜 지금도, 매주 화요일 원두를 직접 볶는 마음은 그대로입니다.","voiceClipName":"my_voice_10s.m4a","aiDisclosureChecked":true,"consent":true}'
```

```bash
# 바로 영상 갈래 (outputType 생략 시 video_first)
curl -s -X POST "WEB_APP_URL" \
  -H "Content-Type: text/plain;charset=utf-8" \
  -d '{"action":"enqueue","studentId":"stu_abc123","nickname":"꽃집사장님","topic":"단골 손님이 친구를 데려오는 진짜 이유","story":"우리 가게는 매주 화요일 원두를 직접 볶아요.","platforms":["youtube_shorts","instagram","naver_clip"],"mode":"marketing","disclosureAuto":false,"outputType":"video_first","consent":true}'
```

```bash
# 브랜드 커넥트·제휴 모드 + 공정위 대가성 문구 자동 삽입 체크
curl -s -X POST "WEB_APP_URL" \
  -H "Content-Type: text/plain;charset=utf-8" \
  -d '{"action":"enqueue","studentId":"stu_abc123","nickname":"꽃집사장님","topic":"쿠팡 파트너스 수익 공개","story":"제휴 링크를 쓰는 이유와 대가성 문구 안내입니다.","platforms":["naver_clip","instagram_reels"],"mode":"affiliate","disclosureAuto":true,"consent":true}'
```

- `mode`: `"marketing"` (기본) | `"affiliate"`
- `disclosureAuto`: `true` | `false` ( `affiliate` 모드에서만 `true`로 저장, 그 외에는 `false` )
- `outputType`: `"text_first"` (📝 글 먼저) | `"video_first"` (🎬 바로 영상, 기본값 · 빈칸도 `video_first`)
- `sourceTypes` (선택, v1.2): 선택한 전략 소스 배열 — `["industry","hot_issue","hq_strategy"]` 중 0~3개. 쉼표 구분 문자열도 허용, 모르는 값은 무시. **생략해도 오류 없음** (빈 배열 `[]`로 저장)
- `industry` · `keyword` (선택, v1.2): ① 소재의 `내 업종` · `핵심 키워드` 입력값 (각 최대 80자). **생략해도 오류 없음** (빈 문자열 `""`로 저장)
- `bridgeLine` (선택, v1.3): 핫이슈 ↔ 내 사진 브리징 1줄 (최대 200자). **생략해도 오류 없음** (빈 문자열 `""`로 저장)
- `voiceClipName` (선택, v1.3): 내 목소리 10초 업로드 파일명 (최대 200자). 파일 내용은 보내지 않습니다. 빈칸이면 사무실 PC Edge TTS 자동 폴백. **생략해도 오류 없음** (`""`로 저장)
- `aiDisclosureChecked` (선택, v1.3): `true` | `false` — 네이버 AI 생성/보조 활용 표기 확인 체크 (2026-06-29 강화 기준 대응). **생략해도 오류 없음** (`false`로 저장)

응답: `{"ok":true,"data":{"requestId":"req_...","status":"queued","mode":"marketing","disclosureAuto":false,"outputType":"text_first","sourceTypes":["industry","hq_strategy"],"industry":"카페","keyword":"원두","bridgeLine":"연말 마감으로...","voiceClipName":"my_voice_10s.m4a","aiDisclosureChecked":true,"createdAt":"..."}}`

### POST `log_publish`

```bash
curl -s -X POST "WEB_APP_URL" \
  -H "Content-Type: text/plain;charset=utf-8" \
  -d '{"action":"log_publish","logId":"log_abc123","studentId":"stu_abc123","nickname":"꽃집사장님","topic":"단골 손님이 친구를 데려오는 진짜 이유","requestId":"req_...","platforms":["naver_blog","instagram"],"mode":"marketing","disclosureAuto":false,"outputType":"text_first","consent":true}'
```

응답: `{"ok":true,"data":{"logId":"log_abc123","dateKey":"2026-12-23","timestamp":"...","outputType":"text_first"}}`
같은 `logId`로 다시 보내면 새 행을 추가하지 않고 기존 결과를 돌려줍니다.
- `outputType`: 그 발행의 갈래 (`text_first` | `video_first`, 생략 시 `video_first`)

### POST `update_status` (PC/피클 워커용)

```bash
curl -s -X POST "WEB_APP_URL" \
  -H "Content-Type: text/plain;charset=utf-8" \
  -d '{"action":"update_status","requestId":"req_...","status":"done","mp4Url":"https://.../clip.mp4","caption":"제목...\n\n설명...\n\n#해시태그","videoDurationSec":42.7,"workerNote":"compose_clip.py 완료"}'
```

- `status`: `queued` | `processing` | `done` | `error` | `published`
- `mp4Url`·`caption`·`videoDurationSec`·`workerNote`는 보낸 필드만 갱신합니다.
- 학생 앱은 `status`가 `done`이면 ④ 완성·발행 화면에 결과를 표시합니다. `outputType=video_first`는 `caption`과 `<video>`(mp4Url), `outputType=text_first`는 블로그 원고·카드뉴스 초안(무료 템플릿 생성)을 보여 줍니다.

### POST `peerComplete` (v1.4)

```bash
curl -s -X POST "WEB_APP_URL" \
  -H "Content-Type: text/plain;charset=utf-8" \
  -d '{"action":"peerComplete","studentId":"stu_abc123","nickname":"꽃집사장님","dateKey":"2026-12-23","completed":[{"peerId":"peer_cafe_soso","peerNickname":"카페소소","commentText":"로스팅 날 첫 향을 먼저 맡게 하는 이유가 있었네요. 다음에 들러서 직접 맡아 보고 싶어요!"}],"consent":true}'
```

- 응답: `{"ok":true,"data":{"dateKey":"2026-12-23","count":1,"done5":false,"items":[...]}}`
- 해당 `studentId` + `dateKey`의 기존 완료 행을 지우고 `completed` 목록으로 다시 씁니다. (같은 요청 재전송·등록 해제 모두 멱등)
- `consent:true`가 아니면 `no_consent`로 거절합니다. `dateKey`를 생략하면 오늘(한국 시간)입니다.

### POST `accounts` (v1.4)

```bash
curl -s -X POST "WEB_APP_URL" \
  -H "Content-Type: text/plain;charset=utf-8" \
  -d '{"action":"accounts","studentId":"stu_abc123","nickname":"꽃집사장님","accounts":[{"platform":"naver_blog","name":"블로그1","topic":"원두·카페 일상","tone":"친근한 존댓말","publishTime":"오전 7:30","dailyLimit":1,"chromeProfile":"Default"},{"platform":"naver_blog","name":"블로그2","topic":"","tone":"","publishTime":"오전 7:30","dailyLimit":1,"chromeProfile":"Profile Blog2"}],"consent":true}'
```

- 응답: `{"ok":true,"data":{"studentId":"stu_abc123","count":2,"accounts":[...],"updatedAt":"..."}}`
- 해당 `studentId`의 기존 행을 새 목록으로 교체합니다. (최대 10계정 · `platform`은 `naver_blog|youtube|instagram|threads`, `dailyLimit`은 1~10) `consent:true`만 저장합니다.

### GET

| 요청 | 설명 |
|---|---|
| `?action=summary` | 코칭 보드용 전체 집계 (`students[]` · v1.4 `peer`·`peerSummary`) |
| `?action=queue` | 대기 요청 (기본 `status=queued`, 오래된 순). `status=processing` / `status=all` / `status=queued,processing`, `limit=1~100` 지원 |
| `?action=status&requestId=req_...` | 개별 요청 상태 (학생 앱 폴링) |
| `?action=peerMatches&studentId=stu_...&nickname=...` | (v1.4) 동의 기반 기브앤테이크 랜덤 매칭 최대 5건 (`peers` 탭 → 본인 계정·계정명·최근 7일 완료 동료 제외). `matches[]`·`poolSize`·`ownExcluded`·`recentExcluded` 반환 |
| `?action=accounts&studentId=stu_...` | (v1.4) 저장된 다계정 설정 조회 |
| `?action=ping` | 연결 확인 (`version: v1.4`) |
| `&callback=함수명` | GET JSONP 응답 (`함수명({...});`). Apps Script GET CORS가 막힐 때 admin.html이 자동으로 사용 |

---

## 5. 사무실 PC 워커 연결 예시

사무실 PC(`JEONYOUNGWOO-FU`, Python 3.12.8, FFmpeg 9.1)에서:

```powershell
py -m pip install edge-tts
py worker\compose_clip.py --video inputs\silent_9x16.mp4 --text-file inputs\script.txt --out outputs\clip_01.mp4
```

큐에서 받아 처리하는 흐름 (워커 루프를 붙일 때):

1. `GET WEB_APP_URL?action=queue&status=queued&limit=5` → 가장 오래된 요청의 `requestId`, `story`(대본) 확인
2. `POST update_status` `{ "requestId": "...", "status": "processing" }`
3. `compose_clip.py`로 무음 9:16 MP4 + `story` → 음성 합성·길이 맞춤·`loudnorm=I=-16` → 완성 MP4
4. MP4를 공개 주소(또는 드라이브 공유 링크 등)에 올리고 `POST update_status` `{ "requestId": "...", "status": "done", "mp4Url": "...", "caption": "...", "videoDurationSec": 42.7 }`
5. 실패 시 `{ "requestId": "...", "status": "error", "workerNote": "오류 사유" }`

> `compose_clip.py` 옵션·요구사항은 파일 상단 docstring 참고. FFmpeg가 PATH에 없으면 `--ffmpeg C:\ffmpeg\bin\ffmpeg.exe --ffprobe C:\ffmpeg\bin\ffprobe.exe`로 지정합니다.

---

## 6. 개인정보·보안 메모

- 기존 v1.0/v1.1/v1.2 시트에 `outputType`·`sourceTypes`·`industry`·`keyword`·`bridgeLine`·`voiceClipName`·`aiDisclosureChecked` 컬럼이 없으면 `ensureSheet_`가 머리글을 오른쪽 끝에 자동으로 덧붙여 호환됩니다. (v1.2 20열 시트 → v1.3 23열, 기존 열 순서·기존 행 보존) 빈칸은 `outputType` → `video_first`, `sourceTypes` → `[]`, `industry`/`keyword`/`bridgeLine`/`voiceClipName` → `""`, `aiDisclosureChecked` → `false`로 해석합니다.
- 수집 항목은 **닉네임·기기 ID·주제·대본·플랫폼·모드·대가성 문구 체크·출력 갈래(`outputType`)·소재 소스(`sourceTypes`·`industry`·`keyword`)·브리징 1줄(`bridgeLine`)·내 목소리 파일명(`voiceClipName`)·AI 활용 표기 확인(`aiDisclosureChecked`)·발행 시각**뿐입니다. 실명·전화번호·비밀번호·계정 로그인 정보·음성 파일 내용은 받지 않습니다. 앱 입력창에도 "실명·전화번호·민감정보는 적지 마세요" 안내가 있습니다. 대본(`story`)은 제작 큐를 통해 워커에 전달되므로, 대본에도 민감정보를 적지 않도록 안내해 주세요.
- (v1.4) 동료 소통은 `peers`(운영 작성 글)·`peer_completions`(완료한 동료 `peerId`·실제 다듬은 `commentText`·날짜)만 저장합니다. 다계정 설정 `accounts`에는 계정 이름·주제·말투·발행 시간대·일일 상한·PC 크롬 프로필만 저장하며 비밀번호·로그인 정보는 받지 않습니다. 세 탭 모두 `consent:true`인 기록만 저장하고, `requests`·`logs` 탭의 열 구조·헤더는 v1.3 그대로입니다.
- **본인 명의 계정끼리 상호 품앗이·공감 금지** — `peerMatches`는 요청자 본인 계정(`블로그1·블로그2·블로그3` + `accounts` 계정 이름)과 `ownerStudentId`가 같은 글을 자동 제외합니다.
- 공유 동의는 **체크박스 옵트인**이며, 해제하면 이후 기록은 서버로 전송되지 않습니다. (이미 전송된 기록은 시트에 남아 있으니 필요하면 시트에서 삭제)
- `mode=affiliate`(브랜드 커넥트·제휴 모드)에서는 **공정위 대가성 문구 자동 삽입 체크** 여부를 `disclosureAuto`로 함께 저장합니다. 문구 삽입 자체(콘텐츠 생성)는 워커·피클 몫이고, 이 백엔드는 그 체크값을 기록·전달합니다.
- `apoco211/content-studio`는 공개 저장소이고 GitHub Pages 주소도 공개입니다. 따라서 `endpoint` URL을 아는 사람은 누구나 호출할 수 있습니다. **수강생 닉네임 외의 개인정보는 적지 않도록** 안내해 주세요.
- 더 좁은 접근 제어가 필요하면 다음 단계로 ① 비공개 배포(Cloudflare Pages 등) ② Apps Script Script Property 기반 PIN/토큰 검증을 추가할 수 있습니다. (v1 MVP에는 넣지 않았습니다)

---

## 7. 문제 해결

| 증상 | 확인 |
|---|---|
| `서버에 연결하지 못했어요` / admin 연결 실패 | 배포 액세스가 **모든 사용자**인지, URL이 `/exec`인지 확인. `새 배포`를 다시 만들면 URL이 바뀌므로 config도 갱신 |
| `no_consent` | 학생 앱에서 "발행 현황 코칭 보드 공유에 동의합니다" 체크 후 저장 |
| 시트에 값이 안 쌓임 | 시트의 탭 이름이 `requests` / `logs`인지 확인. 첫 요청 때 자동 생성되며, 이미 빈 탭이 있으면 그 탭을 사용 |
| 권한 오류 화면 | Apps Script `배포` → `배포 관리`에서 액세스 권한을 `모든 사용자`로 수정 후 새 버전 배포 |
| `action=summary`는 되는데 admin.html이 안 됨 | HTML 상단 `CLIP_STUDIO_CONFIG.endpoint`에 URL을 넣었는지 확인 (비어 있으면 샘플 데이터 모드) |
| 집계 날짜가 이상함 | 모든 주간 계산은 `Asia/Seoul`(한국 시간) 월요일 시작 기준 |
| ⑤ 동료 소통이 늘 데모 5건만 보임 | `endpoint`가 비어 있거나 공유 동의가 꺼져 있으면 데모 데이터로 동작합니다. 서버 매칭은 `peers` 탭에 글을 5건 이상 채워야 자동으로 쓰입니다 |
| ⑤ 매칭에 본인 글이 나옴 | `peers` 탭의 `ownerStudentId`를 본인 `studentId`로 적거나 `accountLabel`을 본인 계정 이름(`블로그1·블로그2·블로그3`)으로 적으면 자동 제외됩니다 |
| `peerMatches`가 빈 배열 | `peers` 탭이 비어 있거나 모두 `active=FALSE`·본인 계정으로 제외된 경우입니다 |
