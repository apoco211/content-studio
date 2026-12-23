# 콘텐츠 스튜디오 (content-studio) — v1.4 ⑤ 동료 소통(기브앤테이크 5건 매칭) · 플랫폼별 다계정 설정 (v1.3 기능 유지)

소상공인 사장님이 오늘의 소재 하나로 **블로그 장문 원고 + 인스타 카드뉴스**를 먼저 뽑거나, **5단 대본 + 9:16 MP4 클립**을 바로 뽑을 수 있는 수강생용 PWA입니다. 로그인 확장·자동 게시 없이, **0원 구조(Google Sheet + Apps Script Web App)**로 제작 요청 큐와 발행 현황을 기록합니다. v1.4에서 **⑤ 동료 소통(동의 기반 기브앤테이크 랜덤 5건 매칭)** 탭과 **플랫폼별 다계정 설정**이 추가됐습니다.

- **학생 앱**: `index.html` → https://apoco211.github.io/content-studio/
- **코칭 보드(대표님·박팀장님)**: `admin.html` → https://apoco211.github.io/content-studio/admin.html
- **0원 백엔드**: `backend/Code.gs` + 5분 세팅 가이드 `backend/README.md`
- **합성 워커(사무실 PC)**: `worker/compose_clip.py` (edge-tts + FFmpeg 9.1)
- 저장소·URL(`apoco211.github.io/content-studio/`) 기준이며, `apoco211/clip-studio`(v1.3)는 그대로 유지합니다.

## v1.4에서 달라진 점

1. **`⑤ 동료 소통` 탭 추가 (기존 `①~④` 100% 보존)**
   - 상단 `동료 소통(기브앤테이크) 참여에 동의합니다` 체크박스(`#peer-consent-cb`, 기본 체크) — **동의한 수강생끼리만** 매칭됩니다. 체크를 풀면 매칭 카드가 숨겨지고 다시 체크하면 이어집니다.
   - **동의 기반 기브앤테이크 랜덤 5건 매칭** — 데모 데이터 `PEER_DEMO_POOL`(12곳) 내장. **본인 계정 `블로그1·블로그2·블로그3`(+내 계정 설정에 추가한 계정 이름) 자동 제외 · 최근 7일 동안 매칭된 동료 중복 제외** 안내를 상단에 표시합니다. (`clip_studio_peer_history_v1`에 날짜별 매칭 id 보관)
   - 각 카드: 동료 닉네임·업종·글 제목 · **`[글 열어 보기 →]`** 링크(`target="_blank" rel="noopener noreferrer"`) · **수정 가능한 AI 댓글 초안 입력칸**(`textarea.peer-draft`, 복붙 대신 `1줄은 내 말로 다듬어 주세요` 안내) · **`[📋 초안 복사]`** 버튼 · **`[등록 완료]`** 체크박스.
   - 상단 진행 바 **`오늘 소통 X/5`** — `5/5` 완료 시 **`✓ 내일 매칭 풀 자동 등록!`**(+ 초록 완료 배너), 미달 시 **`내일 자동 휴식 (다시 5개 채우면 복귀)`** 상태 문구. 체크 해제하면 바로 X/5로 돌아갑니다.
   - 오늘 매칭·초안·완료 상태는 `localStorage` 키 `clip_studio_peer_v1`에 저장(날짜가 바뀌면 새로 뽑음). 상단 안전선 문구 **`본인 명의 계정끼리 상호 품앗이·공감 금지`** 항상 표시.
   - 서버 연결(`endpoint` + 공유 동의) 시 `GET ?action=peerMatches` 로 매칭 후보를 받아오고(5건 이상일 때 사용, 아니면 데모 데이터), 완료 체크 시 `POST peerComplete`로 오늘 완료 목록을 동기화합니다.
2. **플랫폼별 다계정 설정 (기본 1계정 초간단 · 펼침 확장)**
   - 헤더 우측 **`⚙ 계정`** 버튼(또는 ⑤의 `⚙ 내 계정 설정`)을 누르면 **모달**이 열립니다. 기본 상태는 **`블로그1 / Default` 1계정**의 한 줄 요약만 보이고, `편집`을 누를 때만 상세 입력칸이 펼쳐집니다.
   - **`+ 내 계정 추가`** 버튼 → 새 계정 폼: 플랫폼(**네이버 블로그 / 유튜브 브랜드채널 / 인스타그램 / 스레드**), 계정 이름, **주제 · 말투 · 발행 시간대 · 일일 상한 · PC 크롬 프로필** (datalist `Default` / `Profile Blog2` / `Profile Blog3` + 블로그 프리셋 버튼 `블로그1·Default`, `블로그2·Profile Blog2`, `블로그3·Profile Blog3`).
   - 저장 시 `localStorage` 키 `clip_studio_accounts_v1`에 보관, 수정·삭제 가능(최소 1계정 유지). 서버 연결 시 `POST accounts`로 수강생별 목록을 교체 저장합니다.
   - 모달 상단·⑤ 상단에 안전선 문구 **`본인 명의 계정끼리 상호 품앗이·공감 금지`** 필수 표시.
