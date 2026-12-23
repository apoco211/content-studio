/**
 * ═══════════════════════════════════════════════════════════════════════════
 * 콘텐츠 스튜디오 v1.3 (clip-studio) — Google Sheet + Apps Script 0원 백엔드
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * ■ 구조 (전부 무료)
 *   index.html / admin.html (GitHub Pages)
 *        ⇅  POST(fetch, text/plain) · GET(fetch 또는 JSONP callback)
 *   이 파일 (Apps Script 웹 앱, /exec)
 *        ⇅
 *   Google Sheet 탭 2개 (자동 생성)
 *     · requests : 제작 요청 큐
 *     · logs     : 발행 로그
 *
 * ■ API 요약
 *   GET  ?action=summary                       → 수강생별 이번 주/누적 발행·마지막 발행일·3일 미발행 여부
 *   GET  ?action=queue&status=queued&limit=20  → 대기 요청 조회 (FIFO, 오래된 순)
 *   GET  ?action=status&requestId=req_...      → 개별 제작 요청 상태 (학생 앱 폴링용)
 *   GET  ?action=ping                          → 연결 확인
 *   GET  &callback=함수명                      → JSONP 응답도 지원 (Apps Script GET CORS 우회)
 *   POST { action:"enqueue", studentId, nickname, topic, story, platforms, mode, disclosureAuto, outputType,
 *          sourceTypes:["industry","hot_issue"], industry, keyword, bridgeLine, voiceClipName, aiDisclosureChecked, consent }
 *        mode: "marketing" | "affiliate" (기본 "marketing"), disclosureAuto: true/false
 *        outputType: "text_first" (글 먼저) | "video_first" (바로 영상, 기본값 · 기존 행 빈칸도 video_first)
 *        sourceTypes(선택): 선택한 전략 소스 배열 — industry | hot_issue | hq_strategy (없어도 오류 없음)
 *        industry · keyword(선택): ① 소재의 ‘내 업종’ 입력값 (없으면 빈칸, 없어도 오류 없음)
 *        bridgeLine(선택, v1.3): 핫이슈 ↔ 내 사진 브리징 1줄 (최대 200자, 없으면 빈칸)
 *        voiceClipName(선택, v1.3): 내 목소리 10초 파일명 (최대 200자, 없으면 빈칸 = 사무실 PC Edge TTS 자동 폴백)
 *        aiDisclosureChecked(선택, v1.3): 네이버 AI 생성/보조 활용 표기 확인 체크 (true/false, 없으면 false)
 *   POST { action:"log_publish", logId, studentId, nickname, topic, requestId, platforms, mode, disclosureAuto, outputType, consent }
 *   POST { action:"update_status", requestId, status, mp4Url, caption, videoDurationSec, workerNote }
 *
 * ■ 원칙
 *   · consent(공유 동의)가 true인 데이터만 저장·집계합니다. (동의 안 하면 브라우저 로컬에만 기록)
 *   · 저장 항목: 닉네임·studentId·주제·대본·플랫폼·발행 시각뿐. 실명·전화번호·비밀번호는 받지 않습니다.
 *   · 시트 이름(requests/logs)은 바꾸지 마세요. (바꾸려면 CLIP_CONFIG도 함께 수정)
 *   · 기존 v1.0/v1.1/v1.2 시트 호환: 없는 헤더(outputType·sourceTypes·industry·keyword·bridgeLine·voiceClipName·aiDisclosureChecked)는 ensureSheet_가 오른쪽 끝에 자동으로 추가합니다.
 *   · 배포: 확장 프로그램 → Apps Script → 배포 → 새 배포 → 웹 앱
 *           실행 계정 "나" / 액세스 "모든 사용자" → /exec URL 복사
 *           → index.html·admin.html 상단 CLIP_STUDIO_CONFIG.endpoint에 붙여넣기
 * ═══════════════════════════════════════════════════════════════════════════
 */

var CLIP_CONFIG = {
  REQUESTS_SHEET: 'requests',
  LOGS_SHEET: 'logs',
  TZ: 'Asia/Seoul',
  STALE_DAYS: 3,
  MAX_STORY: 5000
};

