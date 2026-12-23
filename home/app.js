/* 콘텐츠 스튜디오 v2.0 작업실 (순수 웹앱 셸)
   오늘 작업실 · 한마디 제너레이터 · 블로그/카드뉴스 초안 편집 · 따라 읽는 3문장 녹음(MediaRecorder) · 멀티 계정·설정
   외부 CDN 의존성 없음. 모든 상태는 이 브라우저 localStorage 에만 저장됩니다. */
(function () {
  'use strict';

  var LS = {
    gen: 'cs_v2_gen_v1',
    key: 'cs_v2_gemini_key_v1',
    blog: 'cs_v2_blog_v1',
    card: 'cs_v2_card_v1',
    shorts: 'cs_v2_shorts_v1',
    accounts: 'cs_v2_accounts_v1',
    recMeta: 'cs_v2_recmeta_v1'
  };
  var GEMINI_MODEL = 'gemini-2.5-flash';
  var GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/';
  var DISCLOSURE = '※ 이 글은 AI의 도움을 받아 작성·검토했습니다. 제휴·광고 링크가 포함된 경우 [공정위 고지] 수수료를 받을 수 있습니다.';
  var DEFAULT_LINES = [
    '안녕하세요, 오늘은 준비한 이야기 한 가지를 들려드릴게요.',
    '제가 가장 자신 있는 건, 직접 해 온 이 일입니다.',
    '끝까지 들어 주셔서 감사합니다.'
  ];
  var DEFAULT_SEL = { who: '동네 손님', thing: '직접 만든 실력', tone: '담백하게' };
  var CARD_ROLES = ['표지', '핵심', '포인트', 'CTA'];
  var DEFAULT_SLIDES = [
    '내 가게의 한 가지 자신 있는 것',
    '고객이 궁금해하는 것을 먼저 안내합니다',
    '상담부터 마무리까지 같은 기준으로',
    '궁금한 점은 편하게 물어보세요'
  ];
  var PLATFORMS = ['네이버 블로그', '유튜브', '인스타그램', '스레드', '틱톡'];
  var DEFAULT_ACCOUNTS = [
    { id: 'acc_blog1', name: '블로그1', platform: '네이버 블로그', topic: '대표 이야기', tone: '담백하게' },
    { id: 'acc_blog2', name: '블로그2', platform: '네이버 블로그', topic: '후기 · 사례', tone: '유쾌하게' },
    { id: 'acc_blog3', name: '블로그3', platform: '네이버 블로그', topic: '정보 · 꿀팁', tone: '전문적으로' }
  ];

  function byId(id) { return document.getElementById(id); }
  function readJSON(k, fb) {
    try {
      var s = window.localStorage.getItem(k);
      if (s === null) return fb;
      return JSON.parse(s);
    } catch (e) { return fb; }
  }
  function writeJSON(k, v) {
    try { window.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; }
  }
  function readRaw(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function writeRaw(k, v) { try { window.localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function removeRaw(k) { try { window.localStorage.removeItem(k); } catch (e) {} }

  /* ── toast · 복사 ── */
  var toastEl = byId('csToast');
  var toastTimer = null;
  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('is-show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toastEl.classList.remove('is-show'); }, 2200);
  }
  function legacyCopy(text) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      ta.style.left = '0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }
  function copyText(text) {
    if (!text) return Promise.resolve(false);
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacyCopy(text); });
      } catch (e) { return Promise.resolve(legacyCopy(text)); }
    }
    return Promise.resolve(legacyCopy(text));
  }
  function copyFeedback(btn, label) {
    if (!btn) return;
    if (btn.getAttribute('data-orig-label') === null) btn.setAttribute('data-orig-label', btn.textContent);
    var orig = btn.getAttribute('data-orig-label');
    btn.textContent = label || '복사됨 ✓';
    window.setTimeout(function () { btn.textContent = orig; }, 1600);
  }

  /* ── 웹앱 셸 내비게이션 (사이드바 · 모바일 드로어) ── */
  var VIEW_META = {
    home: { label: '🏠 오늘 작업실', doc: '오늘 작업실' },
    gen: { label: '✨ 한마디 제너레이터', doc: '한마디 제너레이터' },
    blog: { label: '📝 블로그', doc: '블로그' },
    card: { label: '🃏 카드뉴스', doc: '카드뉴스' },
    shorts: { label: '🎬 쇼츠 · 3문장 녹음', doc: '쇼츠 · 3문장 녹음' },
    settings: { label: '⚙️ 멀티 계정 · 설정', doc: '멀티 계정 · 설정' }
  };
  var sideLinks = Array.prototype.slice.call(document.querySelectorAll('.side-link[data-view]'));
  var panels = Array.prototype.slice.call(document.querySelectorAll('.view[data-panel]'));
  var viewTitleEl = byId('viewTitle');
  var sidebarEl = byId('sidebar');
  var scrimEl = byId('drawerScrim');
  var menuBtn = byId('menuBtn');
  var drawerClose = byId('drawerClose');
  var currentView = 'home';

  function openDrawer() {
    if (!sidebarEl) return;
    sidebarEl.classList.add('is-open');
    if (scrimEl) scrimEl.classList.add('is-open');
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'true');
  }
  function closeDrawer() {
    if (!sidebarEl) return;
    sidebarEl.classList.remove('is-open');
    if (scrimEl) scrimEl.classList.remove('is-open');
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
  }
  if (menuBtn) menuBtn.addEventListener('click', function () {
    if (sidebarEl && sidebarEl.classList.contains('is-open')) closeDrawer(); else openDrawer();
  });
  if (drawerClose) drawerClose.addEventListener('click', closeDrawer);
  if (scrimEl) scrimEl.addEventListener('click', closeDrawer);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });

  function showView(name, opts) {
    if (!VIEW_META[name]) name = 'home';
    currentView = name;
    sideLinks.forEach(function (b) {
      var on = b.getAttribute('data-view') === name;
      b.classList.toggle('is-active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    panels.forEach(function (p) { p.hidden = p.getAttribute('data-panel') !== name; });
    if (viewTitleEl) viewTitleEl.textContent = VIEW_META[name].label;
    document.title = '콘텐츠 스튜디오 v2.0 — ' + VIEW_META[name].doc;
    closeDrawer();
    if (name === 'home') renderDashboard();
    if (name === 'blog') renderBlogAccount();
    if (!opts || opts.scrollTop !== false) {
      window.scrollTo(0, 0);
    }
  }
  document.addEventListener('click', function (e) {
    var go = e.target.closest ? e.target.closest('[data-view]') : null;
    if (!go) return;
    if (go.disabled || go.getAttribute('aria-disabled') === 'true') return;
    var name = go.getAttribute('data-view');
    if (!name || !VIEW_META[name]) return;
    if (go.tagName === 'A') e.preventDefault();
    showView(name);
  });

  /* ── 한마디 제너레이터 ── */
  var genState = (function () {
    var s = readJSON(LS.gen, null);
    if (!s || typeof s !== 'object') {
      return { sel: { who: DEFAULT_SEL.who, thing: DEFAULT_SEL.thing, tone: DEFAULT_SEL.tone }, biz: '', outs: null, ts: 0 };
    }
    var sel = s.sel && typeof s.sel === 'object' ? s.sel : {};
    return {
      sel: {
        who: typeof sel.who === 'string' && sel.who ? sel.who : DEFAULT_SEL.who,
        thing: typeof sel.thing === 'string' && sel.thing ? sel.thing : DEFAULT_SEL.thing,
        tone: typeof sel.tone === 'string' && sel.tone ? sel.tone : DEFAULT_SEL.tone
      },
      biz: typeof s.biz === 'string' ? s.biz : '',
      outs: s.outs && typeof s.outs === 'object' ? s.outs : null,
      ts: s.ts || 0
    };
  })();

  function localOuts(st) {
    var who = st.sel.who;
    var thing = st.sel.thing;
    var tone = st.sel.tone;
    var biz = (st.biz || '').trim() || '우리 가게';
    var T = {
      '담백하게': {
        say: who + '께 한마디 — ' + biz + '이 가장 자신 있는 건 ' + thing + '입니다. 꾸미지 않고 있는 그대로 안내해 드릴게요. ' + who + '에게 꼭 필요한 것만 정직하게 챙기겠습니다.',
        blog: biz + '을 찾아주시는 ' + who + '께 늘 감사드립니다. 저희가 가장 자신 있게 하는 일은 ' + thing + '입니다. 오늘은 그 이야기를 조금 나눠 보려 합니다.',
        card: '표지 · ' + biz + ', ' + thing + ' 하나로 승부합니다\n핵심 · 꾸미지 않고 있는 그대로 안내합니다\n포인트 · 상담부터 마무리까지 같은 마음으로\nCTA · ' + who + '께 필요한 것만 정직하게 챙겨 드릴게요',
        shorts: '안녕하세요, ' + biz + '입니다. 오늘은 저희가 가장 자신 있는 ' + thing + ' 이야기를 들려드릴게요. ' + who + '께 꼭 필요한 것만 정직하게 챙겨 드릴게요.'
      },
      '따뜻하게': {
        say: who + '께 — ' + biz + '의 자신감은 ' + thing + '이에요. 처음 오셔도 편하게, 궁금한 건 하나하나 따뜻하게 챙겨 드릴게요. 문 앞에서 반갑게 맞이하겠습니다.',
        blog: biz + ' 문을 열어 주신 ' + who + '께 진심으로 감사드려요. 저희가 가장 마음 쓰는 것은 ' + thing + '입니다. 편안한 마음으로 그 이야기를 들어 주세요.',
        card: '표지 · ' + biz + '이 ' + who + '께 드리는 따뜻한 한마디\n핵심 · ' + thing + ', 하나하나 정성껏 챙깁니다\n포인트 · 처음 오셔도 편하게 맞이합니다\nCTA · 편하게 들러 주세요. 언제나 반갑게 맞이합니다',
        shorts: '안녕하세요, ' + biz + '입니다. 오늘은 저희가 가장 마음 쓰는 ' + thing + ' 이야기를 들려드릴게요. 편하게 들어 주시고, 궁금한 건 언제든 물어봐 주세요.'
      },
      '유쾌하게': {
        say: who + '께 — ' + biz + '의 자신감은 바로 ' + thing + '! 어렵게 생각 마시고 편하게 오셔서 물어보세요. 오늘 오셔도, 내일 오셔도 반갑게 맞이합니다.',
        blog: '어서 오세요, ' + who + '! 여기는 ' + biz + '입니다. 저희가 제일 자신 있는 건 다름 아닌 ' + thing + '이에요. 오늘은 이걸로 한바탕 얘기해 볼게요.',
        card: '표지 · ' + biz + '의 자신감, ' + thing + '!\n핵심 · 어렵게 생각 마시고 편하게 물어보세요\n포인트 · 오늘도 내일도 반갑게 맞이합니다\nCTA · 편하게 놀러 오세요!',
        shorts: '안녕하세요, ' + biz + '입니다! 오늘은 저희가 제일 자신 있는 ' + thing + ' 이야기를 준비했어요. 끝까지 보시고 편하게 놀러 오세요!'
      },
      '전문적으로': {
        say: who + '께 안내드립니다 — ' + biz + '의 기준은 ' + thing + '입니다. 상담부터 마무리까지 같은 기준으로 정직하게 안내드립니다.',
        blog: biz + '을 이용해 주시는 ' + who + '께 안내드립니다. 저희의 기준은 ' + thing + '입니다. 상담부터 마무리까지 같은 기준으로 정직하게 안내드리겠습니다.',
        card: '표지 · ' + biz + ', 기준이 다른 이유\n핵심 · ' + thing + ' — 상담부터 마무리까지 같은 기준\n포인트 · 꾸미지 않고 정직하게 안내\nCTA · ' + who + '께 정직하게 안내드립니다',
        shorts: '안녕하세요, ' + biz + '입니다. 오늘은 저희의 기준인 ' + thing + '에 대해 안내드리겠습니다. 상담부터 마무리까지 같은 기준으로 정직하게 안내드립니다.'
      }
    };
    return T[tone] || T['담백하게'];
  }

  var outEls = { say: byId('outSay'), blog: byId('outBlog'), card: byId('outCard'), shorts: byId('outShorts') };
  var genBiz = byId('genBiz');
  var genStatus = byId('genStatus');
  var genNote = byId('genNote');
  var genRun = byId('genRun');
  var keyInput = byId('genKeyInput');
  var keySave = byId('genKeySave');
  var keyClear = byId('genKeyClear');
  var keyStatus = byId('genKeyStatus');
  var setKeyInput = byId('setKeyInput');
  var setKeySave = byId('setKeySave');
  var setKeyClear = byId('setKeyClear');
  var setKeyStatus = byId('setKeyStatus');

  function applyOuts(o) {
    ['say', 'blog', 'card', 'shorts'].forEach(function (k) {
      if (outEls[k]) outEls[k].textContent = (o && typeof o[k] === 'string') ? o[k] : '';
    });
  }
  function currentOuts() {
    return {
      say: outEls.say ? outEls.say.textContent : '',
      blog: outEls.blog ? outEls.blog.textContent : '',
      card: outEls.card ? outEls.card.textContent : '',
      shorts: outEls.shorts ? outEls.shorts.textContent : ''
    };
  }
  function hasOuts(o) {
    return !!(o && o.say && o.blog && o.card && o.shorts);
  }
  function saveGen() {
    genState.ts = Date.now();
    writeJSON(LS.gen, genState);
  }
  function renderChips() {
    Array.prototype.slice.call(document.querySelectorAll('.gen__chips')).forEach(function (grp) {
      var key = grp.getAttribute('data-group');
      Array.prototype.slice.call(grp.querySelectorAll('.chip')).forEach(function (c) {
        var on = c.getAttribute('data-val') === genState.sel[key];
        c.classList.toggle('is-on', on);
        c.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });
  }
  Array.prototype.slice.call(document.querySelectorAll('.gen__chips')).forEach(function (grp) {
    var key = grp.getAttribute('data-group');
    grp.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.chip') : null;
      if (!b) return;
      genState.sel[key] = b.getAttribute('data-val');
      renderChips();
      var o = localOuts(genState);
      applyOuts(o);
      genState.outs = o;
      saveGen();
      setGenNote('');
      if (genStatus) genStatus.textContent = '선택 저장됨 · 내장 템플릿으로 미리 갱신 (0원)';
    });
  });
  if (genBiz) {
    genBiz.addEventListener('input', function () {
      genState.biz = genBiz.value;
      saveGen();
      if (genStatus) genStatus.textContent = '입력 저장됨 · 초안 생성 버튼을 누르면 반영';
    });
  }

  function setGenNote(text, kind) {
    if (!genNote) return;
    if (!text) { genNote.hidden = true; genNote.textContent = ''; genNote.className = 'note-warn'; return; }
    genNote.hidden = false;
    genNote.className = (kind === 'ok') ? 'note-ok' : 'note-warn';
    genNote.textContent = text;
  }
  function maskKey(k) {
    if (!k) return '';
    if (k.length <= 8) return k.slice(0, 2) + '••••';
    return k.slice(0, 4) + '••••••••' + k.slice(-4);
  }
  function renderKeyStatus() {
    var k = readRaw(LS.key) || '';
    var text = k
      ? '저장된 키: ' + maskKey(k) + ' · 이 기기에만 저장됨(localStorage). 초안 생성 시 브라우저에서 Gemini API를 직접 호출합니다.'
      : '저장된 키 없음 · 내장 템플릿(0원)으로 동작합니다.';
    if (keyStatus) keyStatus.textContent = text;
    if (setKeyStatus) setKeyStatus.textContent = text;
  }
  function saveKeyFrom(input) {
    var v = (input && input.value ? input.value : '').trim();
    if (!v) { if (input) input.focus(); toast('키를 입력하거나, 비워 두고 내장 템플릿(0원)으로 쓰세요'); return; }
    writeRaw(LS.key, v);
    if (keyInput) keyInput.value = '';
    if (setKeyInput) setKeyInput.value = '';
    renderKeyStatus();
    toast('제미나이 키를 이 기기에만 저장했습니다 (화면에는 끝 4자리만 표시)');
  }
  function clearKey() {
    removeRaw(LS.key);
    if (keyInput) keyInput.value = '';
    if (setKeyInput) setKeyInput.value = '';
    renderKeyStatus();
    toast('저장된 키를 지웠습니다. 내장 템플릿(0원)으로 동작합니다');
  }
  if (keySave) keySave.addEventListener('click', function () { saveKeyFrom(keyInput); });
  if (setKeySave) setKeySave.addEventListener('click', function () { saveKeyFrom(setKeyInput); });
  if (keyClear) keyClear.addEventListener('click', clearKey);
  if (setKeyClear) setKeyClear.addEventListener('click', clearKey);

  function buildPrompt(st) {
    var biz = (st.biz || '').trim() || '가게 이름 미입력';
    return [
      '너는 한국 소상공인의 콘텐츠 작성을 돕는 카피라이터다.',
      '아래 조건으로 초안 4종을 한국어로 만들어라.',
      '- 누구에게: ' + st.sel.who,
      '- 가장 자신 있는 것: ' + st.sel.thing,
      '- 말투: ' + st.sel.tone,
      '- 업종/가게명: ' + biz,
      '반드시 아래 키를 가진 JSON 객체 하나만 출력하라. 설명이나 마크다운 코드 펜스 없이 JSON만.',
      '{"say":"고객 한마디 2~3문장","blog":"블로그 첫 문단 2~3문장","card":"표지 · ...\\n핵심 · ...\\n포인트 · ...\\nCTA · ...","shorts":"쇼츠 오프닝 대본 정확히 3문장"}',
      'card는 줄바꿈으로 구분된 정확히 4줄(표지 ·, 핵심 ·, 포인트 ·, CTA ·)로, shorts는 정확히 3문장으로 써라.'
    ].join('\n');
  }
  function parseGemini(text) {
    if (!text) return null;
    var t = String(text).trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    var a = t.indexOf('{');
    var b = t.lastIndexOf('}');
    if (a >= 0 && b > a) t = t.slice(a, b + 1);
    var obj;
    try { obj = JSON.parse(t); } catch (e) { return null; }
    if (!obj || typeof obj !== 'object') return null;
    var out = {
      say: String(obj.say || obj['고객 한마디'] || '').trim(),
      blog: String(obj.blog || obj['블로그 첫 문단'] || '').trim(),
      card: String(obj.card || obj['카드뉴스 카피'] || '').trim(),
      shorts: String(obj.shorts || obj['쇼츠 오프닝 대본'] || '').trim()
    };
    if (!out.say || !out.blog || !out.card || !out.shorts) return null;
    return out;
  }
  function callGemini(key, st) {
    var url = GEMINI_URL + encodeURIComponent(GEMINI_MODEL) + ':generateContent?key=' + encodeURIComponent(key);
    return fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: buildPrompt(st) }] }],
        generationConfig: { temperature: 0.8, responseMimeType: 'application/json' }
      })
    }).then(function (res) {
      if (!res.ok) {
        var extra = '';
        if (res.status === 400 || res.status === 403) extra = ' · API 키를 확인해 주세요';
        else if (res.status === 429) extra = ' · 요청 한도를 넘었어요';
        throw new Error('HTTP ' + res.status + extra);
      }
      return res.json();
    }).then(function (data) {
      var cand = data && data.candidates && data.candidates[0];
      var text = cand && cand.content && cand.content.parts
        ? cand.content.parts.map(function (p) { return p.text || ''; }).join('')
        : '';
      var parsed = parseGemini(text);
      if (!parsed) throw new Error('응답을 해석하지 못했어요');
      return parsed;
    });
  }
  function runGenerate() {
    if (genRun && genRun.disabled) return;
    var key = readRaw(LS.key) || '';
    genState.biz = genBiz ? genBiz.value : genState.biz;
    if (!key) {
      var lo = localOuts(genState);
      applyOuts(lo);
      genState.outs = lo;
      saveGen();
      setGenNote('');
      if (genStatus) genStatus.textContent = '내장 템플릿으로 생성됨 · 자동 저장 (0원)';
      toast('내장 템플릿으로 4종 초안을 만들었습니다 (0원)');
      return;
    }
    if (genRun) { genRun.disabled = true; genRun.textContent = 'Gemini로 생성 중…'; }
    if (genStatus) genStatus.textContent = 'Gemini API 호출 중…';
    callGemini(key, { sel: genState.sel, biz: genState.biz }).then(function (outs) {
      applyOuts(outs);
      genState.outs = outs;
      saveGen();
      setGenNote('Gemini API로 4종 초안을 생성했습니다.', 'ok');
      if (genStatus) genStatus.textContent = 'Gemini 응답으로 생성됨 · 자동 저장';
      toast('Gemini로 4종 초안을 만들었습니다');
    }, function (err) {
      var lo = localOuts(genState);
      applyOuts(lo);
      genState.outs = lo;
      saveGen();
      var why = (err && err.message) ? err.message : '네트워크 연결 실패';
      setGenNote('AI 호출이 되지 않아 내장 템플릿으로 대신 만들었습니다. (' + why + ') 키·네트워크를 확인하거나, 키를 지우면 항상 0원 템플릿으로 동작합니다.', 'warn');
      if (genStatus) genStatus.textContent = '로컬 템플릿 폴백 · 자동 저장';
      toast('AI 호출 실패 → 내장 템플릿으로 대신 만들었습니다');
    }).then(function () {
      if (genRun) { genRun.disabled = false; genRun.textContent = '4종 초안 생성'; }
    });
  }
  if (genRun) genRun.addEventListener('click', runGenerate);
  Array.prototype.slice.call(document.querySelectorAll('[data-copy]')).forEach(function (btn) {
    btn.addEventListener('click', function () {
      var k = btn.getAttribute('data-copy');
      var txt = outEls[k] ? outEls[k].textContent : '';
      if (!txt) { toast('복사할 내용이 없습니다. 먼저 초안을 만들어 주세요'); return; }
      copyText(txt).then(function (ok) {
        if (ok) { toast('복사됨 · 바로 붙여넣으세요'); copyFeedback(btn, '복사됨 ✓'); }
        else toast('복사하지 못했습니다. 내용을 길게 눌러 직접 복사해 주세요');
      });
    });
  });

  /* ── 블로그 초안 편집기 ── */
  var blogState = (function () {
    var s = readJSON(LS.blog, null);
    if (!s || typeof s !== 'object') return { title: '', body: '', disclosure: true, accountId: '', ts: 0 };
    return {
      title: typeof s.title === 'string' ? s.title : '',
      body: typeof s.body === 'string' ? s.body : '',
      disclosure: s.disclosure !== false,
      accountId: typeof s.accountId === 'string' ? s.accountId : '',
      ts: s.ts || 0
    };
  })();
  var blogTitle = byId('blogTitle');
  var blogBody = byId('blogBody');
  var blogDisclosure = byId('blogDisclosure');
  var blogNoticePreview = byId('blogNoticePreview');
  var blogStatus = byId('blogStatus');
  var blogCopy = byId('blogCopy');
  var blogAccount = byId('blogAccount');
  var blogAccountHint = byId('blogAccountHint');

  function saveBlog() {
    blogState.ts = Date.now();
    writeJSON(LS.blog, blogState);
    if (blogStatus) blogStatus.textContent = '저장됨 · 이 브라우저에만 저장';
  }
  function renderBlogNotice() {
    if (!blogNoticePreview) return;
    var on = !!(blogDisclosure ? blogDisclosure.checked : blogState.disclosure);
    blogNoticePreview.hidden = !on;
    blogNoticePreview.textContent = on ? DISCLOSURE : '';
  }
  function renderBlog() {
    if (blogTitle) blogTitle.value = blogState.title;
    if (blogBody) blogBody.value = blogState.body;
    if (blogDisclosure) blogDisclosure.checked = blogState.disclosure !== false;
    renderBlogNotice();
  }
  function renderBlogAccount() {
    if (!blogAccount) return;
    blogAccount.innerHTML = '';
    accState.presets.forEach(function (p) {
      var o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.name + ' · ' + p.platform;
      blogAccount.appendChild(o);
    });
    if (accState.activeId) blogAccount.value = accState.activeId;
    if (!blogAccount.value && accState.presets[0]) blogAccount.value = accState.presets[0].id;
    var a = activeAccount();
    if (blogAccountHint && a) {
      blogAccountHint.textContent = '선택한 계정: ' + a.name + ' · ' + a.platform + (a.topic ? ' · 주제: ' + a.topic : '') + ' · 말투: ' + a.tone;
    }
  }
  if (blogAccount) {
    blogAccount.addEventListener('change', function () {
      var id = blogAccount.value;
      blogState.accountId = id;
      saveBlog();
      accState.activeId = id;
      saveAccounts();
      renderAccounts();
      var a = activeAccount();
      if (a) toast('블로그 계정 프리셋: ' + a.name + ' (' + a.platform + ')');
    });
  }
  function blogFullText() {
    var title = (blogTitle ? blogTitle.value : '').trim();
    var body = (blogBody ? blogBody.value : '').replace(/\s+$/, '');
    if (!title && !body) return '';
    var parts = [];
    if (title) parts.push(title);
    if (body) parts.push(body);
    if (blogDisclosure && blogDisclosure.checked) parts.push(DISCLOSURE);
    return parts.join('\n\n');
  }
  function blogTitleFromGen() {
    var biz = (genState.biz || '').trim();
    return (biz ? biz + ' — ' : '') + genState.sel.who + '께 드리는 ' + genState.sel.thing + ' 이야기';
  }
  function blogBodyFromGen() {
    var o = currentOuts();
    var biz = (genState.biz || '').trim() || '우리 가게';
    var out = [];
    if (o.blog) out.push(o.blog);
    if (o.say) out.push('“' + o.say + '”');
    if (o.shorts) out.push('▶ 쇼츠 오프닝 대본\n' + o.shorts);
    out.push('— ' + biz + ' 드림');
    return out.join('\n\n');
  }
  function applyGenToBlog(showToast) {
    if (!hasOuts(currentOuts())) {
      var lo = localOuts(genState);
      applyOuts(lo);
      genState.outs = lo;
      saveGen();
    }
    blogState.title = blogTitleFromGen();
    blogState.body = blogBodyFromGen();
    blogState.disclosure = true;
    renderBlog();
    saveBlog();
    if (showToast !== false) toast('한마디 초안을 블로그 편집기로 이어받았습니다');
  }
  if (blogTitle) blogTitle.addEventListener('input', function () { blogState.title = blogTitle.value; saveBlog(); });
  if (blogBody) blogBody.addEventListener('input', function () { blogState.body = blogBody.value; saveBlog(); });
  if (blogDisclosure) {
    blogDisclosure.addEventListener('change', function () {
      blogState.disclosure = !!blogDisclosure.checked;
      renderBlogNotice();
      saveBlog();
    });
  }
  if (blogCopy) {
    blogCopy.addEventListener('click', function () {
      var txt = blogFullText();
      if (!txt) { toast('복사할 내용이 없습니다. ‘한마디 이어받기’를 누르거나 본문을 적어 주세요'); return; }
      copyText(txt).then(function (ok) {
        if (ok) {
          toast('블로그 초안을 복사했습니다' + (blogDisclosure && blogDisclosure.checked ? ' (공정위·AI 고지 포함)' : ''));
          copyFeedback(blogCopy, '복사됨 ✓');
        } else toast('복사하지 못했습니다. 본문을 길게 눌러 직접 복사해 주세요');
      });
    });
  }
  if (byId('blogInherit')) byId('blogInherit').addEventListener('click', function () { applyGenToBlog(true); });

  /* ── 카드뉴스 슬라이드 편집기 ── */
  var cardState = (function () {
    var s = readJSON(LS.card, null);
    var slides = [];
    if (s && Array.isArray(s.slides)) {
      for (var i = 0; i < CARD_ROLES.length; i++) {
        var it = s.slides[i];
        slides.push({ role: CARD_ROLES[i], text: it && typeof it.text === 'string' ? it.text : DEFAULT_SLIDES[i] });
      }
    } else {
      for (var j = 0; j < CARD_ROLES.length; j++) slides.push({ role: CARD_ROLES[j], text: DEFAULT_SLIDES[j] });
    }
    return { slides: slides, ts: (s && s.ts) || 0 };
  })();
  var slideInputs = Array.prototype.slice.call(document.querySelectorAll('.slide-input'));
  var slidePreview = byId('slidePreview');
  var cardStatus = byId('cardStatus');
  var cardCopy = byId('cardCopy');

  function renderCardPreview() {
    if (!slidePreview) return;
    slidePreview.innerHTML = '';
    cardState.slides.forEach(function (sl, i) {
      var card = document.createElement('div');
      card.className = 'slide-card' + (i === 0 ? ' slide-card--cover' : (i === cardState.slides.length - 1 ? ' slide-card--cta' : ''));
      card.setAttribute('data-slide-card', String(i));
      var role = document.createElement('span');
      role.className = 'slide-card__role';
      role.textContent = (i + 1) + ' / ' + cardState.slides.length + ' · ' + sl.role;
      var text = document.createElement('div');
      text.className = 'slide-card__text';
      text.setAttribute('data-slide-text', String(i));
      text.textContent = sl.text || ' ';
      var num = document.createElement('span');
      num.className = 'slide-card__num';
      num.textContent = '카드뉴스 ' + (i + 1);
      card.appendChild(role);
      card.appendChild(text);
      card.appendChild(num);
      slidePreview.appendChild(card);
    });
  }
  function renderCardInputs() {
    slideInputs.forEach(function (ta, i) {
      if (cardState.slides[i]) ta.value = cardState.slides[i].text;
    });
  }
  function saveCard() {
    cardState.ts = Date.now();
    writeJSON(LS.card, cardState);
    if (cardStatus) cardStatus.textContent = '저장됨 · 이 브라우저에만 저장';
  }
  slideInputs.forEach(function (ta) {
    var idx = parseInt(ta.getAttribute('data-slide'), 10);
    ta.addEventListener('input', function () {
      if (!cardState.slides[idx]) return;
      cardState.slides[idx].text = ta.value;
      if (slidePreview) {
        var el = slidePreview.querySelector('[data-slide-text="' + idx + '"]');
        if (el) el.textContent = ta.value || ' ';
      }
      saveCard();
    });
  });
  function cardAllText() {
    var parts = [];
    cardState.slides.forEach(function (sl, i) {
      parts.push('[카드뉴스 ' + (i + 1) + '/' + cardState.slides.length + ' · ' + sl.role + ']\n' + (sl.text || '').trim());
    });
    return parts.join('\n\n');
  }
  function parseCardLines(text) {
    var lines = String(text || '').split(/\n+/).map(function (l) { return l.trim(); }).filter(Boolean);
    var out = [];
    for (var i = 0; i < CARD_ROLES.length; i++) {
      var line = lines[i] || '';
      var m = line.match(/^(?:\[|\()?\s*(표지|핵심|포인트|CTA)\s*(?:\]|\))?\s*[·:\-–—]?\s*(.*)$/i);
      out.push(m ? (m[2] || '').trim() : line);
    }
    return out;
  }
  function applyGenToCard(showToast) {
    if (!hasOuts(currentOuts())) {
      var lo = localOuts(genState);
      applyOuts(lo);
      genState.outs = lo;
      saveGen();
    }
    var texts = parseCardLines(currentOuts().card);
    for (var i = 0; i < CARD_ROLES.length; i++) {
      if (texts[i]) cardState.slides[i].text = texts[i];
    }
    renderCardInputs();
    renderCardPreview();
    saveCard();
    if (showToast !== false) toast('한마디 카드뉴스 카피를 슬라이드로 이어받았습니다');
  }
  if (cardCopy) {
    cardCopy.addEventListener('click', function () {
      var any = cardState.slides.some(function (s) { return (s.text || '').trim(); });
      if (!any) { toast('복사할 슬라이드 문구가 없습니다'); return; }
      copyText(cardAllText()).then(function (ok) {
        if (ok) { toast('카드뉴스 4장 문구를 복사했습니다'); copyFeedback(cardCopy, '복사됨 ✓'); }
        else toast('복사하지 못했습니다. 문구를 길게 눌러 직접 복사해 주세요');
      });
    });
  }
  if (byId('cardInherit')) byId('cardInherit').addEventListener('click', function () { applyGenToCard(true); });

  /* ── 쇼츠 3문장 가이드 ── */
  var shortsState = (function () {
    var s = readJSON(LS.shorts, null);
    var lines = DEFAULT_LINES.slice();
    if (s && Array.isArray(s.lines) && s.lines.length === 3) {
      lines = s.lines.map(function (x) { return typeof x === 'string' ? x : ''; });
    }
    return { lines: lines, fromGen: !!(s && s.fromGen), ts: (s && s.ts) || 0 };
  })();
  var recLinesEl = byId('recLines');
  var recLinesFrom = byId('recLinesFrom');

  function renderRecLines() {
    if (!recLinesEl) return;
    var lis = recLinesEl.querySelectorAll('li');
    for (var i = 0; i < 3; i++) {
      if (lis[i]) lis[i].textContent = shortsState.lines[i] || DEFAULT_LINES[i];
    }
    if (recLinesFrom) {
      recLinesFrom.textContent = shortsState.fromGen
        ? '한마디 제너레이터의 쇼츠 오프닝 대본 3문장을 이어받았습니다. 그대로 따라 읽어 보세요.'
        : '기본 3문장 가이드입니다. 한마디 제너레이터에서 ‘쇼츠 3문장으로 이어받기’를 누르면 내 대본으로 바뀝니다.';
    }
  }
  function splitSentences(text) {
    var t = String(text || '').replace(/\s+/g, ' ').trim();
    if (!t) return [];
    var m = t.match(/[^.!?。！？]+[.!?。！？]?/g);
    return (m || [t]).map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function toThreeLines(text) {
    var parts = splitSentences(text);
    if (parts.length >= 3) return [parts[0], parts[1], parts.slice(2).join(' ')];
    if (parts.length === 2) return [parts[0], parts[1], DEFAULT_LINES[2]];
    if (parts.length === 1) return [parts[0], DEFAULT_LINES[1], DEFAULT_LINES[2]];
    return DEFAULT_LINES.slice();
  }
  function applyGenToShorts(showToast) {
    if (!hasOuts(currentOuts())) {
      var lo = localOuts(genState);
      applyOuts(lo);
      genState.outs = lo;
      saveGen();
    }
    shortsState.lines = toThreeLines(currentOuts().shorts);
    shortsState.fromGen = true;
    shortsState.ts = Date.now();
    writeJSON(LS.shorts, shortsState);
    renderRecLines();
    if (showToast !== false) toast('쇼츠 오프닝 대본 3문장을 가이드로 이어받았습니다');
  }
  if (byId('shortsInherit')) byId('shortsInherit').addEventListener('click', function () { applyGenToShorts(true); });
  if (byId('shortsReset')) {
    byId('shortsReset').addEventListener('click', function () {
      shortsState.lines = DEFAULT_LINES.slice();
      shortsState.fromGen = false;
      shortsState.ts = Date.now();
      writeJSON(LS.shorts, shortsState);
      renderRecLines();
      toast('기본 3문장 가이드로 되돌렸습니다');
    });
  }

  Array.prototype.slice.call(document.querySelectorAll('[data-inherit]')).forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = btn.getAttribute('data-inherit');
      if (target === 'blog') { applyGenToBlog(true); showView('blog'); }
      else if (target === 'card') { applyGenToCard(true); showView('card'); }
      else if (target === 'shorts') { applyGenToShorts(true); showView('shorts'); }
    });
  });

  /* ── 따라 읽는 3문장 실제 녹음 (MediaRecorder) ── */
  var recBtn = byId('recBtn');
  var recBtnLabel = byId('recBtnLabel');
  var recMeter = byId('recMeter');
  var recMsg = byId('recMsg');
  var recResult = byId('recResult');
  var recAudio = byId('recAudio');
  var recFileInfo = byId('recFileInfo');
  var recDownload = byId('recDownload');
  var recTimer = null;
  var recAutoStop = null;
  var recStartedAt = 0;
  var recStream = null;
  var recRecorder = null;
  var recChunks = [];
  var recUrl = null;
  var recLiveMeta = null;
  var REC_MAX_SEC = 60;

  function setRecMsg(text) {
    if (!recMsg) return;
    if (!text) { recMsg.hidden = true; recMsg.textContent = ''; return; }
    recMsg.hidden = false;
    recMsg.textContent = text;
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function pickMime() {
    if (typeof window.MediaRecorder === 'undefined' || typeof window.MediaRecorder.isTypeSupported !== 'function') return '';
    var cands = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/m4a', 'audio/x-m4a'];
    for (var i = 0; i < cands.length; i++) {
      try { if (window.MediaRecorder.isTypeSupported(cands[i])) return cands[i]; } catch (e) {}
    }
    return '';
  }
  function extFromMime(mime) {
    var m = String(mime || '').toLowerCase();
    if (m.indexOf('webm') >= 0) return 'webm';
    if (m.indexOf('mp4') >= 0) return 'mp4';
    if (m.indexOf('m4a') >= 0) return 'm4a';
    if (m.indexOf('ogg') >= 0) return 'ogg';
    return 'webm';
  }
  function recSupported() {
    return !!(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function' && typeof window.MediaRecorder !== 'undefined');
  }
  function stopTracks() {
    if (recStream && recStream.getTracks) {
      try { recStream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); } catch (e) {}
    }
    recStream = null;
  }
  function setRecUI(state) {
    if (!recBtn) return;
    recBtn.setAttribute('data-state', state);
    recBtn.classList.toggle('is-rec', state === 'recording');
    recBtn.classList.toggle('is-done', state === 'done');
    recBtn.setAttribute('aria-pressed', state === 'recording' ? 'true' : 'false');
    if (recBtnLabel) recBtnLabel.textContent = state === 'recording' ? '녹음 정지' : (state === 'done' ? '다시 녹음' : '녹음 시작');
  }
  function tickRecMeter() {
    if (!recMeter) return;
    var sec = Math.floor((Date.now() - recStartedAt) / 1000);
    recMeter.textContent = '● 00:' + pad2(sec) + ' — 3문장을 따라 읽어 보세요 · 다시 누르면 정지';
  }
  function resetRecResult() {
    recLiveMeta = null;
    if (recUrl) { try { URL.revokeObjectURL(recUrl); } catch (e) {} recUrl = null; }
    if (recResult) recResult.hidden = true;
    if (recAudio) {
      try { recAudio.pause(); } catch (e) {}
      recAudio.removeAttribute('src');
      try { recAudio.load(); } catch (e) {}
    }
    if (recDownload) recDownload.setAttribute('href', '#');
  }
  function startRec() {
    setRecMsg('');
    if (window.isSecureContext === false) {
      setRecMsg('지금 주소는 HTTPS가 아니라 브라우저가 마이크를 막습니다. https:// 주소(또는 localhost)에서 다시 열어 주세요.');
      if (recMeter) recMeter.textContent = 'HTTPS(또는 localhost)에서 녹음할 수 있습니다';
      return;
    }
    if (!recSupported()) {
      setRecMsg('이 브라우저는 웹 녹음(MediaRecorder)을 지원하지 않습니다. 최신 크롬·사파리·엣지에서 열어 주세요.');
      if (recMeter) recMeter.textContent = '이 브라우저에서는 녹음을 지원하지 않습니다';
      return;
    }
    resetRecResult();
    if (recBtn) recBtn.disabled = true;
    if (recMeter) recMeter.textContent = '마이크 권한을 기다리는 중…';
    navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
      recStream = stream;
      recChunks = [];
      var mime = pickMime();
      try {
        recRecorder = mime ? new window.MediaRecorder(stream, { mimeType: mime }) : new window.MediaRecorder(stream);
      } catch (e1) {
        try { recRecorder = new window.MediaRecorder(stream); } catch (e2) {
          stopTracks();
          if (recBtn) recBtn.disabled = false;
          setRecMsg('녹음기를 시작하지 못했습니다. (' + (e2 && e2.message ? e2.message : '지원 안 함') + ')');
          return;
        }
      }
      recRecorder.ondataavailable = function (ev) { if (ev && ev.data && ev.data.size > 0) recChunks.push(ev.data); };
      recRecorder.onerror = function () { setRecMsg('녹음 중 오류가 났습니다. 다시 시도해 주세요.'); };
      recRecorder.onstop = onRecStop;
      recStartedAt = Date.now();
      try { recRecorder.start(); } catch (e3) {
        stopTracks();
        if (recBtn) recBtn.disabled = false;
        setRecMsg('녹음을 시작하지 못했습니다. 다시 시도해 주세요.');
        return;
      }
      setRecUI('recording');
      tickRecMeter();
      recTimer = window.setInterval(tickRecMeter, 500);
      recAutoStop = window.setTimeout(function () {
        if (recRecorder && recRecorder.state === 'recording') {
          try { recRecorder.stop(); } catch (e) {}
        }
      }, REC_MAX_SEC * 1000);
      if (recBtn) recBtn.disabled = false;
    }).catch(function (err) {
      if (recBtn) recBtn.disabled = false;
      var name = err && err.name ? err.name : '';
      var msg;
      if (name === 'NotAllowedError' || name === 'SecurityError' || name === 'PermissionDeniedError') msg = '마이크 권한이 거부되었습니다. 주소창의 사이트 설정에서 마이크를 ‘허용’으로 바꾼 뒤 다시 눌러 주세요.';
      else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') msg = '마이크를 찾지 못했습니다. 마이크가 연결되어 있는지 확인해 주세요.';
      else if (name === 'NotReadableError' || name === 'TrackStartError') msg = '다른 앱이 마이크를 쓰고 있습니다. 잠시 뒤 다시 시도해 주세요.';
      else msg = '마이크를 켜지 못했습니다' + (name ? ' (' + name + ')' : '') + '. 브라우저 권한을 확인해 주세요.';
      setRecMsg(msg);
      if (recMeter) recMeter.textContent = '녹음을 시작하지 못했습니다';
      setRecUI('idle');
    });
  }
  function stopRec() {
    if (recRecorder && recRecorder.state !== 'inactive') {
      try { recRecorder.stop(); } catch (e) {}
    }
  }
  function onRecStop() {
    if (recTimer) { window.clearInterval(recTimer); recTimer = null; }
    if (recAutoStop) { window.clearTimeout(recAutoStop); recAutoStop = null; }
    stopTracks();
    var dur = Math.max(1, Math.round((Date.now() - recStartedAt) / 1000));
    var current = recRecorder;
    var mime = (current && current.mimeType) || (recChunks[0] && recChunks[0].type) || pickMime() || 'audio/webm';
    var blob = new Blob(recChunks, { type: mime });
    var ext = extFromMime(mime);
    var now = new Date();
    var stamp = now.getFullYear() + pad2(now.getMonth() + 1) + pad2(now.getDate()) + '-' + pad2(now.getHours()) + pad2(now.getMinutes()) + pad2(now.getSeconds());
    var fileName = 'content-studio-voice-' + stamp + '.' + ext;
    recUrl = URL.createObjectURL(blob);
    recLiveMeta = { ts: Date.now(), dur: dur, fileName: fileName, mime: mime, size: blob.size };
    writeJSON(LS.recMeta, recLiveMeta);
    if (recResult) recResult.hidden = false;
    if (recAudio) { recAudio.src = recUrl; recAudio.hidden = false; }
    if (recDownload) {
      recDownload.href = recUrl;
      recDownload.setAttribute('download', fileName);
    }
    if (recFileInfo) {
      recFileInfo.textContent = '형식: ' + mime + ' · ' + Math.max(1, Math.round(blob.size / 1024)) + ' KB · ' + dur + '초 · 파일명: ' + fileName;
    }
    setRecUI('done');
    if (recMeter) recMeter.textContent = '녹음 완료 · ' + dur + '초 · 아래에서 미리 듣고 내려받으세요';
    setRecMsg('');
    recRecorder = null;
    recChunks = [];
  }
  if (recBtn) {
    recBtn.addEventListener('click', function () {
      var st = recBtn.getAttribute('data-state');
      if (st === 'recording') { stopRec(); return; }
      startRec();
    });
  }

  /* ── 멀티 계정 프리셋 ── */
  function cloneDefaultAccounts() {
    return DEFAULT_ACCOUNTS.map(function (x) { return { id: x.id, name: x.name, platform: x.platform, topic: x.topic, tone: x.tone }; });
  }
  var accState = (function () {
    var s = readJSON(LS.accounts, null);
    if (!s || !Array.isArray(s.presets) || !s.presets.length) {
      return { presets: cloneDefaultAccounts(), activeId: 'acc_blog1' };
    }
    var list = s.presets.filter(function (p) { return p && typeof p === 'object'; }).map(function (p, i) {
      return {
        id: String(p.id || ('acc_' + i)),
        name: String(p.name || ('계정' + (i + 1))),
        platform: PLATFORMS.indexOf(String(p.platform)) >= 0 ? String(p.platform) : '네이버 블로그',
        topic: String(p.topic || ''),
        tone: String(p.tone || '담백하게')
      };
    });
    if (!list.length) return { presets: cloneDefaultAccounts(), activeId: 'acc_blog1' };
    var activeId = s.activeId && list.some(function (p) { return p.id === s.activeId; }) ? s.activeId : list[0].id;
    return { presets: list, activeId: activeId };
  })();
  /* 블로그에 저장된 계정 프리셋 선택이 있으면 그 계정을 활성으로 맞춥니다. */
  if (blogState.accountId) {
    for (var accInitI = 0; accInitI < accState.presets.length; accInitI++) {
      if (accState.presets[accInitI].id === blogState.accountId) { accState.activeId = blogState.accountId; break; }
    }
  }
  var accEditingId = null;
  var accList = byId('accList');
  var accActiveSummary = byId('accActiveSummary');
  var accMsg = byId('accMsg');
  var accName = byId('accName');
  var accPlatform = byId('accPlatform');
  var accTopic = byId('accTopic');
  var accTone = byId('accTone');
  var accSubmit = byId('accSubmit');
  var accCancel = byId('accCancel');
  var accFormTitle = byId('accFormTitle');

  function saveAccounts() { writeJSON(LS.accounts, { presets: accState.presets, activeId: accState.activeId }); }
  function setAccMsg(text) {
    if (!accMsg) return;
    if (!text) { accMsg.hidden = true; accMsg.textContent = ''; return; }
    accMsg.hidden = false;
    accMsg.textContent = text;
  }
  function activeAccount() {
    for (var i = 0; i < accState.presets.length; i++) {
      if (accState.presets[i].id === accState.activeId) return accState.presets[i];
    }
    return accState.presets[0];
  }
  function renderAccounts() {
    if (accActiveSummary) {
      var a = activeAccount();
      accActiveSummary.textContent = a ? ('선택한 계정: ' + a.name + ' · ' + a.platform + (a.topic ? ' · ' + a.topic : '')) : '';
    }
    if (!accList) return;
    accList.innerHTML = '';
    accState.presets.forEach(function (p) {
      var row = document.createElement('div');
      row.className = 'acc-item' + (p.id === accState.activeId ? ' is-active' : '');
      row.setAttribute('data-acc-id', p.id);
      var main = document.createElement('div');
      main.className = 'acc-item__main';
      var nm = document.createElement('div');
      nm.className = 'acc-item__name';
      nm.appendChild(document.createTextNode(p.name));
      var pill = document.createElement('span');
      pill.className = 'acc-pill';
      pill.textContent = p.platform;
      nm.appendChild(pill);
      if (p.id === accState.activeId) {
        var onPill = document.createElement('span');
        onPill.className = 'acc-pill acc-pill--on';
        onPill.textContent = '선택됨 ✓';
        nm.appendChild(onPill);
      }
      var meta = document.createElement('div');
      meta.className = 'acc-item__meta';
      meta.textContent = (p.topic ? '주제: ' + p.topic + ' · ' : '') + '말투: ' + p.tone;
      main.appendChild(nm);
      main.appendChild(meta);
      var acts = document.createElement('div');
      acts.className = 'acc-item__acts';
      var bSel = document.createElement('button');
      bSel.type = 'button';
      bSel.className = 'btn btn--sm' + (p.id === accState.activeId ? ' btn--soft' : '');
      bSel.setAttribute('data-acc-act', 'select');
      bSel.setAttribute('data-id', p.id);
      bSel.setAttribute('aria-pressed', p.id === accState.activeId ? 'true' : 'false');
      bSel.textContent = p.id === accState.activeId ? '선택됨' : '선택';
      var bEdit = document.createElement('button');
      bEdit.type = 'button';
      bEdit.className = 'btn btn--sm';
      bEdit.setAttribute('data-acc-act', 'edit');
      bEdit.setAttribute('data-id', p.id);
      bEdit.textContent = '수정';
      var bDel = document.createElement('button');
      bDel.type = 'button';
      bDel.className = 'btn btn--sm';
      bDel.setAttribute('data-acc-act', 'delete');
      bDel.setAttribute('data-id', p.id);
      bDel.textContent = '삭제';
      acts.appendChild(bSel);
      acts.appendChild(bEdit);
      acts.appendChild(bDel);
      row.appendChild(main);
      row.appendChild(acts);
      accList.appendChild(row);
    });
    renderBlogAccount();
  }
  function resetAccForm() {
    accEditingId = null;
    if (accName) accName.value = '';
    if (accPlatform) accPlatform.value = PLATFORMS[0];
    if (accTopic) accTopic.value = '';
    if (accTone) accTone.value = '담백하게';
    if (accFormTitle) accFormTitle.textContent = '+ 새 계정 프리셋 추가';
    if (accSubmit) accSubmit.textContent = '계정 추가';
    if (accCancel) accCancel.hidden = true;
  }
  if (accList) {
    accList.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-acc-act]') : null;
      if (!btn) return;
      var act = btn.getAttribute('data-acc-act');
      var id = btn.getAttribute('data-id');
      var idx = -1;
      for (var i = 0; i < accState.presets.length; i++) {
        if (accState.presets[i].id === id) { idx = i; break; }
      }
      if (idx < 0) return;
      var p = accState.presets[idx];
      if (act === 'select') {
        accState.activeId = id;
        saveAccounts();
        renderAccounts();
        setAccMsg('');
        toast(p.name + ' 계정을 선택했습니다');
      } else if (act === 'edit') {
        accEditingId = id;
        if (accName) accName.value = p.name;
        if (accPlatform) accPlatform.value = p.platform;
        if (accTopic) accTopic.value = p.topic;
        if (accTone) accTone.value = p.tone;
        if (accFormTitle) accFormTitle.textContent = '✎ ‘' + p.name + '’ 프리셋 수정';
        if (accSubmit) accSubmit.textContent = '수정 저장';
        if (accCancel) accCancel.hidden = false;
        setAccMsg('');
        if (accName && accName.scrollIntoView) {
          var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
          accName.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
        }
      } else if (act === 'delete') {
        if (accState.presets.length <= 1) { setAccMsg('최소 1개 계정 프리셋은 남겨 주세요.'); return; }
        accState.presets.splice(idx, 1);
        if (accState.activeId === id) accState.activeId = accState.presets[0].id;
        if (accEditingId === id) resetAccForm();
        saveAccounts();
        renderAccounts();
        setAccMsg('');
        toast('‘' + p.name + '’ 프리셋을 삭제했습니다');
      }
    });
  }
  if (accSubmit) {
    accSubmit.addEventListener('click', function () {
      var name = (accName ? accName.value : '').trim();
      if (!name) { setAccMsg('계정 이름을 입력해 주세요. (예: 블로그1)'); if (accName) accName.focus(); return; }
      setAccMsg('');
      if (accEditingId) {
        var p = null;
        for (var i = 0; i < accState.presets.length; i++) if (accState.presets[i].id === accEditingId) p = accState.presets[i];
        if (p) {
          p.name = name;
          p.platform = accPlatform ? accPlatform.value : p.platform;
          p.topic = accTopic ? accTopic.value.trim() : p.topic;
          p.tone = accTone ? accTone.value : p.tone;
        }
        toast('‘' + name + '’ 프리셋을 수정했습니다');
      } else {
        var nid = 'acc_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1000);
        accState.presets.push({
          id: nid,
          name: name,
          platform: accPlatform ? accPlatform.value : PLATFORMS[0],
          topic: accTopic ? accTopic.value.trim() : '',
          tone: accTone ? accTone.value : '담백하게'
        });
        if (!accState.activeId) accState.activeId = nid;
        toast('‘' + name + '’ 프리셋을 추가했습니다');
      }
      saveAccounts();
      renderAccounts();
      resetAccForm();
    });
  }
  if (accCancel) accCancel.addEventListener('click', function () { setAccMsg(''); resetAccForm(); });

  /* ── 플로팅 맨 위로 버튼 ── */
  var toTop = byId('toTop');
  var topTick = false;
  function updateToTop() {
    topTick = false;
    if (!toTop) return;
    toTop.classList.toggle('is-show', window.scrollY > 120);
  }
  if (toTop) {
    window.addEventListener('scroll', function () {
      if (!topTick) { topTick = true; window.requestAnimationFrame(updateToTop); }
    }, { passive: true });
    updateToTop();
    toTop.addEventListener('click', function () {
      var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      var brand = document.querySelector('.brand');
      if (brand && brand.focus) brand.focus({ preventScroll: true });
    });
  }

  /* ── 오늘 작업실 대시보드 ── */
  function fmtStamp(ts) {
    var d = new Date(ts);
    return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function renderDashboard() {
    var accCountEl = byId('dashAccCount');
    if (!accCountEl) return;
    var act = activeAccount();
    accCountEl.textContent = accState.presets.length + '개';
    var accSub = byId('dashAccSub');
    if (accSub) accSub.textContent = act ? ('선택: ' + act.name + ' · ' + act.platform) : '';

    var defOuts = localOuts({ sel: DEFAULT_SEL, biz: '' });
    var genHas = !!((genState.biz || '').trim()) || genState.sel.who !== DEFAULT_SEL.who || genState.sel.thing !== DEFAULT_SEL.thing || genState.sel.tone !== DEFAULT_SEL.tone || !!(genState.outs && ['say', 'blog', 'card', 'shorts'].some(function (k) { return genState.outs[k] !== defOuts[k]; }));
    var blogHas = !!(blogState.title || '').trim() || !!(blogState.body || '').trim();
    var cardHas = cardState.slides.some(function (sl, i) { var t = (sl.text || '').trim(); return !!t && t !== DEFAULT_SLIDES[i]; });
    var shortsHas = !!shortsState.fromGen || shortsState.lines.some(function (l, i) { return (l || '') !== DEFAULT_LINES[i]; });
    var draftNames = [];
    if (genHas) draftNames.push('한마디');
    if (blogHas) draftNames.push('블로그');
    if (cardHas) draftNames.push('카드뉴스');
    if (shortsHas) draftNames.push('쇼츠');
    var draftCount = byId('dashDraftCount');
    if (draftCount) draftCount.textContent = draftNames.length + ' / 4';
    var draftSub = byId('dashDraftSub');
    if (draftSub) draftSub.textContent = draftNames.length ? ('저장됨: ' + draftNames.join(' · ')) : '아직 저장된 초안 없음';

    var recStatus = byId('dashRecStatus');
    var recSub = byId('dashRecSub');
    var meta = recLiveMeta || readJSON(LS.recMeta, null);
    if (recStatus) {
      if (recLiveMeta) recStatus.textContent = '녹음 완료 · ' + recLiveMeta.dur + '초';
      else if (meta && meta.ts) recStatus.textContent = '최근 녹음 · ' + (meta.dur || 1) + '초';
      else recStatus.textContent = '아직 녹음 전';
    }
    if (recSub) {
      if (recLiveMeta) recSub.textContent = '미리듣기·다운로드 가능 (이번 세션)';
      else if (meta && meta.ts) recSub.textContent = fmtStamp(meta.ts) + ' · 새로고침 후에는 다시 녹음 필요';
      else recSub.textContent = '쇼츠 · 3문장 녹음에서 시작';
    }

    var keySt = byId('dashKeyStatus');
    var keySub = byId('dashKeySub');
    var k = readRaw(LS.key) || '';
    if (keySt) keySt.textContent = k ? 'Gemini 키 등록' : '내장 템플릿 (0원)';
    if (keySub) keySub.textContent = k ? (maskKey(k) + ' · 브라우저 직접 호출') : '⚙ 설정에서 Gemini 키 추가 가능';

    var box = byId('dashRecent');
    if (!box) return;
    box.innerHTML = '';
    var rows = [
      { k: '✨ 한마디 제너레이터', p: ((genState.biz || '').trim() || '우리 가게') + ' · ' + genState.sel.who + ' · ' + genState.sel.thing + ' · ' + genState.sel.tone, s: genHas ? '작성됨' : '기본값', live: genHas, view: 'gen' },
      { k: '📝 블로그', p: blogHas ? ((blogState.title || '').trim() || (blogState.body || '').trim().slice(0, 48)) : '아직 비어 있음', s: blogHas ? '저장됨' : '비어 있음', live: blogHas, view: 'blog' },
      { k: '🃏 카드뉴스', p: (cardState.slides[0].text || '').trim() || '아직 비어 있음', s: cardHas ? '저장됨' : '기본 슬라이드', live: cardHas, view: 'card' },
      { k: '🎬 쇼츠 3문장', p: (shortsState.lines[0] || '').trim() || '기본 3문장', s: shortsHas ? '이어받음' : '기본 3문장', live: shortsHas, view: 'shorts' }
    ];
    rows.forEach(function (r) {
      var row = document.createElement('div');
      row.className = 'recent-row';
      var main = document.createElement('div');
      main.className = 'recent-row__main';
      var kEl = document.createElement('div');
      kEl.className = 'recent-row__k';
      kEl.appendChild(document.createTextNode(r.k));
      var b = document.createElement('span');
      b.className = 'badge ' + (r.live ? 'badge--live' : 'badge--soft');
      b.textContent = r.s;
      kEl.appendChild(b);
      var pEl = document.createElement('div');
      pEl.className = 'recent-row__p';
      pEl.textContent = r.p;
      main.appendChild(kEl);
      main.appendChild(pEl);
      var open = document.createElement('button');
      open.type = 'button';
      open.className = 'btn btn--sm recent-row__open';
      open.setAttribute('data-view', r.view);
      open.textContent = '열기 →';
      row.appendChild(main);
      row.appendChild(open);
      box.appendChild(row);
    });
  }

  /* ── 초기화 ── */
  function initGen() {
    if (genBiz) genBiz.value = genState.biz;
    renderChips();
    if (hasOuts(genState.outs)) {
      applyOuts(genState.outs);
    } else {
      var o = localOuts(genState);
      applyOuts(o);
      genState.outs = o;
      saveGen();
    }
    if (genStatus) genStatus.textContent = '내장 템플릿(0원) · 자동 저장';
  }
  initGen();
  renderKeyStatus();
  renderBlog();
  renderCardInputs();
  renderCardPreview();
  renderRecLines();
  resetAccForm();
  renderAccounts();
  renderBlogAccount();
  showView('home', { scrollTop: false });
})();