3. **사소한 버그 수정** — `④` 탭 `AI 생성/보조 활용 표기 완료` 설명 줄의 선행 마침표(`. AI 이미지 대체…`) 제거.
4. **백엔드 최소 확장**: `peerMatches` 조회 · `peerComplete` 기록 · `accounts` 저장 핸들러 추가. 새 탭 3개(`peers` · `peer_completions` · `accounts`)만 추가하며 **기존 v1.3 `requests` 23열 · `logs` 12열은 그대로**입니다. `summary` 응답에 수강생별 `peer` 요약·`peerSummary` 추가, `ping` `v1.4`.
5. **버전 표기 `v1.4` 동기화** — `index.html` · `admin.html`(`🤝 동료 소통 5/5` 요약 1칸 추가) · `backend/Code.gs`(`ping`) · `README.md` · `backend/README.md`. `Pretendard` · `strategies.json` · `CLIP_STUDIO_CONFIG` · `①~④` 흐름·모드 스위치·발행 패널은 그대로입니다.

## v1.3에서 달라진 점

1. **② 내 이야기 — 핫이슈 ↔ 내 사진 브리징 1줄**
   - `① 소재`에서 고른 소재(핫이슈 포함)와 `② 내 이야기`의 **내 실제 사진(또는 10초 영상)** · 짧은 메모를 자연스럽게 이어 주는 **1줄 브리징 문구**(`#bridge-line`) 입력칸 + **✨ 자동 제안** 버튼 + 클라이언트 데모 프리뷰가 추가됐습니다.
   - `내 실제 가게 사진 (또는 10초 영상)` 파일 선택(`accept="image/*,video/*"`) — 파일명·크기 표시, 제거 가능. 기존처럼 `photo-box`를 탭해 샘플 사진을 붙일 수도 있습니다.
   - **`🚫 사진 없음 → AI 이미지 대체`**를 고르면 **AI 이미지 대체 안내 + AI 활용 표기 안내**가 표시되고, ④의 `AI 생성/보조 활용 표기 완료` 체크를 꼭 하도록 안내합니다.
   - 브리징 1줄·사진 선택 상태는 `localStorage` 키 `clip_studio_bridge_v1`에 저장됩니다.
2. **② 내 이야기 / ③ 바로 영상 — 내 목소리 10초 업로드 (선택)**
   - `<input type="file" accept="audio/*">` 파일 선택칸 — 파일명·크기 표시, `제거` 가능.
   - 첨부하지 않으면 **`사무실 PC Edge TTS` 자동 폴백 안내**가 보이고, ③ 제작 중 화면에도 `내 목소리: 미첨부 → 사무실 PC Edge TTS 자동 폴백` 상태가 표시됩니다. 첨부하면 파일명이 ③에 표시되고 Step 3 안내가 `내 목소리 10초 + PC 브릿지 FFmpeg 9.1 합성`으로 바뀝니다.
   - `enqueue`에 `voiceClipName`(파일명만, 파일 내용 아님)이 함께 전송됩니다.
3. **④ 완성·발행 — 네이버 AI 활용 표기 확인 체크박스**
   - `AI 생성/보조 활용 표기 완료` 체크박스 (네이버 AI 활용 표기 기준 2026-06-29 강화 대응 · **발행·복사 완료 전 확인 필수** 안내).
   - 체크하지 않으면 `📋 문구 한 번에 복사` · `📋 블로그 원고 복사` · `📋 카드뉴스 문구 복사` · `🚀 발행` 버튼이 흐리게 표시되고, 눌러도 토스트 안내와 함께 막힙니다. 새 제작을 시작하면 다시 미체크로 초기화됩니다.