var REQUEST_HEADERS = [
  'requestId', 'createdAt', 'updatedAt', 'studentId', 'nickname', 'topic', 'story',
  'platforms', 'mode', 'disclosureAuto', 'outputType', 'consent', 'status', 'mp4Url', 'caption', 'videoDurationSec', 'workerNote',
  'sourceTypes', 'industry', 'keyword',
  'bridgeLine', 'voiceClipName', 'aiDisclosureChecked'
];

var LOG_HEADERS = [
  'logId', 'timestamp', 'dateKey', 'studentId', 'nickname', 'topic', 'requestId', 'platforms',
  'mode', 'disclosureAuto', 'outputType', 'consent'
];

var VALID_STATUSES = ['queued', 'processing', 'done', 'error', 'published'];

/* ═══════════════════════════════════════════════════════════════════════════
   1. 진입점 (doGet / doPost)
   ═══════════════════════════════════════════════════════════════════════════ */

function doGet(e) {
  var p = (e && e.parameter) || {};
  var callback = sanitizeCallback_(p.callback);
  try {
    var action = cleanStr_(p.action, 40);
    var out;
    if (action === 'summary') out = handleSummary_();
    else if (action === 'queue') out = handleQueue_(p);
    else if (action === 'status') out = handleStatus_(p);
    else if (action === 'ping') out = { ok: true, data: { service: 'content-studio-backend', version: 'v1.3', time: new Date().toISOString() } };
    else out = { ok: false, code: 'unknown_action', message: '지원하지 않는 action 입니다.' };
    return jsonOut_(out, callback);
  } catch (err) {
    return jsonOut_({ ok: false, code: 'server_error', message: String((err && err.message) || err) }, callback);
  }
}

