# shorts-bench ④ 0원 렌더 — 사무실 PC 실전 연결 (2026-12-29)

`shorts-bench.html` ④ **0원 렌더** 탭이 이제 시연용 데모 MP4 대신 **사무실 PC에서 실제로 렌더한 MP4**를 받아 재생합니다.

```
[shorts-bench.html (GitHub Pages · 공개)]
        │  ① POST /render-shorts  (렌더 키 Bearer 또는 GAS 중계)
        ▼
[사무실 PC 브릿지 v2.3  https://jeonyoungwoo-funnalbook.tailf7c186.ts.net]
   POST /render-shorts   → job 폴더 생성 + render_shorts.py 백그라운드 실행
   GET  /render-status   → 진행률·단계·BGM 선택·덕킹 실측 (jobId + jobKey 일회성 키)
   GET  /render-result   → MP4 스트리밍 (Range 206 지원 · iOS 재생용)
   GET  /render-bgm      → BGM 목록/매니페스트
        ▼
[render_shorts.py]  (C:\Users\pc\pcb-work\zero_cost_pipeline\)
   1. bgm_match.py       쇼츠 분위기 → BGM 카테고리 자동 매칭 (5종)
   2. edge-tts           ko-KR-HyunsuMultilingualNeural 음성 합성 (또는 업로드한 내 목소리)
   3. voice_pip_compose  무음 정리·loudnorm → faster-whisper 자막 → 원형 PiP → 자막 번인
   4. FFmpeg sidechaincompress  BGM 을 목소리로 덕킹 믹스 (말할 때 ≈ -11 dB)
   5. ffprobe + EBU R128 + 덕킹 실측 → status.json / result.mp4
```

## 보안

- **마스터 브릿지 토큰은 공개 페이지·GitHub에 절대 넣지 않습니다.**
- 브릿지에 **렌더 전용 키** `C:\pickle-bridge\render-key.txt` 를 따로 두었습니다(v2.3). 이 키는
  `/render-shorts`, `/render-bgm` 만 허용하고 `/exec`(PowerShell 실행)는 못 씁니다.
- 페이지의 렌더 키는 **사용자 브라우저 localStorage 에만** 저장됩니다. 소스를 봐도 키가 없습니다.
- 결과 주소는 `jobId + jobKey`(128bit 난수) 일회성 키 — 다른 사람은 추측 불가. 브릿지 응답은 `/render-*` 경로만 CORS 허용.
- 권장(운영): `backend/render-relay.gs` 를 Apps Script 웹 앱으로 배포해 마스터 토큰을 스크립트 속성에만 두고,
  페이지는 [연결 방식: 중계] + /exec URL 만 사용. (렌더 키도 페이지에 넣지 않음)
- 요청 상한: 대본 1,500자 · 본문 6MB · 동시 대기 4건 · job 폴더 `C:\pickle-bridge\render-jobs\<id>\`.

## BGM — 저작권 0원 5개 카테고리

`C:\Users\pc\pcb-work\zero_cost_pipeline\bgm\<category>\<track>.wav` (전곡 numpy 직접 합성 · CC0 · 48kHz 스테레오 40초)

| 카테고리 | 이름 | 쓰임 | 합성 트랙 (2곡) |
|---|---|---|---|
| `calm` | 잔잔 | 힐링·일상·수면 | Warm Pad · Slow Keys |
| `bright` | 밝음 | 쇼핑·리뷰·꿀템 | Sunny Pluck · Bubble Marimba |
| `tension` | 텐션 | 스포츠·도전·반전 | Night Pulse · Final Surge |
| `emotional` | 감성 | 연애·사연·감동 | Piano Tale · String Swell |
| `info` | 정보·설명 | AI·부업·강의·설명 | Lo-fi Study · Clean Kalimba |

- 다시 만들기: `python bgm_generate.py --out-dir <bgm폴더>` (10곡 21초)
- **YouTube 오디오 보관함 곡 채우기**: `출처 표기 불필요` 필터의 곡을 Windows용으로 다운로드해
  같은 카테고리 폴더에 넣고 `manifest.json` 의 `tracks` 에 항목을 추가하면 자동으로 후보에 들어갑니다
  (곡 수가 늘면 jobId 해시로 골고루 선택). 로그인 세션이 없는 PC에서는 대신 합성 트랙으로 동작.
- **자동 매칭 규칙** (`bgm_match.py` · 페이지의 미리보기와 동일)
  - 카테고리 기본값: `ai→info`, `shopping→bright`, `sports→tension`, `love→emotional`
  - 제목·주제·키워드·대본의 분위기 키워드마다 +3점(예: `홈트·다이어트→tension`, `꿀템·리뷰→bright`, `감동·사연→emotional`, `힐링·카페→calm`, `AI·팁·방법→info`)
  - 동점이면 카테고리 기본값 → `info`
- **덕킹**: `sidechaincompress=threshold=0.05:ratio=12:attack=15:release=350` · BGM `volume=0.38` · 최종 `alimiter 0.97`
  실측(50ms 창): 목소리 구간 BGM 평균 **-11.3 ~ -11.6 dB**, 무음 구간은 ~0 dB 로 복귀.

## 설정 (한 번)

1. ④ 탭 → **PC 렌더 연결 설정** → 연결 방식 `직접 연결`
2. PC 브릿지 주소: `https://jeonyoungwoo-funnalbook.tailf7c186.ts.net`
3. 렌더 키: 사무실 PC `C:\pickle-bridge\render-key.txt` 값 (마스터 토큰 아님)
4. [저장] → [연결 확인] → `연결 OK · BGM 10곡`