4. **백엔드 최소 확장**: `enqueue`에 선택 필드 `bridgeLine`(1줄, 최대 200자) · `voiceClipName`(파일명, 최대 200자) · `aiDisclosureChecked`(true/false) 추가. 기존 v1.2 `requests` 시트(20열) 오른쪽 끝에 3열이 자동으로 덧붙습니다(총 23열). 세 필드가 없는 기존 요청도 오류 없이 저장됩니다(`""`, `""`, `false`).
5. **버전 표기 `v1.3` 동기화** — `index.html` · `admin.html` · `backend/Code.gs`(`ping`) · `README.md` · `backend/README.md`. `strategies.json` · `worker/compose_clip.py` · `admin.html` 보드 기능은 변경 없음.

## v1.2에서 달라진 점

1. **`strategies.json` 신규 (중앙 소재 소스)** — 3종 전략의 소재 카드를 파일 1개로 관리합니다. 카드 필드는 `title` · `hook` · `tag` · `industryHint`.
   - `industry` — 🏪 내 업종 벤치마킹
   - `hot_issue` — 🔥 요즘 뜨는 핫이슈
   - `hq_strategy` — 🎯 본부 추천 전략: **대표님·박팀장님이 `strategies.json` 1개만 수정해 올리면 수강생 전원 화면 ①번 탭에 동시 반영**됩니다.
   - `strategies.json`을 불러오지 못하면(오프라인·파일 없음) `index.html`에 내장된 같은 내용의 기본값으로 자동 폴백합니다.
2. **`① 소재` 탭: 소재 소스 3종 다중 체크박스**
   - `☑️ 🏪 내 업종 벤치마킹` (`industry`) · `☑️ 🔥 요즘 뜨는 핫이슈` (`hot_issue`) · `☑️ 🎯 본부 추천 전략` (`hq_strategy`)
   - 1개만 선택해도, 3개 다 선택해도 됩니다. (마지막 1개는 해제되지 않음 — 최소 1개 유지)
   - `내 업종 벤치마킹`을 체크하면 `내 업종` · `핵심 키워드` 1줄 입력칸이 보이고, 입력값에 맞는 `industry` 카드가 필터링됩니다. 맞는 카드가 없으면 전체 업종 카드를 보여 줍니다.
   - 체크된 소스의 소재 카드만 라운드로빈으로 섞어 깔끔하게 표시합니다. (내부 전략 설명은 수강생 화면에 노출하지 않음)
   - 선택 상태·입력값은 `localStorage` 키 `clip_studio_sources_v1`에 저장합니다. (기존 `clip_studio_*_v1` 키 규칙 그대로)
3. **백엔드 최소 확장**: `enqueue`에 선택 필드 `sourceTypes`(예: `["industry","hot_issue"]`) · `industry` · `keyword` 추가.
   - 기존 `requests` 시트에는 `sourceTypes` · `industry` · `keyword` 헤더가 오른쪽 끝에 자동으로 덧붙습니다.
   - 세 필드가 없는 기존 v1.0/v1.1 요청도 오류 없이 그대로 동작합니다. (빈 `sourceTypes` → `[]`, 빈 `industry`/`keyword` → `""`)
4. **버전 표기 `v1.2` 동기화** — `index.html` · `admin.html` · `backend/Code.gs`(`ping`) · `README.md` · `backend/README.md`. 기존 `② 내 이야기 → ③ 제작 중 → ④ 완성·발행` · 모드 스위치·채널별 발행 패널·`admin.html` 보드 기능은 그대로입니다.

## v1.1에서 달라진 점

1. **브랜드명**: `클립 스튜디오` → **`콘텐츠 스튜디오`** (`<title>`·헤더·배너·`admin.html` 제목/헤더 통일, 버전 `v1.1`)
2. **4단계 · 가운데 2갈래 흐름**
   - **① 소재**: 오늘의 추천 소재 3개 (1탭 선택)
   - **② 내 이야기**: `마케팅 ↔ 브랜드 커넥트·제휴` 모드 스위치 + 공정위 문구 자동 체크 + 사진 1장/한마디 입력 → **`어떻게 뽑을까?` 2갈래 큰 버튼**
     - **📝 글 먼저** — 블로그 장문 원고 + 인스타 카드뉴스 초안 (④에서 `🎬 이 글로 영상도 만들기 →` 1탭 연결)
     - **🎬 바로 영상** — 5단 대본 + 9:16 MP4 + PC FFmpeg·Edge TTS 음성 합성
   - **③ 제작 중**: 고른 갈래에 맞춰 4단계 라벨이 동적으로 바뀝니다.
   - **④ 완성·발행**
     - 글 먼저: 블로그 제목·본문 미리보기 + `📋 블로그 원고 복사` + 카드뉴스 요약 + `🎬 이 글로 영상도 만들기 →`
     - 바로 영상: 기존 9:16 MP4 미리보기 + `📋 문구 한 번에 복사` + `⬇️ 완성 MP4 저장`
     - 하단 **채널별 발행 패널**(두 갈래 공통): **네이버 블로그**(안전 임시저장 · PC 브릿지) · **인스타**(카드/릴스 · 공식 API) · **유튜브 쇼츠**(공식 API 자동) · **틱톡**(공식 API · 심사 후) · **네이버 클립**(안전 수동 1탭) — 갈래에 따라 기본 체크가 자동으로 맞춰집니다.
       - 글 먼저 기본: `naver_blog`, `instagram`
       - 바로 영상 기본: `youtube_shorts`, `instagram`, `naver_clip`