function doPost(e) {
  var p = (e && e.parameter) || {};
  var callback = sanitizeCallback_(p.callback);
  try {
    var body = parsePayload_(e);
    if (!body) return jsonOut_({ ok: false, code: 'bad_request', message: 'JSON 본문을 읽지 못했어요.' }, callback);
    var action = cleanStr_(body.action, 40);
    var out;
    if (action === 'enqueue') out = handleEnqueue_(body);
    else if (action === 'log_publish') out = handleLogPublish_(body);
    else if (action === 'update_status') out = handleUpdateStatus_(body);
    else out = { ok: false, code: 'unknown_action', message: '지원하지 않는 action 입니다.' };
    return jsonOut_(out, callback);
  } catch (err) {
    return jsonOut_({ ok: false, code: 'server_error', message: String((err && err.message) || err) }, callback);
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   2. POST 처리
   ═══════════════════════════════════════════════════════════════════════════ */

/** 제작 요청 큐에 넣기 */
function handleEnqueue_(body) {
  if (!isTrue_(body.consent)) {
    return { ok: false, code: 'no_consent', message: '코칭 보드 공유에 동의한 경우에만 제작 요청을 접수합니다.' };
  }
  var nickname = cleanStr_(body.nickname, 40);
  var topic = cleanStr_(body.topic, 200);
  var story = cleanStr_(body.story, CLIP_CONFIG.MAX_STORY);
  var studentId = cleanStr_(body.studentId, 80);
  var platforms = normalizePlatforms_(body.platforms);
  var mode = normalizeMode_(body.mode);
  var disclosureAuto = (mode === 'affiliate') && isTrue_(body.disclosureAuto);
  var outputType = normalizeOutputType_(body.outputType);
  var sourceTypes = normalizeSourceTypes_(body.sourceTypes);
  var industry = cleanStr_(body.industry, 80);
  var keyword = cleanStr_(body.keyword, 80);
  var bridgeLine = cleanStr_(body.bridgeLine, 200);
  var voiceClipName = cleanStr_(body.voiceClipName, 200);
  var aiDisclosureChecked = isTrue_(body.aiDisclosureChecked);
  if (!nickname) return { ok: false, code: 'missing_nickname', message: '닉네임이 필요합니다.' };
  if (!topic) return { ok: false, code: 'missing_topic', message: '주제(topic)가 필요합니다.' };
  if (!studentId) studentId = 'stu_' + Utilities.getUuid().replace(/-/g, '').slice(0, 10);

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheets = ensureSheets_();
    var iso = new Date().toISOString();
    var requestId = makeId_('req');
    appendObj_(sheets.requests, {
      requestId: requestId,
      createdAt: iso,
      updatedAt: iso,
      studentId: studentId,
      nickname: nickname,
      topic: topic,
      story: story,
      platforms: platforms.join(','),
      mode: mode,
      disclosureAuto: disclosureAuto,
      outputType: outputType,
      consent: true,
      status: 'queued',
      mp4Url: '',
      caption: '',
      videoDurationSec: '',
      workerNote: '',
      sourceTypes: sourceTypes.join(','),
      industry: industry,
      keyword: keyword,
      bridgeLine: bridgeLine,
      voiceClipName: voiceClipName,
      aiDisclosureChecked: aiDisclosureChecked
    });
    return { ok: true, data: { requestId: requestId, status: 'queued', mode: mode, disclosureAuto: disclosureAuto, outputType: outputType, sourceTypes: sourceTypes, industry: industry, keyword: keyword, bridgeLine: bridgeLine, voiceClipName: voiceClipName, aiDisclosureChecked: aiDisclosureChecked, createdAt: iso } };
  } finally {
    lock.releaseLock();
  }
}

/** 발행 로그 추가 (logId 기준 중복 방지) */
function handleLogPublish_(body) {
  if (!isTrue_(body.consent)) {
    return { ok: false, code: 'no_consent', message: '코칭 보드 공유에 동의한 경우에만 발행 기록을 저장합니다.' };
  }
  var nickname = cleanStr_(body.nickname, 40);
  var studentId = cleanStr_(body.studentId, 80);
  if (!nickname) return { ok: false, code: 'missing_nickname', message: '닉네임이 필요합니다.' };
  if (!studentId) studentId = 'stu_' + Utilities.getUuid().replace(/-/g, '').slice(0, 10);
  var topic = cleanStr_(body.topic, 200);
  var requestId = cleanStr_(body.requestId, 100);
  var platforms = normalizePlatforms_(body.platforms);
  var mode = normalizeMode_(body.mode);
  var disclosureAuto = (mode === 'affiliate') && isTrue_(body.disclosureAuto);
  var outputType = normalizeOutputType_(body.outputType);
  var logId = cleanStr_(body.logId, 100) || makeId_('log');

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheets = ensureSheets_();
    var existing = findRowByValue_(sheets.logs, 'logId', logId);
    if (existing) {
      var eo = existing.obj;
      return {
        ok: true,
        data: {
          logId: logId,
          dateKey: dateKeyOf_(eo.dateKey, eo.timestamp),
          timestamp: timeStr_(eo.timestamp),
          outputType: normalizeOutputType_(eo.outputType),
          duplicate: true
        }
      };
    }
    var now = new Date();
    var iso = now.toISOString();
    var dateKey = Utilities.formatDate(now, CLIP_CONFIG.TZ, 'yyyy-MM-dd');
    appendObj_(sheets.logs, {
      logId: logId,
      timestamp: iso,
      dateKey: dateKey,
      studentId: studentId,
      nickname: nickname,
      topic: topic,
      requestId: requestId,
      platforms: platforms.join(','),
      mode: mode,
      disclosureAuto: disclosureAuto,
      outputType: outputType,
      consent: true
    });
    return { ok: true, data: { logId: logId, dateKey: dateKey, timestamp: iso, outputType: outputType } };
  } finally {
    lock.releaseLock();
  }
}

