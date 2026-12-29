/**
 * ═══════════════════════════════════════════════════════════════════════════
 * shorts-bench PC 렌더 중계 — Google Apps Script 웹 앱 (선택 · 권장)
 * ═══════════════════════════════════════════════════════════════════════════
 * 공개 페이지(shorts-bench.html)에는 어떤 비밀 값도 넣지 않습니다.
 * 사무실 PC 브릿지의 마스터 토큰은 이 스크립트의 [스크립트 속성]에만 보관하고,
 * 브라우저는 이 중계(/exec)에 렌더 주문만 보냅니다.
 *
 * ■ 준비 (1회)
 *   1) https://script.google.com → 새 프로젝트 → 이 파일 내용을 Code.gs 에 붙여넣기
 *   2) 프로젝트 설정 → 스크립트 속성에 두 개 추가
 *        BRIDGE_URL   = https://jeonyoungwoo-funnalbook.tailf7c186.ts.net
 *        BRIDGE_TOKEN = (사무실 PC C:\pickle-bridge\token.txt 값 — 마스터 토큰)
 *   3) 배포 → 새 배포 → 유형: 웹 앱 / 실행 계정: 나 / 액세스: 모든 사용자 → 배포
 *   4) 나온 /exec URL 을 shorts-bench.html ④ 탭 [PC 렌더 연결 설정] →
 *      연결 방식 "중계 — Google Apps Script /exec" 에 붙여넣고 저장
 *
 * ■ 흐름
 *   브라우저 --POST text/plain--> 이 중계 --POST JSON Bearer--> PC /render-shorts
 *   브라우저 <--GET /render-status, /render-result (jobId+jobKey 일회성 키)--> PC
 *   (상태·결과는 PC 브릿지가 CORS 로 직접 응답합니다 — 중계는 주문 접수만 합니다.)
 *
 * ■ API
 *   POST { action:"submit", job:{script, category, title, topic, voice, bgm, resolution, model} }
 *        → { ok:true, jobId, jobKey, statusUrl, resultUrl, bridge }
 *   GET  ?action=ping  → { ok:true, service:"shorts-render-relay" }
 *   GET  ?action=bgm   → { ok:true, manifest:{...} }   (선택 · BGM 목록 확인)
 * ═══════════════════════════════════════════════════════════════════════════
 */

function _props_() { return PropertiesService.getScriptProperties(); }

function _json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) return _json_({ ok: false, error: 'empty body' });
    var body = JSON.parse(e.postData.contents);
    if (body.action !== 'submit') return _json_({ ok: false, error: 'unknown action' });
    var job = body.job || {};
    if (!job.script || !String(job.script).trim()) return _json_({ ok: false, error: 'script required' });
    if (String(job.script).length > 1500) return _json_({ ok: false, error: 'script too long (max 1500)' });

    var props = _props_();
    var url = String(props.getProperty('BRIDGE_URL') || '').replace(/\/+$/, '');
    var token = String(props.getProperty('BRIDGE_TOKEN') || '');
    if (!url || !token) return _json_({ ok: false, error: 'relay not configured (BRIDGE_URL / BRIDGE_TOKEN)' });

    var res = UrlFetchApp.fetch(url + '/render-shorts', {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + token },
      payload: JSON.stringify(job),
      muteHttpExceptions: true
    });
    var code = res.getResponseCode();
    var text = res.getContentText();
    if (code !== 200) return _json_({ ok: false, error: 'bridge ' + code, detail: String(text).slice(0, 300) });
    var out = JSON.parse(text);
    out.bridge = url;
    return _json_(out);
  } catch (err) {
    return _json_({ ok: false, error: String(err) });
  }
}

function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    var action = String(p.action || '');
    if (action === 'ping') return _json_({ ok: true, service: 'shorts-render-relay' });
    if (action === 'bgm') {
      var props = _props_();
      var url = String(props.getProperty('BRIDGE_URL') || '').replace(/\/+$/, '');
      var token = String(props.getProperty('BRIDGE_TOKEN') || '');
      if (!url || !token) return _json_({ ok: false, error: 'relay not configured' });
      var res = UrlFetchApp.fetch(url + '/render-bgm', {
        method: 'get',
        headers: { Authorization: 'Bearer ' + token },
        muteHttpExceptions: true
      });
      return _json_({ ok: res.getResponseCode() === 200, manifest: res.getResponseCode() === 200 ? JSON.parse(res.getContentText()) : null });
    }
    return _json_({ ok: false, error: 'use POST action=submit' });
  } catch (err) {
    return _json_({ ok: false, error: String(err) });
  }
}