3. **백엔드 최소 확장**: `enqueue`/`log_publish`에 `outputType`(`"text_first"` | `"video_first"`) 필드 추가. 기존 v1.0 시트는 `outputType` 머리글을 오른쪽 끝에 자동으로 덧붙이고, 빈칸은 `video_first`로 해석합니다.

## 동작 흐름

1. **최초 1회** 학생 앱에서 닉네임 입력 + `발행 현황 코칭 보드 공유 동의` 체크(옵트인).
   - 체크하지 않으면 서버로 아무것도 보내지 않고 이 기기(`localStorage`)에만 기록합니다.
2. **② 내 이야기 상단 모드 스위치 1탭**으로 제작 모드를 고릅니다.
   - `마케팅 모드` — 블로그·인스타·유튜브·클립 (브랜드 기둥 철학)
   - `브랜드 커넥트·제휴 모드` — 쇼핑커넥트 태그 / 쿠팡·스레드 댓글 링크 분리 + `공정위 대가성 문구 자동 삽입 체크`
   - 선택값은 `mode` (`"marketing"` | `"affiliate"`)와 `disclosureAuto` (`true` | `false`)로 요청에 함께 들어갑니다.
3. **`📝 글 먼저` / `🎬 바로 영상` 탭** → `endpoint`가 설정돼 있으면 `POST { action:"enqueue", ..., mode, disclosureAuto, outputType, sourceTypes, industry, keyword, bridgeLine, voiceClipName, aiDisclosureChecked }` 로 제작 요청을 큐(`requests`)에 넣습니다.
   - `sourceTypes`는 ① 소재에서 체크한 소스 배열(`industry` / `hot_issue` / `hq_strategy`), `industry`·`keyword`는 `내 업종 벤치마킹` 입력값입니다. (선택 필드 · 없어도 오류 없음)
   - `bridgeLine`은 ②의 브리징 1줄, `voiceClipName`은 내 목소리 10초 파일명(미첨부 시 `""` → 사무실 PC Edge TTS 자동 폴백), `aiDisclosureChecked`는 ④ AI 활용 표기 체크 상태입니다. (모두 선택 필드 · 없어도 오류 없음)
   - `endpoint`가 비어 있으면 **데모 모드**로 안내하고 로컬 저장만 합니다.
   - 글 먼저는 이 기기에서 블로그 원고·카드뉴스 초안을 바로 만들어 ④에 보여 줍니다. (제휴 모드 + 공정위 자동 체크면 대가성 문구가 원고·카드뉴스에 자동으로 들어갑니다)
4. **④ 완성·발행**에서 채널을 확인하고 발행 버튼 클릭 → `POST { action:"log_publish", ..., mode, disclosureAuto, outputType }` 로 발행 로그(`logs`)를 남기고, 오늘/누적 발행 수를 로컬에도 쌓습니다.
5. **코칭 보드(`admin.html`)** → `GET ?action=summary` 로 수강생별 이번 주 발행 수 · 누적 발행 수 · 마지막 발행일 · 3일 미발행 경고 배지를 표시합니다. (v1.0 모드별 필터 `전체 / 마케팅 / 브랜드 커넥트·제휴` 그대로 유지)
6. 사무실 PC 워커가 `GET ?action=queue` 로 요청을 받아 `worker/compose_clip.py`로 합성하고 `POST { action:"update_status", status:"done", mp4Url, caption }` 로 결과를 채웁니다.
7. **⑤ 동료 소통**에서 오늘의 동료 글 5건을 받아 AI 댓글 초안을 1줄 내 말로 다듬고 `📋 초안 복사` → 앱에서 등록 → `등록 완료` 체크 → `오늘 소통 X/5` 진행 바가 5/5가 되면 `✓ 내일 매칭 풀 자동 등록!`으로 바뀝니다.
8. **⚙ 계정**에서 플랫폼별 계정(블로그·유튜브 브랜드채널·인스타·스레드)의 주제·말투·발행 시간대·일일 상한·PC 크롬 프로필을 저장합니다. (기본 1계정 간단 보기 · `+ 내 계정 추가`로 펼침 확장)