/** PC/피클 워커가 상태·mp4Url·caption 업데이트 */
function handleUpdateStatus_(body) {
  var requestId = cleanStr_(body.requestId, 100);
  if (!requestId) return { ok: false, code: 'missing_request_id', message: 'requestId가 필요합니다.' };
  var has = function (k) { return Object.prototype.hasOwnProperty.call(body, k); };
  var status = has('status') ? cleanStr_(body.status, 20) : '';
  if (status && VALID_STATUSES.indexOf(status) === -1) {
    return { ok: false, code: 'bad_status', message: 'status는 ' + VALID_STATUSES.join(', ') + ' 중 하나여야 합니다.' };
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheets = ensureSheets_();
    var found = findRowByValue_(sheets.requests, 'requestId', requestId);
    if (!found) return { ok: false, code: 'not_found', message: '해당 requestId의 제작 요청이 없습니다.' };

    var patch = { updatedAt: new Date().toISOString() };
    if (status) patch.status = status;
    if (has('mp4Url')) patch.mp4Url = cleanStr_(body.mp4Url, 1000);
    if (has('caption')) patch.caption = cleanStr_(body.caption, 4000);
    if (has('videoDurationSec')) {
      var dur = body.videoDurationSec;
      patch.videoDurationSec = (dur === '' || dur === null || dur === undefined) ? '' : (Number(dur) || 0);
    }
    if (has('workerNote')) patch.workerNote = cleanStr_(body.workerNote, 500);

    updateObj_(sheets.requests, found.rowNumber, found.headers, patch);
    var updated = findRowByValue_(sheets.requests, 'requestId', requestId);
    var obj = updated ? updated.obj : mergeObj_(found.obj, patch);
    return { ok: true, data: { request: requestToJson_(obj) } };
  } finally {
    lock.releaseLock();
  }
}

/* ═══════════════════════════════════════════════════════════════════════════
   3. GET 처리
   ═══════════════════════════════════════════════════════════════════════════ */