스트립트 원본: `work/tools/shorts_render/` (render_shorts.py · bgm_match.py · bgm_generate.py · pc-bridge.v2.3.ps1)

## 영상 포맷 토글 · 자연촬영 프롬프트 (2026-12-29 추가)

- ② 구조 분석 · ④ 0원 렌더 상단의 `[📱 숏폼 9:16]` / `[🖥️ 롱폼 16:9]` 토글로 전환합니다(기본 숏폼 · 새로고침해도 숏폼).
  - **숏폼**: 기존 4단 구조(후크 → 전개 → 반전·핵심 → CTA) + PC 실전 렌더 그대로.
  - **롱폼**: 오프닝 → 문제 → 핵심 3단계 → 요약·CTA 구조·대본·16:9 자연촬영 프롬프트까지 지원. ④의 PC 렌더는 아직 숏폼 9:16만 지원하므로 버튼을 비활성으로 두고 `현재 PC 실전 렌더는 숏폼 9:16 지원 중 (롱폼 16:9는 프롬프트·대본 생성 지원, 렌더 추후 확장)` 안내를 표시합니다(가짜 롱폼 렌더 없음).
- `prompts/shorts-natural-rules.json` — AI 티 제거 4팁 규칙(① 구체적 실제 촬영 환경 ② 카메라 위치 고정 ③ 초 단위 동작 지시 ④ 현장 소리 + 첫 컷만 먼저 생성·검수)을 한 파일에서 관리합니다. 앱이 `fetch('./prompts/shorts-natural-rules.json')`로 읽어 ②의 **자연촬영 프롬프트(복사 버튼)** 박스를 자동으로 채우고, 파일을 못 읽으면 HTML 내장 기본값으로 폴백합니다. 포맷·주제를 바꾸면 즉시 갱신됩니다.
- 원본 규칙 메모: `work/refs/shorts-muse-natural-prompt-rules.md` (일상Ai 유튜브 `4CBtk1vSgOo`)

## 뮤즈 실사 컷 포함 요청 (2026-12-29 추가)

④ 탭의 `[PC 0원 영상 제작 시작]` 바로 아래 **`[🎬 뮤즈 실사 컷 포함 요청]`** 보조 버튼을 누르면 현재 상태를 하나로 묶어 요청을 담습니다.

- 담기는 내용: `format`(숏폼/롱폼) · `topic` · `natPrompt`(②의 4팁 자연촬영 프롬프트) · `script`(대본 뼈대) · `bgmCategory` · `voiceMode` · `createdAt` · `requestId` · `status: "대기 중"`
- **`localStorage` `sb_muse_queue_v1`**(최근 20건 · 최신순)에 즉시 저장 → 상태 배지 `대기 중`
- 요약 요청 텍스트를 **클립보드에 자동 복사** — AI 비서 채팅에 그대로 붙여넣어 알려 주면 즉시 착수
- **시트 큐 직통(기본 내장)** — 「뮤즈-영상-요청-큐」 Google Sheet의 Apps Script 웹 앱 `/exec` 주소가 `MUSE_WH_DEFAULT`로 들어 있어, 설정 없이 버튼만 누르면 `POST` 로 `{action:"muse_request", request:{…}, text:"…"}` (Content-Type: `text/plain;charset=utf-8`) 가 시트로 전송되어 **1행이 추가**됩니다.
  - 시트: https://docs.google.com/spreadsheets/d/1YoK5Vi7iBRJTUvRBIR74EQYbqICYcTwzwuR4yH550V0/edit (비공개 · 행 추가만)
  - 설정에서 **다른 URL로 덮어쓰기** 가능(`localStorage` `sb_muse_webhook_url`). 칸을 **비우고 저장**하면 시트 전송을 끕니다(로컬 저장 + 복사만). `지우기`는 내장 기본값으로 되돌립니다.
- **정직 표시**: 응답이 HTTP 200 + `{"ok":true}` 일 때만 **`시트 큐 접수 완료 · 시트 N행`**(같은 requestId면 `이미 접수된 요청`), 실패면 `시트 전송 실패 — 로컬 저장됨 (이유)`, 웹훅을 끄면 `로컬 저장만 (시트 웹훅 끔)`. 요청 텍스트는 여전히 클립보드에 자동 복사됩니다.
- 버튼 아래 상태 박스: 접수 전 `요청 접수됨 (#ID) · AI 비서에게 알려 주면 바로 진행` → 시트 접수 후 `시트 큐 접수 완료 (#ID) · AI 비서에게 알려 주면 바로 진행` + 복사·시트 결과 한 줄
- 하단 접이식 **내 뮤즈 요청 내역**(건수 배지) — 항목별 `확인`(상세 펼치기) · `재복사` · `삭제`
- 숏폼·롱폼 포맷 모두에서 동작하며, PC 렌더 버튼 상태(비활성 포함)와 무관하게 요청을 담습니다.
- ①의 기존 `🔴 직접 촬영` 배지는 **`🟡 뮤즈 작업` 노란 태그**로 바뀌었습니다(기존 `🟡 구조만`은 연한 앰버, `뮤즈 작업`은 진한 노랑으로 구분). 해당 항목은 ④에서 PC 직통 렌더 버튼이 비활성화되고 `뮤즈 실사 컷 요청으로 진행` 안내 아래 `[🎬 뮤즈 실사 컷 포함 요청]` 버튼이 강조되며, 진짜 먹방·발색·실물 증거는 직접 촬영 권장 한 줄만 상세에 유지합니다.