## 설정 (한 곳)

`index.html`과 `admin.html` 상단에 있는 아래 값에 Apps Script 웹 앱 URL(`/exec`)을 넣으면 됩니다.

```html
<script>
  window.CLIP_STUDIO_CONFIG = { endpoint: "", version: "v1.4" };
</script>
```

- 비워 두면 데모/샘플 모드로 안전하게 동작합니다. (⑤ 동료 소통은 데모 매칭 데이터, 다계정 설정은 `localStorage` 저장)
- `strategies.json`은 `index.html` 옆의 같은 이름 파일을 자동으로 불러옵니다. (다른 주소를 쓰려면 `CLIP_STUDIO_CONFIG.strategiesUrl`에 지정)
- 세팅 방법은 [`backend/README.md`](backend/README.md)를 보세요.

## 파일 목록

| 경로 | 설명 |
|---|---|
| `strategies.json` | v1.2 중앙 소재 소스 — `industry` / `hot_issue` / `hq_strategy` 카드(`title`·`hook`·`tag`·`industryHint`). `hq_strategy`만 고쳐 올리면 수강생 전원 ①번 탭에 동시 반영 |
| `index.html` | 학생 앱 v1.4 — Pretendard·5탭(① 소재 ~ ⑤ 동료 소통)·멀티 플랫폼 발행 패널 유지 + ① 소재 소스 3종 다중 선택 + ② 핫이슈↔내 사진 브리징 1줄·내 목소리 10초(선택) + ④ AI 활용 표기 확인 체크 + **⑤ 동료 소통 랜덤 5건 매칭·AI 댓글 초안·오늘 소통 X/5 진행 바** + **⚙ 다계정 설정 모달** |
| `admin.html` | 대표님·박팀장님용 발행 현황 코칭 보드 (브랜드명 `콘텐츠 스튜디오`, 모드별 필터 유지 + **🤝 동료 소통 5/5 요약 1칸**) |
| `backend/Code.gs` | Google Sheet + Apps Script 0원 백엔드 (`enqueue` / `log_publish` / `update_status` / `summary` / `queue` / `status` + v1.4 `peerMatches` / `peerComplete` / `accounts`, `outputType`·`sourceTypes`·`industry`·`keyword`·`bridgeLine`·`voiceClipName`·`aiDisclosureChecked` 확장) |
| `backend/README.md` | 5분 세팅 가이드 · API 레퍼런스 · 문제 해결 |
| `worker/compose_clip.py` | 무음 9:16 MP4 + 대본 → edge-tts 음성 + FFmpeg `loudnorm=I=-16` 합성 스크립트 |

## localStorage 키

| 키 | 내용 |
|---|---|
| `clip_studio_profile_v1` | 닉네임·studentId·코칭 보드 공유 동의 |
| `clip_studio_build_v1` · `clip_studio_requests_v1` · `clip_studio_logs_v1` | 최근 제작·제작 기록·발행 로그 |
| `clip_studio_ui_v1` · `clip_studio_sources_v1` · `clip_studio_bridge_v1` | 모드 설정·소재 소스·브리징 1줄 |
| `clip_studio_peer_v1` | (v1.4) 오늘의 동료 매칭 5건·AI 댓글 초안 수정값·등록 완료·참여 동의 |
| `clip_studio_peer_history_v1` | (v1.4) 날짜별 매칭 id 기록 — 최근 7일 중복 제외용(30일 보관) |
| `clip_studio_accounts_v1` | (v1.4) 플랫폼별 다계정 설정(주제·말투·발행 시간대·일일 상한·PC 크롬 프로필) |

## 원칙

- 유료 서비스·서버 없음 (Google Sheet + Apps Script 무료 패턴).
- 외부 자동 게시·알림 없음. 네이버 클립 발행은 사람의 수동 1탭을 유지합니다.
- 공유 동의(consent)가 `true`인 닉네임·발행 기록만 서버에 저장합니다. 실명·전화번호는 수집하지 않습니다.
- **본인 명의 계정끼리 상호 품앗이·공감 금지** — ⑤ 동료 소통은 타인의 글에만 댓글을 남기며, 본인 계정(블로그1·2·3)은 매칭에서 자동 제외됩니다.