/** 코칭 보드 집계: 전체 + 모드별(마케팅 / 브랜드 커넥트·제휴) 수강생 현황 */
function handleSummary_() {
  var sheets = ensureSheets_();
  var now = new Date();
  var today = Utilities.formatDate(now, CLIP_CONFIG.TZ, 'yyyy-MM-dd');
  var weekStart = getWeekStartKey_(today);
  var map = {};

  function blankMode_() {
    return { active: false, thisWeek: 0, total: 0, lastPublishDate: '', lastPublishAt: '' };
  }
  function ensureStudent_(studentId, nickname) {
    var id = cleanStr_(studentId, 80) || ('nick_' + nickname);
    if (!map[id]) {
      map[id] = {
        studentId: id, nickname: '', thisWeek: 0, total: 0, lastPublishDate: '', lastPublishAt: '',
        modes: { marketing: blankMode_(), affiliate: blankMode_() }
      };
    }
    if (nickname) map[id].nickname = nickname;
    return map[id];
  }

  // 1) 발행 로그 집계
  var logSheet = sheets.logs;
  var logLast = logSheet.getLastRow();
  if (logLast >= 2) {
    var lh = getHeaders_(logSheet);
    var lvals = logSheet.getRange(2, 1, logLast - 1, lh.length).getValues();
    for (var i = 0; i < lvals.length; i++) {
      var lo = rowObj_(lh, lvals[i]);
      if (!isTrue_(lo.consent)) continue;
      var lname = cleanStr_(lo.nickname, 40);
      var lsid = cleanStr_(lo.studentId, 80);
      if (!lsid && !lname) continue;
      var st = ensureStudent_(lsid, lname);
      if (lname) st.nickname = lname;
      var dk = dateKeyOf_(lo.dateKey, lo.timestamp);
      var ts = timeStr_(lo.timestamp);
      var inWeek = !!(dk && dk >= weekStart && dk <= today);

      // 전체 합계
      st.total += 1;
      if (inWeek) st.thisWeek += 1;
      if (dk && (!st.lastPublishDate || dk > st.lastPublishDate || (dk === st.lastPublishDate && ts > st.lastPublishAt))) {
        st.lastPublishDate = dk;
        st.lastPublishAt = ts;
      }

      // 모드별 합계
      var mkey = normalizeMode_(lo.mode);
      var bm = st.modes[mkey];
      bm.active = true;
      bm.total += 1;
      if (inWeek) bm.thisWeek += 1;
      if (dk && (!bm.lastPublishDate || dk > bm.lastPublishDate || (dk === bm.lastPublishDate && ts > bm.lastPublishAt))) {
        bm.lastPublishDate = dk;
        bm.lastPublishAt = ts;
      }
    }
  }

  // 2) 제작 요청만 있고 아직 발행하지 않은 수강생도 보드에 표시 (모드 활동 포함)
  var reqSheet = sheets.requests;
  var reqLast = reqSheet.getLastRow();
  if (reqLast >= 2) {
    var rh = getHeaders_(reqSheet);
    var rvals = reqSheet.getRange(2, 1, reqLast - 1, rh.length).getValues();
    for (var j = 0; j < rvals.length; j++) {
      var ro = rowObj_(rh, rvals[j]);
      if (!isTrue_(ro.consent)) continue;
      var rname = cleanStr_(ro.nickname, 40);
      var rsid = cleanStr_(ro.studentId, 80);
      if (!rsid && !rname) continue;
      var st2 = ensureStudent_(rsid, rname);
      if (rname) st2.nickname = rname;
      var rmkey = normalizeMode_(ro.mode);
      st2.modes[rmkey].active = true;
    }
  }

  function modeStat_(bm) {
    if (!bm.active) {
      return { active: false, thisWeek: 0, total: 0, lastPublishDate: '', lastPublishAt: '', daysSinceLast: null, stale: false, warning: '' };
    }
    var daysSince = null, stale = true, warning = '';
    if (bm.lastPublishDate) {
      daysSince = diffDaysKey_(bm.lastPublishDate, today);
      stale = daysSince >= CLIP_CONFIG.STALE_DAYS;
      warning = stale ? (daysSince + '일 미발행') : '';
    } else {
      warning = '발행 기록 없음';
    }
    return {
      active: true,
      thisWeek: bm.thisWeek,
      total: bm.total,
      lastPublishDate: bm.lastPublishDate || '',
      lastPublishAt: bm.lastPublishAt || '',
      daysSinceLast: daysSince,
      stale: stale,
      warning: warning
    };
  }

  var out = [];
  var modeSummary = {
    marketing: { students: 0, thisWeek: 0, stale: 0 },
    affiliate: { students: 0, thisWeek: 0, stale: 0 }
  };
  Object.keys(map).forEach(function (id) {
    var s = map[id];
    var daysSince = null, stale = true, warning = '';
    if (s.lastPublishDate) {
      daysSince = diffDaysKey_(s.lastPublishDate, today);
      stale = daysSince >= CLIP_CONFIG.STALE_DAYS;
      warning = stale ? (daysSince + '일 미발행') : '';
    } else {
      warning = '발행 기록 없음';
    }
    var mm = modeStat_(s.modes.marketing);
    var am = modeStat_(s.modes.affiliate);
    ['marketing', 'affiliate'].forEach(function (mk) {
      var ms = mk === 'marketing' ? mm : am;
      if (!ms.active) return;
      modeSummary[mk].students += 1;
      modeSummary[mk].thisWeek += ms.thisWeek;
      if (ms.stale) modeSummary[mk].stale += 1;
    });
    out.push({
      studentId: s.studentId,
      nickname: s.nickname || '닉네임 없음',
      thisWeek: s.thisWeek,
      total: s.total,
      lastPublishDate: s.lastPublishDate || '',
      lastPublishAt: s.lastPublishAt || '',
      daysSinceLast: daysSince,
      stale: stale,
      warning: warning,
      byMode: { marketing: mm, affiliate: am }
    });
  });

  // 경고 대상 먼저 → 오래 멈춘 순 → 이번 주 적은 순
  out.sort(function (a, b) {
    if (a.stale !== b.stale) return a.stale ? -1 : 1;
    var ad = a.daysSinceLast === null ? 9999 : a.daysSinceLast;
    var bd = b.daysSinceLast === null ? 9999 : b.daysSinceLast;
    if (ad !== bd) { return a.stale ? (bd - ad) : (ad - bd); }
    if (a.thisWeek !== b.thisWeek) return a.thisWeek - b.thisWeek;
    return String(a.nickname).localeCompare(String(b.nickname));
  });

  return {
    ok: true,
    data: {
      generatedAt: now.toISOString(),
      today: today,
      weekStart: weekStart,
      staleDays: CLIP_CONFIG.STALE_DAYS,
      timezone: CLIP_CONFIG.TZ,
      count: out.length,
      modeSummary: modeSummary,
      students: out
    }
  };
}

/** 대기 요청 조회: 기본 queued, 오래된 순(FIFO) */
function handleQueue_(p) {
  var status = cleanStr_(p.status, 60) || 'queued';
  var limit = parseInt(p.limit, 10);
  if (!isFinite(limit) || limit <= 0) limit = 20;
  if (limit > 100) limit = 100;

  var sheets = ensureSheets_();
  var sh = sheets.requests;
  var last = sh.getLastRow();
  var matched = [];
  if (last >= 2) {
    var h = getHeaders_(sh);
    var vals = sh.getRange(2, 1, last - 1, h.length).getValues();
    var wanted = null;
    if (status !== 'all') {
      wanted = status.split(',').map(function (s) { return s.trim(); }).filter(function (s) { return !!s; });
    }
    for (var i = 0; i < vals.length; i++) {
      var o = rowObj_(h, vals[i]);
      if (!isTrue_(o.consent)) continue;
      var req = requestToJson_(o);
      if (wanted && wanted.indexOf(req.status) === -1) continue;
      matched.push(req);
    }
  }
  matched.sort(function (a, b) { return String(a.createdAt).localeCompare(String(b.createdAt)); });
  var items = matched.slice(0, limit);
  return {
    ok: true,
    data: {
      status: status,
      count: matched.length,
      returned: items.length,
      generatedAt: new Date().toISOString(),
      requests: items
    }
  };
}

/** 개별 요청 상태 (학생 앱 t3 폴링용) */
function handleStatus_(p) {
  var requestId = cleanStr_(p.requestId, 100);
  if (!requestId) return { ok: false, code: 'missing_request_id', message: 'requestId가 필요합니다.' };
  var sheets = ensureSheets_();
  var found = findRowByValue_(sheets.requests, 'requestId', requestId);
  if (!found || !isTrue_(found.obj.consent)) {
    return { ok: false, code: 'not_found', message: '해당 제작 요청을 찾을 수 없어요.' };
  }
  return { ok: true, data: { request: requestToJson_(found.obj) } };
}

/* ═══════════════════════════════════════════════════════════════════════════
   4. 시트 준비 · 공통 도우미
   ═══════════════════════════════════════════════════════════════════════════ */

function getSpreadsheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('스프레드시트에 연결된 Apps Script여야 합니다. (시트 → 확장 프로그램 → Apps Script)');
  return ss;
}

function ensureSheets_() {
  var ss = getSpreadsheet_();
  return {
    ss: ss,
    requests: ensureSheet_(ss, CLIP_CONFIG.REQUESTS_SHEET, REQUEST_HEADERS),
    logs: ensureSheet_(ss, CLIP_CONFIG.LOGS_SHEET, LOG_HEADERS)
  };
}

function ensureSheet_(ss, name, headers) {
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]);
    styleHeader_(sh, headers.length);
    return sh;
  }
  // 헤더가 일부 비어 있으면 기존 데이터를 건드리지 않고 오른쪽 끝에 빠진 헤더만 보충
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var firstRow = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  var existing = firstRow.map(function (v) { return String(v || '').trim(); });
  var missing = [];
  for (var i = 0; i < headers.length; i++) {
    if (existing.indexOf(headers[i]) === -1) missing.push(headers[i]);
  }
  if (missing.length) {
    sh.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]);
    styleHeader_(sh, lastCol + missing.length);
  }
  return sh;
}

function styleHeader_(sh, width) {
  var r = sh.getRange(1, 1, 1, width);
  r.setFontWeight('bold');
  r.setBackground('#e2e8f0');
  r.setFontColor('#0f172a');
  sh.setFrozenRows(1);
}

function getHeaders_(sh) {
  var lastCol = sh.getLastColumn();
  if (lastCol < 1) return [];
  var row = sh.getRange(1, 1, 1, lastCol).getValues()[0];
  var out = [];
  for (var i = 0; i < row.length; i++) out.push(String(row[i] || '').trim());
  return out;
}

function col_(headers, name) {
  for (var i = 0; i < headers.length; i++) {
    if (headers[i] === name) return i + 1;
  }
  return -1;
}

function rowObj_(headers, row) {
  var obj = {};
  for (var i = 0; i < headers.length; i++) {
    if (headers[i]) obj[headers[i]] = row[i] !== undefined ? row[i] : '';
  }
  return obj;
}

function appendObj_(sh, obj) {
  var headers = getHeaders_(sh);
  var row = headers.map(function (h) {
    return (h && obj[h] !== undefined && obj[h] !== null) ? obj[h] : '';
  });
  sh.appendRow(row);
}

function updateObj_(sh, rowNumber, headers, patch) {
  Object.keys(patch).forEach(function (k) {
    var c = col_(headers, k);
    if (c >= 1) sh.getRange(rowNumber, c).setValue(patch[k]);
  });
}

function findRowByValue_(sh, colName, value) {
  var headers = getHeaders_(sh);
  var c = col_(headers, colName);
  if (c < 1) return null;
  var last = sh.getLastRow();
  if (last < 2) return null;
  var vals = sh.getRange(2, 1, last - 1, headers.length).getValues();
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][c - 1]) === String(value)) {
      return { rowNumber: i + 2, headers: headers, obj: rowObj_(headers, vals[i]) };
    }
  }
  return null;
}

function mergeObj_(base, patch) {
  var out = {};
  Object.keys(base || {}).forEach(function (k) { out[k] = base[k]; });
  Object.keys(patch || {}).forEach(function (k) { out[k] = patch[k]; });
  return out;
}

function requestToJson_(obj) {
  var dur = obj.videoDurationSec;
  return {
    requestId: cleanStr_(obj.requestId, 100),
    createdAt: timeStr_(obj.createdAt),
    updatedAt: timeStr_(obj.updatedAt),
    studentId: cleanStr_(obj.studentId, 80),
    nickname: cleanStr_(obj.nickname, 40),
    topic: cleanStr_(obj.topic, 200),
    story: cleanStr_(obj.story, CLIP_CONFIG.MAX_STORY),
    platforms: platformsFromCell_(obj.platforms),
    mode: normalizeMode_(obj.mode),
    disclosureAuto: isTrue_(obj.disclosureAuto),
    outputType: normalizeOutputType_(obj.outputType),
    sourceTypes: normalizeSourceTypes_(obj.sourceTypes),
    industry: cleanStr_(obj.industry, 80),
    keyword: cleanStr_(obj.keyword, 80),
    bridgeLine: cleanStr_(obj.bridgeLine, 200),
    voiceClipName: cleanStr_(obj.voiceClipName, 200),
    aiDisclosureChecked: isTrue_(obj.aiDisclosureChecked),
    consent: isTrue_(obj.consent),
    status: cleanStr_(obj.status, 20) || 'queued',
    mp4Url: cleanStr_(obj.mp4Url, 1000),
    caption: cleanStr_(obj.caption, 4000),
    videoDurationSec: (dur === '' || dur === null || dur === undefined || !isFinite(Number(dur))) ? null : Number(dur),
    workerNote: cleanStr_(obj.workerNote, 500)
  };
}

function normalizePlatforms_(val) {
  var arr;
  if (val === null || val === undefined) arr = [];
  else if (Object.prototype.toString.call(val) === '[object Array]') arr = val;
  else arr = String(val).split(',');
  var out = [];
  for (var i = 0; i < arr.length; i++) {
    var s = String(arr[i] === null || arr[i] === undefined ? '' : arr[i]).replace(/[,\r\n]/g, ' ').trim();
    if (s.length > 40) s = s.slice(0, 40);
    if (s && out.indexOf(s) === -1) out.push(s);
  }
  return out.slice(0, 10);
}

function platformsFromCell_(cell) {
  return normalizePlatforms_(cell);
}

function normalizeMode_(v) {
  var s = cleanStr_(v, 20).toLowerCase();
  return s === 'affiliate' ? 'affiliate' : 'marketing';
}

/** v1.1 갈래: text_first(글 먼저) | video_first(바로 영상). 빈칸(기존 v1.0 행)은 video_first로 본다. */
function normalizeOutputType_(v) {
  var s = cleanStr_(v, 20).toLowerCase();
  return s === 'text_first' ? 'text_first' : 'video_first';
}

/** v1.2 소재 소스 3종: industry | hot_issue | hq_strategy. 배열/쉼표 문자열 모두 허용, 모르는 값은 무시. */
var VALID_SOURCE_TYPES = ['industry', 'hot_issue', 'hq_strategy'];
function normalizeSourceTypes_(val) {
  var arr;
  if (val === null || val === undefined || val === '') arr = [];
  else if (Object.prototype.toString.call(val) === '[object Array]') arr = val;
  else arr = String(val).split(',');
  var found = [];
  for (var i = 0; i < arr.length; i++) {
    var s = String(arr[i] === null || arr[i] === undefined ? '' : arr[i]).trim().toLowerCase();
    if (VALID_SOURCE_TYPES.indexOf(s) !== -1 && found.indexOf(s) === -1) found.push(s);
  }
  var out = [];
  for (var k = 0; k < VALID_SOURCE_TYPES.length; k++) {
    if (found.indexOf(VALID_SOURCE_TYPES[k]) !== -1) out.push(VALID_SOURCE_TYPES[k]);
  }
  return out;
}

function cleanStr_(v, max) {
  var s = (v === null || v === undefined) ? '' : String(v);
  s = s.replace(/\r\n/g, '\n').trim();
  if (max && s.length > max) s = s.slice(0, max);
  return s;
}

function isTrue_(v) {
  if (v === true) return true;
  var s = String(v === null || v === undefined ? '' : v).trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'y' || s === 'yes';
}

function timeStr_(v) {
  if (v instanceof Date) return v.toISOString();
  return String(v === null || v === undefined ? '' : v);
}

function dateKeyOf_(dateKey, timestamp) {
  var dk = cleanStr_(dateKey, 20);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dk)) return dk;
  var t = timestamp instanceof Date ? timestamp : new Date(timestamp);
  if (!isNaN(t.getTime())) return Utilities.formatDate(t, CLIP_CONFIG.TZ, 'yyyy-MM-dd');
  return '';
}

function pad2_(n) { return (n < 10 ? '0' : '') + n; }

function getWeekStartKey_(todayKey) {
  var p = todayKey.split('-');
  var d = new Date(Date.UTC(Number(p[0]), Number(p[1]) - 1, Number(p[2])));
  var offset = (d.getUTCDay() + 6) % 7; // 월요일 시작
  d.setUTCDate(d.getUTCDate() - offset);
  return d.getUTCFullYear() + '-' + pad2_(d.getUTCMonth() + 1) + '-' + pad2_(d.getUTCDate());
}

function diffDaysKey_(fromKey, toKey) {
  var a = fromKey.split('-').map(Number), b = toKey.split('-').map(Number);
  var ta = Date.UTC(a[0], a[1] - 1, a[2]);
  var tb = Date.UTC(b[0], b[1] - 1, b[2]);
  return Math.max(0, Math.round((tb - ta) / 86400000));
}

function makeId_(prefix) {
  return prefix + '_' + Utilities.formatDate(new Date(), CLIP_CONFIG.TZ, 'yyyyMMdd-HHmmss') + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 6);
}

function sanitizeCallback_(cb) {
  cb = String(cb || '').trim();
  if (/^[A-Za-z_$][0-9A-Za-z_$]*$/.test(cb)) return cb;
  return '';
}

function jsonOut_(obj, callback) {
  var json = JSON.stringify(obj);
  if (callback) {
    return ContentService.createTextOutput(callback + '(' + json + ');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function parsePayload_(e) {
  try {
    if (e && e.postData && e.postData.contents) {
      var parsed = JSON.parse(e.postData.contents);
      if (parsed && typeof parsed === 'object') return parsed;
    }
    if (e && e.parameter) {
      var o = {};
      var any = false;
      for (var k in e.parameter) {
        if (Object.prototype.hasOwnProperty.call(e.parameter, k)) { o[k] = e.parameter[k]; any = true; }
      }
      if (any) return o;
    }
  } catch (err) { /* null 반환 */ }
  return null;
}
