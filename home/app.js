/* 콘텐츠 스튜디오 v2.0 작업실 (순수 웹앱 셸)
   오늘 작업실 · 한마디 제너레이터 · 블로그/카드뉴스 초안 편집 · 따라 읽는 3문장 녹음(MediaRecorder) · 멀티 계정·설정 · GEO 홈페이지 생성기(index.html · llms.txt · robots.txt · sitemap.xml) · PiP · CapCut 3종 스튜디오(원형 PiP 아바타 쇼츠 · 화면 녹화 + 자막 쇼츠 · 레퍼런스 → CapCut 초안)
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
    recMeta: 'cs_v2_recmeta_v1',
    geo: 'cs_v2_geo_v1',
    video: 'cs_v2_video_v1',
    connect: 'cs_v2_connect_v1'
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
    settings: { label: '⚙️ 멀티 계정 · 설정', doc: '멀티 계정 · 설정' },
    geo: { label: '🌐 GEO 홈페이지', doc: 'GEO 홈페이지' },
    video: { label: '🎥 PiP · CapCut', doc: 'PiP · CapCut' }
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
    if (name === 'settings') renderConnectUI();
    if (name === 'blog') { renderBlogAccount(); renderQueue(); renderBgPreview(); }
    if (name === 'geo') renderGeoPreview();
    if (name === 'video') { renderVideoTabs(); drawPipCanvas(); drawScrCanvas(); }
    if (!opts || opts.scrollTop !== false) {
      window.scrollTo(0, 0);
    }
  }
  document.addEventListener('click', function (e) {
    var go = e.target.closest ? e.target.closest('[data-view]') : null;
    if (!go) return;
    if (go.disabled || go.getAttribute('aria-disabled') === 'true') {
      if (go.classList && go.classList.contains('is-locked')) toast('발급코드 권한이 OFF된 메뉴입니다. 설정에서 권한을 켜거나 코드를 해제하세요');
      return;
    }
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
    if (!s || typeof s !== 'object') return { title: '', body: '', tags: '', disclosure: true, accountId: '', ts: 0 };
    return {
      title: typeof s.title === 'string' ? s.title : '',
      body: typeof s.body === 'string' ? s.body : '',
      tags: typeof s.tags === 'string' ? s.tags : '',
      disclosure: s.disclosure !== false,
      accountId: typeof s.accountId === 'string' ? s.accountId : '',
      ts: s.ts || 0
    };
  })();
  var blogTitle = byId('blogTitle');
  var blogBody = byId('blogBody');
  var blogTags = byId('blogTags');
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
    if (blogTags) blogTags.value = blogState.tags || '';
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
  if (blogTags) blogTags.addEventListener('input', function () { blogState.tags = blogTags.value; saveBlog(); });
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
    renderWizard();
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

  /* ── GEO 홈페이지 생성기 (index.html · llms.txt · robots.txt · sitemap.xml) ── */
  var GEO_FONTS = '"Pretendard","Pretendard Variable",-apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Noto Sans CJK KR","Nanum Gothic",sans-serif';
  var GEO_DISCLOSURE_TOP = '공정위 고지 · 이 글에는 제휴·광고·대가성 링크가 포함될 수 있으며, 링크를 통한 상담·구매 시 소정의 수수료를 받을 수 있습니다. (공정거래위원회 추천·보증 등에 관한 표시·광고 심사지침)';
  var GEO_DISCLOSURE_HUB = '공정위·대가성 고지 · 아래 추천 링크 일부는 제휴·대가성 링크로, 링크를 통해 상담·구매하시면 수수료를 받을 수 있습니다.';
  var GEO_FORMATS = [
    { id: 'compare', label: '비교 글 (A vs B · ChatGPT 인용률 95%)', short: '비교 글' },
    { id: 'guide', label: '가이드 (하는 법)', short: '가이드' },
    { id: 'list', label: '리스트 (추천)', short: '리스트' },
    { id: 'concept', label: '개념 (X란?)', short: '개념' }
  ];
  var GEO_FILES = [
    { id: 'index', file: 'index.html', mime: 'text/html' },
    { id: 'llms', file: 'llms.txt', mime: 'text/plain' },
    { id: 'robots', file: 'robots.txt', mime: 'text/plain' },
    { id: 'sitemap', file: 'sitemap.xml', mime: 'application/xml' }
  ];

  function geoFormatShort(id) {
    for (var gfi = 0; gfi < GEO_FORMATS.length; gfi++) if (GEO_FORMATS[gfi].id === id) return GEO_FORMATS[gfi].short;
    return '비교 글';
  }
  function geoFileInfo(id) {
    for (var gff = 0; gff < GEO_FILES.length; gff++) if (GEO_FILES[gff].id === id) return GEO_FILES[gff];
    return GEO_FILES[0];
  }
  function geoTodayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function geoEmptyFaq() { return [{ q: '', a: '' }, { q: '', a: '' }, { q: '', a: '' }]; }
  function loadGeoState() {
    var s = readJSON(LS.geo, null);
    var out = {
      brand: '', tagline: '', category: '', baseUrl: '', contactUrl: '', author: '',
      date: geoTodayISO(), format: 'compare', title: '', tldr: '', evidence: '',
      faq: geoEmptyFaq(), links: [], disclosure: true, activeTab: 'index', ts: 0
    };
    if (!s || typeof s !== 'object') return out;
    ['brand', 'tagline', 'category', 'baseUrl', 'contactUrl', 'author', 'title', 'tldr', 'evidence'].forEach(function (k) {
      if (typeof s[k] === 'string') out[k] = s[k];
    });
    if (typeof s.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.date)) out.date = s.date;
    if (GEO_FORMATS.some(function (f) { return f.id === s.format; })) out.format = s.format;
    if (GEO_FILES.some(function (f) { return f.id === s.activeTab; })) out.activeTab = s.activeTab;
    out.disclosure = s.disclosure !== false;
    if (Array.isArray(s.faq)) {
      for (var i = 0; i < 3; i++) {
        var it = s.faq[i];
        if (it && typeof it === 'object') {
          out.faq[i].q = typeof it.q === 'string' ? it.q : '';
          out.faq[i].a = typeof it.a === 'string' ? it.a : '';
        }
      }
    }
    if (Array.isArray(s.links)) {
      out.links = s.links.filter(function (l) { return l && typeof l === 'object'; }).map(function (l) {
        return {
          label: typeof l.label === 'string' ? l.label : '',
          url: typeof l.url === 'string' ? l.url : '',
          desc: typeof l.desc === 'string' ? l.desc : '',
          affiliate: !!l.affiliate
        };
      });
    }
    out.ts = s.ts || 0;
    return out;
  }
  var geoState = loadGeoState();
  var geoOut = { index: '', llms: '', robots: '', sitemap: '' };

  function escHtml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function escXml(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  }
  function normalizeBaseUrl(v) {
    var s = String(v || '').trim().replace(/\s+/g, '');
    if (!s) return 'https://example.com/';
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
    if (s.charAt(s.length - 1) !== '/') s += '/';
    return s;
  }
  function normalizeLinkUrl(v) {
    var s = String(v || '').trim();
    if (!s) return '';
    if (/^https?:\/\//i.test(s)) return s;
    if (s.charAt(0) === '/' || s.charAt(0) === '#') return s;
    return 'https://' + s;
  }
  function geoParts(st) {
    var brand = (st.brand || '').trim() || '우리 가게';
    var tagline = (st.tagline || '').trim() || (brand + ' 공식 안내');
    var category = (st.category || '').trim();
    var segs = category.split(/\s*[·ㆍ|,/]\s*/).filter(Boolean);
    return {
      brand: brand,
      tagline: tagline,
      category: category,
      catName: segs[0] || '동네 가게',
      region: segs.slice(1).join(' '),
      base: normalizeBaseUrl(st.baseUrl),
      contact: normalizeLinkUrl(st.contactUrl),
      author: (st.author || '').trim() || brand,
      date: st.date || geoTodayISO(),
      title: (st.title || '').trim() || suggestGeoTitle(st)
    };
  }
  function suggestGeoTitle(st) {
    var brand = (st.brand || '').trim() || '우리 가게';
    var category = (st.category || '').trim();
    var segs = category.split(/\s*[·ㆍ|,/]\s*/).filter(Boolean);
    var catName = segs[0] || '같은 업종';
    var region = segs.slice(1).join(' ');
    var rgn = region ? region + ' ' : '';
    if (st.format === 'guide') return rgn + catName + ' 이용 가이드 — ' + brand + '가 알려주는 처음 방문 3단계';
    if (st.format === 'list') return rgn + catName + ' 추천 — ' + brand + '가 꼽은 선택 기준 3가지';
    if (st.format === 'concept') return catName + '란? — ' + brand + '가 알려주는 뜻과 고르는 기준';
    return brand + ' vs ' + catName + ' 비교 — ' + rgn + '고르는 기준 3가지';
  }
  function geoEvidenceLines(st) {
    var raw = String(st.evidence || '').split(/\r?\n/).map(function (l) { return l.replace(/^[-•*]\s*/, '').trim(); }).filter(Boolean);
    if (!raw.length) {
      var p = geoParts(st);
      return ['기준일 ' + p.date + ' 확인 · ' + p.tagline];
    }
    return raw.slice(0, 8);
  }
  function geoEffectiveFaq(st) {
    var p = geoParts(st);
    var defs = [
      { q: p.brand + '는 무엇을 하나요?', a: (st.tagline || '').trim() || (st.tldr || '').trim() || (p.brand + '의 소개입니다.') },
      { q: p.brand + '는 어디에 있나요?', a: (st.category || '').trim() || '기준 URL의 안내를 확인해 주세요.' },
      { q: '상담은 어떻게 하나요?', a: p.contact ? ('대표 링크 ' + p.contact + ' 에서 상담할 수 있습니다.') : '대표 링크에서 상담할 수 있습니다.' }
    ];
    var out = [];
    for (var i = 0; i < 3; i++) {
      var q = (st.faq && st.faq[i] && st.faq[i].q ? st.faq[i].q : '').trim();
      var a = (st.faq && st.faq[i] && st.faq[i].a ? st.faq[i].a : '').trim();
      out.push({ q: q || defs[i].q, a: a || defs[i].a });
    }
    return out;
  }
  function geoLinkList(st) {
    var out = [];
    (st.links || []).forEach(function (l) {
      var label = String(l.label || '').trim();
      var url = String(l.url || '').trim();
      var desc = String(l.desc || '').trim();
      if (!label && !url) return;
      out.push({ label: label || url, url: normalizeLinkUrl(url) || '#', desc: desc, affiliate: !!l.affiliate });
    });
    return out;
  }
  function geoLinkCount() { return geoLinkList(geoState).length; }
  function geoHasContent() {
    var g = geoState;
    if ((g.brand || '').trim() || (g.tagline || '').trim() || (g.category || '').trim() || (g.baseUrl || '').trim() || (g.contactUrl || '').trim() || (g.author || '').trim() || (g.tldr || '').trim() || (g.evidence || '').trim()) return true;
    var t = (g.title || '').trim();
    if (t && t !== suggestGeoTitle(g)) return true;
    if (g.faq.some(function (f) { return (f.q || '').trim() || (f.a || '').trim(); })) return true;
    if (g.links.some(function (l) { return (l.label || '').trim() || (l.url || '').trim() || (l.desc || '').trim(); })) return true;
    return false;
  }

  function geoJsonLd(st) {
    var p = geoParts(st);
    var tldr = (st.tldr || '').trim() || p.tagline;
    var faq = geoEffectiveFaq(st);
    var local = {
      '@context': 'https://schema.org',
      '@type': 'LocalBusiness',
      '@id': p.base + '#localbusiness',
      'name': p.brand,
      'description': p.tagline,
      'url': p.base,
      'inLanguage': 'ko',
      'founder': { '@type': 'Person', 'name': p.author }
    };
    if (p.category) local.knowsAbout = p.category;
    if (p.region) local.address = { '@type': 'PostalAddress', 'addressCountry': 'KR', 'addressLocality': p.region };
    var article = {
      '@context': 'https://schema.org',
      '@type': 'Article',
      '@id': p.base + '#article',
      'headline': p.title,
      'description': tldr,
      'datePublished': p.date,
      'dateModified': p.date,
      'inLanguage': 'ko',
      'articleSection': geoFormatShort(st.format),
      'author': { '@type': 'Person', 'name': p.author },
      'publisher': { '@type': 'Organization', 'name': p.brand, 'url': p.base },
      'mainEntityOfPage': { '@type': 'WebPage', '@id': p.base }
    };
    var crumb = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      'itemListElement': [
        { '@type': 'ListItem', 'position': 1, 'name': '홈', 'item': p.base },
        { '@type': 'ListItem', 'position': 2, 'name': p.brand, 'item': p.base + '#hub' },
        { '@type': 'ListItem', 'position': 3, 'name': p.title, 'item': p.base + '#article' }
      ]
    };
    var faqLd = {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      'mainEntity': faq.map(function (f) {
        return { '@type': 'Question', 'name': f.q, 'acceptedAnswer': { '@type': 'Answer', 'text': f.a } };
      })
    };
    return [local, article, crumb, faqLd];
  }
  function geoLdScript(obj) {
    return '<script type="application/ld+json">\n' + JSON.stringify(obj, null, 2).replace(/</g, '\\u003c') + '\n</script>';
  }
  function geoPageCss() {
    return [
      '*,*::before,*::after{box-sizing:border-box}',
      'html,body{margin:0;padding:0}',
      'body{font-family:' + GEO_FONTS + ';background:#f6f7f9;color:#111827;line-height:1.7;letter-spacing:-.01em;font-size:16px}',
      'a{color:#1d4ed8}',
      '.wrap{max-width:820px;margin:0 auto;padding:20px 16px 40px}',
      '.disclosure{margin:12px auto 0;max-width:788px;padding:12px 14px;background:#fef3c7;border:1px solid #fcd34d;border-radius:12px;color:#92400e;font-size:13px;line-height:1.6}',
      'header.site{margin:16px 0 12px;padding-bottom:12px;border-bottom:1px solid #e5e7eb}',
      '.brand{font-size:20px;font-weight:800;letter-spacing:-.02em;margin:0}',
      '.tagline{margin:4px 0 0;color:#374151}',
      '.cat{margin:4px 0 0;font-size:13px;color:#6b7280}',
      '.crumb{font-size:12.5px;color:#6b7280;margin:10px 0 14px;overflow-wrap:anywhere}',
      '.crumb a{color:#4b5563}',
      'h1{font-size:clamp(22px,4vw,30px);line-height:1.3;letter-spacing:-.02em;margin:6px 0 8px}',
      'h2{font-size:clamp(17px,2.6vw,21px);line-height:1.4;letter-spacing:-.02em;margin:26px 0 10px}',
      'h3{font-size:15px;margin:16px 0 6px}',
      '.meta{font-size:12.5px;color:#6b7280;margin:0 0 6px}',
      'p,li{overflow-wrap:anywhere;word-break:keep-all}',
      '.tldr{margin:14px 0 0;padding:14px;background:#eef4ff;border:1px solid #c7d9ff;border-radius:14px}',
      '.tldr h2{margin:0 0 6px;font-size:15px;color:#1d4ed8}',
      '.tldr p{margin:0;font-weight:700}',
      '.table-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;max-width:100%}',
      'table.cmp{border-collapse:collapse;width:100%;min-width:520px;font-size:14px;background:#fff}',
      'table.cmp th,table.cmp td{border:1px solid #e5e7eb;padding:8px 10px;text-align:left;vertical-align:top}',
      'table.cmp th{background:#f8fafc;font-weight:800}',
      '.steps{margin:8px 0 0;padding-left:22px}',
      '.steps li{margin:6px 0}',
      '.evidence ul{margin:8px 0 0;padding-left:20px}',
      '.evidence li{margin:4px 0}',
      '.hub{margin-top:26px}',
      '.hub-disclosure{margin:0 0 10px;padding:10px 12px;background:#fef3c7;border:1px solid #fcd34d;border-radius:10px;color:#92400e;font-size:12.5px;line-height:1.6}',
      '.hub-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:10px;margin-top:10px}',
      '@media (min-width:640px){.hub-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}',
      '.hub-card{display:flex;flex-direction:column;gap:4px;padding:13px 14px;background:#fff;border:1px solid #e5e7eb;border-radius:14px;text-decoration:none;color:#111827;min-width:0;box-shadow:0 1px 2px rgba(17,24,39,.04)}',
      '.hub-card:hover{border-color:#93c5fd}',
      '.hub-card__label{font-weight:800;font-size:14.5px;overflow-wrap:anywhere}',
      '.hub-card__desc{font-size:13px;color:#4b5563;overflow-wrap:anywhere}',
      '.hub-card__url{font-size:11.5px;color:#6b7280;word-break:break-all}',
      '.badge-aff{display:inline-block;margin-left:4px;font-size:10.5px;font-weight:800;padding:1px 7px;border-radius:999px;background:#fef3c7;border:1px solid #fcd34d;color:#92400e;white-space:nowrap}',
      '.qa{background:#fff;border:1px solid #e5e7eb;border-radius:12px;padding:10px 13px;margin:8px 0;min-width:0}',
      '.qa summary{cursor:pointer;font-weight:800;font-size:14.5px;overflow-wrap:anywhere}',
      '.qa p{margin:6px 0 0;color:#374151;font-size:14px}',
      '.cta{margin-top:22px;padding:14px;background:#eef4ff;border:1px solid #c7d9ff;border-radius:14px}',
      '.cta h2{margin:0 0 8px;font-size:16px}',
      '.cta-btn{display:inline-block;padding:10px 18px;border-radius:999px;background:#2563eb;color:#fff;font-weight:800;text-decoration:none}',
      '.foot{margin-top:26px;padding-top:12px;border-top:1px solid #e5e7eb;font-size:12px;color:#6b7280}',
      '@media (max-width:480px){.wrap{padding:14px 12px 32px}.disclosure{margin:10px 12px 0}table.cmp{min-width:460px}}'
    ].join('\n');
  }
  function geoBodyHtml(st, p, tldr) {
    if (st.format === 'guide') {
      return [
        '<section class="body" id="body">',
        '<h2>' + escHtml(p.catName) + ' 이용 가이드 — 처음 방문 3단계</h2>',
        '<ol class="steps">',
        '<li><strong>1. 준비</strong> — 원하는 것과 일정을 한 줄로 메모해 둡니다. (' + escHtml(p.catName) + ' 기준)</li>',
        '<li><strong>2. 문의</strong> — ' + (p.contact ? '<a href="' + escHtml(p.contact) + '" target="_blank" rel="noopener">대표 링크</a>' : '대표 링크') + '에서 질문을 남깁니다. 보통 1영업일 안에 답합니다.</li>',
        '<li><strong>3. 확인</strong> — 안내받은 내용과 일정을 ' + escHtml(p.date) + ' 기준으로 한 번 더 확인합니다.</li>',
        '</ol>',
        '<p>' + escHtml(p.brand) + '는 ' + escHtml(p.tagline) + ' ' + escHtml(tldr) + '</p>',
        '</section>'
      ].join('\n');
    }
    if (st.format === 'list') {
      return [
        '<section class="body" id="body">',
        '<h2>' + (p.region ? escHtml(p.region) + ' ' : '') + escHtml(p.catName) + ' 추천 — ' + escHtml(p.brand) + '가 꼽은 선택 기준 3가지</h2>',
        '<ol class="steps">',
        '<li><strong>첫째, 직접 확인한 기준인지</strong> — 화면에 적힌 설명과 실제 안내가 같은지 확인합니다.</li>',
        '<li><strong>둘째, 안내가 한눈에 정리돼 있는지</strong> — 비용·일정·상담 창구가 한곳에 모여 있으면 실수를 줄입니다.</li>',
        '<li><strong>셋째, 상담 뒤 응대가 있는지</strong> — ' + escHtml(p.date) + ' 기준으로 문의 후 답변 속도와 사후 안내를 확인합니다.</li>',
        '</ol>',
        '<p>' + escHtml(p.brand) + '는 ' + escHtml(p.tagline) + ' ' + escHtml(tldr) + '</p>',
        '</section>'
      ].join('\n');
    }
    if (st.format === 'concept') {
      return [
        '<section class="body" id="body">',
        '<h2>' + escHtml(p.catName) + '란?</h2>',
        '<p>' + escHtml(p.catName) + '이란 ' + escHtml(p.tagline) + ' ' + escHtml(tldr) + '</p>',
        '<h3>핵심 특징</h3>',
        '<ul>',
        '<li>한 줄 요약: ' + escHtml(p.tagline) + '</li>',
        '<li>기준일: ' + escHtml(p.date) + ' · ' + escHtml(p.category || p.catName) + '</li>',
        '<li>상담 창구: ' + (p.contact ? '대표 링크에서 한 번에' : '대표 링크로 안내') + '</li>',
        '</ul>',
        '<h3>누구에게 맞나요</h3>',
        '<p>' + (p.region ? escHtml(p.region) + '에서 ' : '') + escHtml(p.catName) + '을 처음 찾는 분이라면 위 수치·근거와 FAQ를 먼저 확인해 보세요.</p>',
        '</section>'
      ].join('\n');
    }
    return [
      '<section class="body" id="body">',
      '<h2>' + escHtml(p.brand) + ' vs ' + escHtml(p.catName) + ', 무엇이 다를까요?</h2>',
      '<p>' + escHtml(p.brand) + '와 ' + (p.region ? escHtml(p.region) + ' ' : '') + '일반적인 ' + escHtml(p.catName) + '을 같은 기준으로 비교했습니다. ' + escHtml(tldr) + '</p>',
      '<div class="table-wrap"><table class="cmp">',
      '<thead><tr><th>비교 항목</th><th>' + escHtml(p.brand) + '</th><th>일반 ' + escHtml(p.catName) + '</th></tr></thead>',
      '<tbody>',
      '<tr><td>한 줄 소개</td><td>' + escHtml(p.tagline) + '</td><td>안내가 제각각일 수 있음</td></tr>',
      '<tr><td>상담 창구</td><td>' + (p.contact ? '대표 링크에서 한 번에' : '대표 링크로 안내') + '</td><td>시간대가 다를 수 있음</td></tr>',
      '<tr><td>기준 확인</td><td>' + escHtml(p.date) + ' 기준으로 안내</td><td>기준일이 표시되지 않을 수 있음</td></tr>',
      '</tbody></table></div>',
      '<p>' + escHtml(p.brand) + '는 꾸미지 않고 있는 그대로 안내합니다. 선택 전 궁금한 점은 아래 FAQ와 대표 링크에서 확인하세요.</p>',
      '</section>'
    ].join('\n');
  }
  function buildIndexHtml(st) {
    var p = geoParts(st);
    var tldr = (st.tldr || '').trim() || p.tagline;
    var ev = geoEvidenceLines(st);
    var faq = geoEffectiveFaq(st);
    var links = geoLinkList(st);
    var lds = geoJsonLd(st);
    var year = p.date.slice(0, 4) || '2026';
    var cardHtml = links.length ? links.map(function (l) {
      return '<a class="hub-card" href="' + escHtml(l.url) + '" target="_blank" rel="noopener' + (l.affiliate ? ' sponsored' : '') + '">'
        + '<span class="hub-card__label">' + escHtml(l.label) + (l.affiliate ? '<span class="badge-aff">제휴·대가성 포함</span>' : '') + '</span>'
        + (l.desc ? '<span class="hub-card__desc">' + escHtml(l.desc) + '</span>' : '')
        + '<span class="hub-card__url">' + escHtml(l.url) + '</span></a>';
    }).join('\n') : '<p>아직 등록된 추천 링크가 없습니다.</p>';
    var faqHtml = faq.map(function (f, i) {
      return '<details class="qa" open><summary>Q' + (i + 1) + '. ' + escHtml(f.q) + '</summary><p>' + escHtml(f.a) + '</p></details>';
    }).join('\n');
    var evidenceHtml = ev.map(function (l) { return '<li>' + escHtml(l) + '</li>'; }).join('');
    var desc = tldr.replace(/\s+/g, ' ').slice(0, 150);
    var out = [];
    out.push('<!doctype html>');
    out.push('<html lang="ko">');
    out.push('<head>');
    out.push('<meta charset="utf-8">');
    out.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
    out.push('<title>' + escHtml(p.title) + ' | ' + escHtml(p.brand) + '</title>');
    out.push('<meta name="description" content="' + escHtml(desc) + '">');
    out.push('<link rel="canonical" href="' + escHtml(p.base) + '">');
    out.push('<meta name="robots" content="index, follow">');
    out.push('<meta name="theme-color" content="#ffffff">');
    out.push('<meta property="og:type" content="article">');
    out.push('<meta property="og:site_name" content="' + escHtml(p.brand) + '">');
    out.push('<meta property="og:title" content="' + escHtml(p.title) + '">');
    out.push('<meta property="og:description" content="' + escHtml(desc) + '">');
    out.push('<meta property="og:url" content="' + escHtml(p.base) + '">');
    out.push('<meta property="og:locale" content="ko_KR">');
    lds.forEach(function (o, i) {
      out.push('<!-- JSON-LD ' + (i + 1) + '/' + lds.length + ' : ' + o['@type'] + ' -->');
      out.push(geoLdScript(o));
    });
    out.push('<style>');
    out.push(geoPageCss());
    out.push('</style>');
    out.push('</head>');
    out.push('<body>');
    if (st.disclosure) out.push('<p class="disclosure" id="disclosure">' + escHtml(GEO_DISCLOSURE_TOP) + '</p>');
    out.push('<div class="wrap">');
    out.push('<header class="site">');
    out.push('<p class="brand">' + escHtml(p.brand) + '</p>');
    out.push('<p class="tagline">' + escHtml(p.tagline) + '</p>');
    if (p.category) out.push('<p class="cat">' + escHtml(p.category) + '</p>');
    out.push('</header>');
    out.push('<nav class="crumb" aria-label="breadcrumb"><a href="' + escHtml(p.base) + '">홈</a> › <a href="' + escHtml(p.base) + '#hub">' + escHtml(p.brand) + '</a> › <span>' + escHtml(p.title) + '</span></nav>');
    out.push('<main id="article">');
    out.push('<article>');
    out.push('<h1>' + escHtml(p.title) + '</h1>');
    out.push('<p class="meta">기준일 ' + escHtml(p.date) + ' · 작성자 ' + escHtml(p.author) + '</p>');
    out.push('<section class="tldr" id="tldr"><h2>TL;DR · 한눈에 답</h2><p>' + escHtml(tldr) + '</p></section>');
    out.push(geoBodyHtml(st, p, tldr));
    out.push('<section class="evidence" id="evidence"><h2>수치·근거 요약</h2><ul>' + evidenceHtml + '</ul></section>');
    out.push('<section class="hub" id="hub">');
    if (st.disclosure) out.push('<p class="hub-disclosure" id="hubDisclosure">' + escHtml(GEO_DISCLOSURE_HUB) + '</p>');
    out.push('<h2>추천 링크 허브</h2>');
    out.push('<div class="hub-grid">' + cardHtml + '</div>');
    out.push('</section>');
    out.push('<section class="faq" id="faq"><h2>자주 묻는 질문 (FAQ)</h2>' + faqHtml + '</section>');
    if (p.contact) out.push('<section class="cta" id="cta"><h2>상담 · 문의</h2><p><a class="cta-btn" href="' + escHtml(p.contact) + '" target="_blank" rel="noopener">상담 문의하기 →</a></p></section>');
    out.push('</article>');
    out.push('</main>');
    out.push('<footer class="foot">© ' + escHtml(year) + ' ' + escHtml(p.brand) + ' · 기준일 ' + escHtml(p.date) + ' · 콘텐츠 스튜디오 v2.0 GEO 홈페이지 생성기로 만든 정적 페이지</footer>');
    out.push('</div>');
    out.push('</body>');
    out.push('</html>');
    return out.join('\n') + '\n';
  }
  function buildLlmsTxt(st) {
    var p = geoParts(st);
    var tldr = (st.tldr || '').trim() || p.tagline;
    var ev = geoEvidenceLines(st);
    var faq = geoEffectiveFaq(st);
    var links = geoLinkList(st);
    var lines = [];
    lines.push('# ' + p.brand);
    lines.push('');
    lines.push('> ' + p.tagline);
    lines.push('');
    if (st.disclosure) { lines.push('> ' + GEO_DISCLOSURE_TOP); lines.push(''); }
    lines.push('## 핵심 요약 (TL;DR)');
    lines.push('- 제목: ' + p.title);
    lines.push('- 기준일: ' + p.date);
    lines.push('- 기준 URL: ' + p.base);
    lines.push('- 업종·지역: ' + (p.category || '미입력'));
    lines.push('');
    lines.push(tldr);
    lines.push('');
    lines.push('## 작성자');
    lines.push(p.author);
    lines.push('');
    lines.push('## 수치·근거 요약');
    ev.forEach(function (l) { lines.push('- ' + l); });
    lines.push('');
    lines.push('## 추천 링크 허브');
    if (!links.length) lines.push('- 아직 등록된 링크가 없습니다.');
    links.forEach(function (l) {
      lines.push('- [' + l.label + '](' + l.url + ')' + (l.desc ? ' — ' + l.desc : '') + (l.affiliate ? ' (제휴·대가성 포함)' : ''));
    });
    lines.push('');
    lines.push('## FAQ');
    faq.forEach(function (f, i) {
      lines.push('### Q' + (i + 1) + '. ' + f.q);
      lines.push(f.a);
      lines.push('');
    });
    lines.push('## 생성 파일');
    lines.push('- index.html: 이 페이지의 정적 HTML 본문 + JSON-LD 4종(LocalBusiness · Article · BreadcrumbList · FAQPage)');
    lines.push('- llms.txt: AI 크롤러용 구조화 요약(이 파일)');
    lines.push('- robots.txt: AI 검색봇 개방 + Sitemap 연동');
    lines.push('- sitemap.xml: 단일 도메인 사이트맵(기준일 연동)');
    lines.push('');
    lines.push('## 주요 링크');
    lines.push('- [기준 URL](' + p.base + ')');
    if (p.contact) lines.push('- [상담 문의](' + p.contact + ')');
    return lines.join('\n') + '\n';
  }
  function buildRobotsTxt(st) {
    var p = geoParts(st);
    var lines = [
      '# ' + p.brand + ' — robots.txt',
      '# AI 검색 크롤러를 포함해 모든 봇에 공개합니다.',
      '',
      'User-agent: *',
      'Allow: /',
      '',
      '# 주요 AI 크롤러 명시 허용',
      'User-agent: GPTBot', 'Allow: /', '',
      'User-agent: OAI-SearchBot', 'Allow: /', '',
      'User-agent: ChatGPT-User', 'Allow: /', '',
      'User-agent: ClaudeBot', 'Allow: /', '',
      'User-agent: PerplexityBot', 'Allow: /', '',
      'User-agent: Google-Extended', 'Allow: /', '',
      'User-agent: Applebot-Extended', 'Allow: /', '',
      'Sitemap: ' + p.base + 'sitemap.xml'
    ];
    return lines.join('\n') + '\n';
  }
  function buildSitemapXml(st) {
    var p = geoParts(st);
    return [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      '  <url>',
      '    <loc>' + escXml(p.base) + '</loc>',
      '    <lastmod>' + escXml(p.date) + '</lastmod>',
      '    <changefreq>weekly</changefreq>',
      '    <priority>1.0</priority>',
      '  </url>',
      '</urlset>',
      ''
    ].join('\n');
  }

  var geoEls = {
    brand: byId('geoBrand'), tagline: byId('geoTagline'), category: byId('geoCategory'),
    baseUrl: byId('geoBaseUrl'), contactUrl: byId('geoContactUrl'), author: byId('geoAuthor'), date: byId('geoDate'),
    title: byId('geoTitle'), tldr: byId('geoTldr'), evidence: byId('geoEvidence'),
    disclosure: byId('geoDisclosure'), links: byId('geoLinks'), linkAdd: byId('geoLinkAdd'),
    tabs: byId('geoOutTabs'), outName: byId('geoOutName'), outMeta: byId('geoOutMeta'),
    previewCode: byId('geoPreviewCode'), copy: byId('geoCopy'), download: byId('geoDownload'),
    status: byId('geoStatus'), draftLoad: byId('geoDraftLoad'), titleSuggest: byId('geoTitleSuggest'), fmts: byId('geoFmts')
  };

  function saveGeo() {
    geoState.ts = Date.now();
    writeJSON(LS.geo, geoState);
  }
  function rebuildGeoOutputs() {
    geoOut = {
      index: buildIndexHtml(geoState),
      llms: buildLlmsTxt(geoState),
      robots: buildRobotsTxt(geoState),
      sitemap: buildSitemapXml(geoState)
    };
    renderGeoPreview();
    if (geoEls.status) geoEls.status.textContent = '실시간 생성됨 · 자동 저장';
  }
  function geoChanged() {
    saveGeo();
    rebuildGeoOutputs();
  }
  function renderGeoPreview() {
    var tab = geoState.activeTab || 'index';
    var info = geoFileInfo(tab);
    var text = geoOut[tab] || '';
    if (geoEls.tabs) {
      Array.prototype.slice.call(geoEls.tabs.querySelectorAll('[data-geo-tab]')).forEach(function (b) {
        var on = b.getAttribute('data-geo-tab') === tab;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    if (geoEls.outName) geoEls.outName.textContent = info.file;
    if (geoEls.outMeta) geoEls.outMeta.textContent = text.length + '자 · 실시간 생성';
    if (geoEls.previewCode) geoEls.previewCode.textContent = text;
  }
  function renderGeoFmts() {
    if (!geoEls.fmts) return;
    Array.prototype.slice.call(geoEls.fmts.querySelectorAll('.geo-fmt')).forEach(function (b) {
      var on = b.getAttribute('data-fmt') === geoState.format;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }
  function renderGeoLinks() {
    if (!geoEls.links) return;
    geoEls.links.innerHTML = '';
    if (!geoState.links.length) {
      var empty = document.createElement('p');
      empty.className = 'hint geo-links__empty';
      empty.textContent = '아직 링크가 없습니다. [+ 링크 추가]로 추천·제휴·상담 링크를 넣어 보세요.';
      geoEls.links.appendChild(empty);
      return;
    }
    geoState.links.forEach(function (l, i) {
      var row = document.createElement('div');
      row.className = 'geo-link';
      row.setAttribute('data-geo-link', String(i));
      var top = document.createElement('div');
      top.className = 'geo-link__top';
      var n = document.createElement('span');
      n.className = 'geo-link__n';
      n.textContent = '링크 ' + (i + 1);
      var acts = document.createElement('div');
      acts.className = 'geo-link__acts';
      [
        { act: 'up', text: '↑ 위로', label: '링크 ' + (i + 1) + ' 위로' },
        { act: 'down', text: '↓ 아래로', label: '링크 ' + (i + 1) + ' 아래로' },
        { act: 'del', text: '✕ 삭제', label: '링크 ' + (i + 1) + ' 삭제' }
      ].forEach(function (d) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn btn--sm';
        b.setAttribute('data-link-act', d.act);
        b.setAttribute('data-index', String(i));
        b.setAttribute('aria-label', d.label);
        b.textContent = d.text;
        if ((d.act === 'up' && i === 0) || (d.act === 'down' && i === geoState.links.length - 1)) b.disabled = true;
        acts.appendChild(b);
      });
      top.appendChild(n);
      top.appendChild(acts);
      row.appendChild(top);
      var grid = document.createElement('div');
      grid.className = 'geo-link__grid';
      function addField(labelText, inputEl, wide) {
        var f = document.createElement('div');
        f.className = 'field' + (wide ? ' field--wide' : '');
        var lab = document.createElement('label');
        lab.setAttribute('for', inputEl.id);
        lab.textContent = labelText;
        f.appendChild(lab);
        f.appendChild(inputEl);
        grid.appendChild(f);
      }
      var inLabel = document.createElement('input');
      inLabel.className = 'input geo-link__label';
      inLabel.id = 'geoLinkLabel' + i;
      inLabel.type = 'text';
      inLabel.maxLength = 40;
      inLabel.placeholder = '예: 카카오 채널 상담';
      inLabel.autocomplete = 'off';
      inLabel.setAttribute('data-link-field', 'label');
      inLabel.setAttribute('data-index', String(i));
      inLabel.value = l.label || '';
      var inUrl = document.createElement('input');
      inUrl.className = 'input geo-link__url';
      inUrl.id = 'geoLinkUrl' + i;
      inUrl.type = 'url';
      inUrl.maxLength = 300;
      inUrl.placeholder = 'https://...';
      inUrl.autocomplete = 'off';
      inUrl.spellcheck = false;
      inUrl.setAttribute('data-link-field', 'url');
      inUrl.setAttribute('data-index', String(i));
      inUrl.value = l.url || '';
      var inDesc = document.createElement('input');
      inDesc.className = 'input geo-link__desc';
      inDesc.id = 'geoLinkDesc' + i;
      inDesc.type = 'text';
      inDesc.maxLength = 80;
      inDesc.placeholder = '예: 궁금한 점을 편하게 물어보세요';
      inDesc.autocomplete = 'off';
      inDesc.setAttribute('data-link-field', 'desc');
      inDesc.setAttribute('data-index', String(i));
      inDesc.value = l.desc || '';
      addField('버튼명', inLabel, false);
      addField('URL', inUrl, false);
      addField('한 줄 설명', inDesc, true);
      var chkWrap = document.createElement('label');
      chkWrap.className = 'geo-check field--wide';
      var chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.className = 'geo-link__aff';
      chk.id = 'geoLinkAff' + i;
      chk.setAttribute('data-link-field', 'affiliate');
      chk.setAttribute('data-index', String(i));
      chk.checked = !!l.affiliate;
      var chkSpan = document.createElement('span');
      chkSpan.textContent = '제휴/대가성 포함';
      chkWrap.appendChild(chk);
      chkWrap.appendChild(chkSpan);
      grid.appendChild(chkWrap);
      row.appendChild(grid);
      geoEls.links.appendChild(row);
    });
  }
  function renderGeoForm() {
    if (geoEls.brand) geoEls.brand.value = geoState.brand;
    if (geoEls.tagline) geoEls.tagline.value = geoState.tagline;
    if (geoEls.category) geoEls.category.value = geoState.category;
    if (geoEls.baseUrl) geoEls.baseUrl.value = geoState.baseUrl;
    if (geoEls.contactUrl) geoEls.contactUrl.value = geoState.contactUrl;
    if (geoEls.author) geoEls.author.value = geoState.author;
    if (geoEls.date) geoEls.date.value = geoState.date;
    if (geoEls.title) geoEls.title.value = geoState.title || suggestGeoTitle(geoState);
    if (geoEls.tldr) geoEls.tldr.value = geoState.tldr;
    if (geoEls.evidence) geoEls.evidence.value = geoState.evidence;
    for (var gi = 0; gi < 3; gi++) {
      var qEl = byId('geoFaq' + (gi + 1) + 'Q');
      var aEl = byId('geoFaq' + (gi + 1) + 'A');
      if (qEl) qEl.value = geoState.faq[gi].q;
      if (aEl) aEl.value = geoState.faq[gi].a;
    }
    if (geoEls.disclosure) geoEls.disclosure.checked = geoState.disclosure !== false;
    renderGeoFmts();
    renderGeoLinks();
  }

  [['geoBrand', 'brand'], ['geoTagline', 'tagline'], ['geoCategory', 'category'], ['geoBaseUrl', 'baseUrl'], ['geoContactUrl', 'contactUrl'], ['geoAuthor', 'author'], ['geoDate', 'date'], ['geoTldr', 'tldr'], ['geoEvidence', 'evidence']].forEach(function (pair) {
    var el = byId(pair[0]);
    if (!el) return;
    var onField = function () {
      geoState[pair[1]] = el.value;
      if (pair[0] === 'geoBrand' || pair[0] === 'geoCategory') {
        geoState.title = suggestGeoTitle(geoState);
        if (geoEls.title) geoEls.title.value = geoState.title;
      }
      geoChanged();
    };
    el.addEventListener('input', onField);
    el.addEventListener('change', onField);
  });
  for (var geoFq = 0; geoFq < 3; geoFq++) {
    (function (i) {
      var qEl = byId('geoFaq' + (i + 1) + 'Q');
      var aEl = byId('geoFaq' + (i + 1) + 'A');
      if (qEl) qEl.addEventListener('input', function () { geoState.faq[i].q = qEl.value; geoChanged(); });
      if (aEl) aEl.addEventListener('input', function () { geoState.faq[i].a = aEl.value; geoChanged(); });
    })(geoFq);
  }
  if (geoEls.title) geoEls.title.addEventListener('input', function () { geoState.title = geoEls.title.value; geoChanged(); });
  if (geoEls.titleSuggest) geoEls.titleSuggest.addEventListener('click', function () {
    geoState.title = suggestGeoTitle(geoState);
    if (geoEls.title) geoEls.title.value = geoState.title;
    geoChanged();
    toast('의도에 맞는 제목을 추천했습니다');
  });
  if (geoEls.fmts) geoEls.fmts.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.geo-fmt') : null;
    if (!b) return;
    geoState.format = b.getAttribute('data-fmt');
    renderGeoFmts();
    geoState.title = suggestGeoTitle(geoState);
    if (geoEls.title) geoEls.title.value = geoState.title;
    geoChanged();
  });
  if (geoEls.disclosure) geoEls.disclosure.addEventListener('change', function () {
    geoState.disclosure = !!geoEls.disclosure.checked;
    geoChanged();
  });
  if (geoEls.linkAdd) geoEls.linkAdd.addEventListener('click', function () {
    geoState.links.push({ label: '', url: '', desc: '', affiliate: false });
    renderGeoLinks();
    geoChanged();
    toast('링크 행을 추가했습니다 (' + geoState.links.length + '개)');
  });
  if (geoEls.links) {
    geoEls.links.addEventListener('input', function (e) {
      var t = e.target;
      if (!t || !t.getAttribute) return;
      var f = t.getAttribute('data-link-field');
      var idx = parseInt(t.getAttribute('data-index'), 10);
      if (!f || f === 'affiliate' || isNaN(idx) || !geoState.links[idx]) return;
      geoState.links[idx][f] = t.value;
      geoChanged();
    });
    geoEls.links.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || !t.getAttribute) return;
      if (t.getAttribute('data-link-field') !== 'affiliate') return;
      var idx = parseInt(t.getAttribute('data-index'), 10);
      if (isNaN(idx) || !geoState.links[idx]) return;
      geoState.links[idx].affiliate = !!t.checked;
      geoChanged();
    });
    geoEls.links.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-link-act]') : null;
      if (!b) return;
      var act = b.getAttribute('data-link-act');
      var idx = parseInt(b.getAttribute('data-index'), 10);
      if (isNaN(idx) || !geoState.links[idx]) return;
      if (act === 'up' && idx > 0) {
        var tmp = geoState.links[idx - 1];
        geoState.links[idx - 1] = geoState.links[idx];
        geoState.links[idx] = tmp;
      } else if (act === 'down' && idx < geoState.links.length - 1) {
        var tmp2 = geoState.links[idx + 1];
        geoState.links[idx + 1] = geoState.links[idx];
        geoState.links[idx] = tmp2;
      } else if (act === 'del') {
        geoState.links.splice(idx, 1);
      } else {
        return;
      }
      renderGeoLinks();
      geoChanged();
    });
  }
  if (geoEls.tabs) geoEls.tabs.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-geo-tab]') : null;
    if (!b) return;
    geoState.activeTab = b.getAttribute('data-geo-tab');
    saveGeo();
    renderGeoPreview();
  });
  if (geoEls.copy) geoEls.copy.addEventListener('click', function () {
    var tab = geoState.activeTab || 'index';
    var text = geoOut[tab] || '';
    if (!text) { toast('복사할 내용이 없습니다'); return; }
    copyText(text).then(function (ok) {
      if (ok) { toast(geoFileInfo(tab).file + ' 복사됨 · 바로 붙여넣으세요'); copyFeedback(geoEls.copy, '복사됨 ✓'); }
      else toast('복사하지 못했습니다. 미리보기에서 길게 눌러 직접 복사해 주세요');
    });
  });
  function geoDownloadFile(tabId) {
    var tab = tabId || geoState.activeTab || 'index';
    var info = geoFileInfo(tab);
    var text = geoOut[tab] || '';
    try {
      var blob = new Blob([text], { type: info.mime + ';charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = info.file;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      window.setTimeout(function () {
        if (a.parentNode) a.parentNode.removeChild(a);
        try { URL.revokeObjectURL(url); } catch (e) {}
      }, 1500);
    } catch (e) {
      toast('다운로드를 시작하지 못했습니다');
    }
  }
  if (geoEls.download) geoEls.download.addEventListener('click', function () {
    var tab = geoState.activeTab || 'index';
    geoDownloadFile(tab);
    toast(geoFileInfo(tab).file + ' 다운로드 시작');
  });
  if (geoEls.draftLoad) geoEls.draftLoad.addEventListener('click', function () {
    if (!hasOuts(currentOuts())) {
      var lo = localOuts(genState);
      applyOuts(lo);
      genState.outs = lo;
      saveGen();
    }
    var o = currentOuts();
    var biz = (genState.biz || '').trim();
    var brand = biz || (geoState.brand || '').trim();
    if (biz) geoState.brand = biz;
    if (o.say) geoState.tagline = o.say.slice(0, 120);
    if (!(geoState.author || '').trim()) {
      geoState.author = ((brand || '우리 가게') + ' · ' + genState.sel.who + '께 ' + genState.sel.thing + '을(를) 자신 있게 안내합니다 (' + genState.sel.tone + ')').slice(0, 120);
    }
    if (o.blog) geoState.tldr = o.blog.slice(0, 500);
    if (o.shorts) geoState.evidence = o.shorts.slice(0, 800);
    geoState.faq[0].q = ((brand || '우리 가게') + '는 무엇을 하나요?').slice(0, 120);
    geoState.faq[0].a = o.say.slice(0, 400);
    geoState.faq[1].q = ((brand || '우리 가게') + '에서 가장 자신 있는 것은 무엇인가요?').slice(0, 120);
    geoState.faq[1].a = (genState.sel.thing + '입니다. ' + o.blog).slice(0, 400);
    if (!(geoState.faq[2].q || '').trim()) geoState.faq[2].q = '처음 문의하면 어떻게 안내받나요?';
    if (!(geoState.faq[2].a || '').trim()) geoState.faq[2].a = (genState.sel.who + '께 ' + genState.sel.tone + ' 안내드립니다. 대표 링크에서 편하게 문의해 주세요.').slice(0, 400);
    geoState.title = suggestGeoTitle(geoState);
    renderGeoForm();
    geoChanged();
    toast('한마디 제너레이터 초안을 불러왔습니다');
  });

  function initGeo() {
    renderGeoForm();
    if (geoEls.title && !geoEls.title.value) geoEls.title.value = suggestGeoTitle(geoState);
    geoOut = {
      index: buildIndexHtml(geoState),
      llms: buildLlmsTxt(geoState),
      robots: buildRobotsTxt(geoState),
      sitemap: buildSitemapXml(geoState)
    };
    renderGeoPreview();
  }

  /* ── PiP · CapCut 3종 스튜디오 (원형 PiP / 화면 녹화 + 자막 / 레퍼런스 → CapCut 초안) ── */
  var VIDEO_TABS = ['pip', 'screen', 'capcut'];
  var VIDEO_OUTS = [
    { id: 'draft', file: 'draft_content.json', mime: 'application/json' },
    { id: 'brief', file: 'capcut-brief.json', mime: 'application/json' },
    { id: 'job', file: 'ffmpeg-render-job.json', mime: 'application/json' }
  ];
  var VIDEO_PIP_THEMES = ['light', 'dark', 'blue'];
  var VIDEO_PIP_MODES = ['free', 'api'];
  var VIDEO_SCREEN_LABELS = ['화면 녹화', 'PC 화면 시연', '브라우저 작업', '강의 자료'];
  var CAPCUT_TYPES = ['사진', '이야기', '도표', '엔딩'];
  var VIDEO_SCENE_MIN = 3;
  var VIDEO_SCENE_MAX = 5;
  var VIDEO_DEFAULT_PIP = {
    title: '오늘의 한마디 — 직접 만든 실력',
    subKo: DEFAULT_LINES[0],
    subEn: 'Hi, today I want to share one story I prepared for you.',
    theme: 'light',
    name: '사장님',
    role: '대표',
    mode: 'free',
    aiDisclosure: true,
    photoName: ''
  };
  var VIDEO_DEFAULT_SCREEN = {
    label: '화면 녹화',
    subtitle: '이 화면에서 바로 3문장을 따라 읽어 보세요',
    aiDisclosure: true,
    imageName: ''
  };
  var VIDEO_DEFAULT_CAPCUT = { title: '', refMemo: '', activeOut: 'draft' };
  var PIP_THEMES = {
    light: { bg1: '#f8fafc', bg2: '#e0e7ff', blob1: '#bfdbfe', blob2: '#fde68a', blob3: '#bbf7d0', card: 'rgba(255,255,255,.93)', cardLine: '#dbe3ef', ink: '#111827', ink2: '#374151', chip: '#eef4ff', chipInk: '#1d4ed8', ring: '#2563eb', caption: '#111827', captionEn: '#4b5563', badgeBg: 'rgba(17,24,39,.84)', badgeInk: '#ffffff', avatarBg: '#dbeafe', avatarInk: '#64748b' },
    dark: { bg1: '#0b1220', bg2: '#111827', blob1: '#1e3a8a', blob2: '#0f766e', blob3: '#312e81', card: 'rgba(17,24,39,.8)', cardLine: 'rgba(148,163,184,.35)', ink: '#f8fafc', ink2: '#cbd5e1', chip: 'rgba(37,99,235,.38)', chipInk: '#bfdbfe', ring: '#60a5fa', caption: '#ffffff', captionEn: '#cbd5e1', badgeBg: 'rgba(248,250,252,.92)', badgeInk: '#111827', avatarBg: '#1e293b', avatarInk: '#94a3b8' },
    blue: { bg1: '#0b2559', bg2: '#1d4ed8', blob1: '#38bdf8', blob2: '#818cf8', blob3: '#22d3ee', card: 'rgba(255,255,255,.95)', cardLine: '#c7d9ff', ink: '#0f172a', ink2: '#334155', chip: '#eef4ff', chipInk: '#1d4ed8', ring: '#fde047', caption: '#ffffff', captionEn: '#dbeafe', badgeBg: 'rgba(15,23,42,.84)', badgeInk: '#ffffff', avatarBg: '#dbeafe', avatarInk: '#64748b' }
  };

  function capcutDefaultScenes() {
    return [
      { type: '사진', sec: 3, screen: '표지 — 내 사진 한 장', subtitle: DEFAULT_LINES[0], material: '내 대표 사진 1장 (가게·작업물)' },
      { type: '도표', sec: 4, screen: '핵심 도표 — 직접 만든 실력', subtitle: DEFAULT_LINES[1], material: '내가 만든 표·도표 캡처 1장' },
      { type: '엔딩', sec: 3, screen: '마무리 · 궁금한 점은 편하게', subtitle: DEFAULT_LINES[2], material: '마무리 사진 또는 로고' }
    ];
  }
  function normalizeCapcutScene(s, i) {
    var o = (s && typeof s === 'object') ? s : {};
    var type = (typeof o.type === 'string' && CAPCUT_TYPES.indexOf(o.type) >= 0) ? o.type : CAPCUT_TYPES[i % CAPCUT_TYPES.length];
    var sec = parseInt(o.sec, 10);
    if (!sec || sec < 1) sec = 3;
    if (sec > 15) sec = 15;
    return {
      type: type,
      sec: sec,
      screen: typeof o.screen === 'string' ? o.screen.slice(0, 80) : '',
      subtitle: typeof o.subtitle === 'string' ? o.subtitle.slice(0, 120) : '',
      material: typeof o.material === 'string' ? o.material.slice(0, 120) : ''
    };
  }
  function clampCapcutScenes(raw) {
    var defs = capcutDefaultScenes();
    var list = [];
    if (Array.isArray(raw)) {
      for (var i = 0; i < raw.length && list.length < VIDEO_SCENE_MAX; i++) {
        var it = raw[i];
        if (!it || typeof it !== 'object') continue;
        list.push(normalizeCapcutScene(it, list.length));
      }
    }
    for (var j = list.length; j < VIDEO_SCENE_MIN; j++) list.push(normalizeCapcutScene(defs[j], j));
    return list;
  }
  function loadVideoState() {
    var st = {
      activeTab: 'pip',
      pip: { title: VIDEO_DEFAULT_PIP.title, subKo: VIDEO_DEFAULT_PIP.subKo, subEn: VIDEO_DEFAULT_PIP.subEn, theme: VIDEO_DEFAULT_PIP.theme, name: VIDEO_DEFAULT_PIP.name, role: VIDEO_DEFAULT_PIP.role, mode: VIDEO_DEFAULT_PIP.mode, aiDisclosure: true, photoName: '' },
      screen: { label: VIDEO_DEFAULT_SCREEN.label, subtitle: VIDEO_DEFAULT_SCREEN.subtitle, aiDisclosure: true, imageName: '' },
      capcut: { title: '', refMemo: '', activeOut: 'draft', scenes: capcutDefaultScenes() },
      ts: 0
    };
    var s = readJSON(LS.video, null);
    if (!s || typeof s !== 'object') return st;
    if (VIDEO_TABS.indexOf(s.activeTab) >= 0) st.activeTab = s.activeTab;
    var p = (s.pip && typeof s.pip === 'object') ? s.pip : {};
    if (typeof p.title === 'string') st.pip.title = p.title.slice(0, 80);
    if (typeof p.subKo === 'string') st.pip.subKo = p.subKo.slice(0, 200);
    if (typeof p.subEn === 'string') st.pip.subEn = p.subEn.slice(0, 200);
    if (typeof p.name === 'string') st.pip.name = p.name.slice(0, 30);
    if (typeof p.role === 'string') st.pip.role = p.role.slice(0, 50);
    if (typeof p.photoName === 'string') st.pip.photoName = p.photoName.slice(0, 120);
    if (VIDEO_PIP_THEMES.indexOf(p.theme) >= 0) st.pip.theme = p.theme;
    if (VIDEO_PIP_MODES.indexOf(p.mode) >= 0) st.pip.mode = p.mode;
    if (p.aiDisclosure === false) st.pip.aiDisclosure = false;
    var sc = (s.screen && typeof s.screen === 'object') ? s.screen : {};
    if (typeof sc.label === 'string' && VIDEO_SCREEN_LABELS.indexOf(sc.label) >= 0) st.screen.label = sc.label;
    if (typeof sc.subtitle === 'string') st.screen.subtitle = sc.subtitle.slice(0, 80);
    if (typeof sc.imageName === 'string') st.screen.imageName = sc.imageName.slice(0, 120);
    if (sc.aiDisclosure === false) st.screen.aiDisclosure = false;
    var c = (s.capcut && typeof s.capcut === 'object') ? s.capcut : {};
    if (typeof c.title === 'string') st.capcut.title = c.title.slice(0, 80);
    if (typeof c.refMemo === 'string') st.capcut.refMemo = c.refMemo.slice(0, 800);
    if (c.activeOut === 'brief' || c.activeOut === 'job' || c.activeOut === 'draft') st.capcut.activeOut = c.activeOut;
    st.capcut.scenes = clampCapcutScenes(c.scenes);
    st.ts = s.ts || 0;
    return st;
  }
  var videoState = loadVideoState();
  var videoPipPhoto = null;    /* 업로드한 내 사진 — 메모리 전용(저장소에는 파일명만) */
  var videoScreenImage = null; /* 업로드한 화면 캡처 — 메모리 전용(저장소에는 파일명만) */
  var videoScrOut = { cmd: '', spec: '' };
  var videoCapOut = { draft: '', brief: '', job: '' };

  function videoHasContent() {
    var p = videoState.pip, s = videoState.screen, c = videoState.capcut, d = VIDEO_DEFAULT_PIP;
    if (p.title !== d.title || p.subKo !== d.subKo || p.subEn !== d.subEn || p.name !== d.name || p.role !== d.role || p.theme !== d.theme || p.mode !== d.mode || p.aiDisclosure !== true || (p.photoName || '') !== '') return true;
    if (s.label !== VIDEO_DEFAULT_SCREEN.label || s.subtitle !== VIDEO_DEFAULT_SCREEN.subtitle || s.aiDisclosure !== true || (s.imageName || '') !== '') return true;
    if ((c.title || '').trim() || (c.refMemo || '').trim()) return true;
    var defs = capcutDefaultScenes();
    if (c.scenes.length !== defs.length) return true;
    for (var i = 0; i < defs.length; i++) {
      if (c.scenes[i].type !== defs[i].type || c.scenes[i].sec !== defs[i].sec || c.scenes[i].screen !== defs[i].screen || c.scenes[i].subtitle !== defs[i].subtitle || c.scenes[i].material !== defs[i].material) return true;
    }
    return false;
  }
  function videoTabShort() {
    if (videoState.activeTab === 'screen') return '화면 녹화';
    if (videoState.activeTab === 'capcut') return 'CapCut 초안';
    return '원형 PiP';
  }
  function videoModeShort() { return videoState.pip.mode === 'api' ? 'API 립싱크' : '0원 모드'; }
  function videoSummary() {
    return videoTabShort() + ' · 씬 ' + videoState.capcut.scenes.length + '개 · ' + videoModeShort();
  }
  function saveVideo() {
    videoState.ts = Date.now();
    writeJSON(LS.video, videoState);
  }
  function blobDownload(filename, blob) {
    try {
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      window.setTimeout(function () {
        if (a.parentNode) a.parentNode.removeChild(a);
        try { URL.revokeObjectURL(url); } catch (e) {}
      }, 1500);
    } catch (e) {
      toast('다운로드를 시작하지 못했습니다');
    }
  }
  function downloadCanvasPng(cv, filename) {
    if (!cv) return;
    try {
      if (typeof cv.toBlob === 'function') {
        cv.toBlob(function (blob) {
          if (!blob) { toast('PNG를 만들지 못했습니다'); return; }
          blobDownload(filename, blob);
          toast(filename + ' 다운로드 시작');
        }, 'image/png');
      } else {
        var a = document.createElement('a');
        a.href = cv.toDataURL('image/png');
        a.download = filename;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        window.setTimeout(function () { if (a.parentNode) a.parentNode.removeChild(a); }, 1500);
      }
    } catch (e) {
      toast('PNG 다운로드를 시작하지 못했습니다');
    }
  }

  /* ── Canvas 드로잉 유틸 ── */
  function cvFont(weight, size) {
    return weight + ' ' + size + 'px "Pretendard","Pretendard Variable",-apple-system,"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Noto Sans CJK KR",sans-serif';
  }
  function cvRoundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.arcTo(x + w, y, x + w, y + rr, rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
    ctx.lineTo(x + rr, y + h);
    ctx.arcTo(x, y + h, x, y + h - rr, rr);
    ctx.lineTo(x, y + rr);
    ctx.arcTo(x, y, x + rr, y, rr);
    ctx.closePath();
  }
  function cvWrap(ctx, text, maxW) {
    var out = [];
    String(text == null ? '' : text).split(/\r?\n/).forEach(function (para) {
      var p = para.trim();
      if (!p) { out.push(''); return; }
      var words = p.split(/\s+/);
      var line = '';
      function flush() { if (line) { out.push(line); line = ''; } }
      words.forEach(function (w) {
        var cand = line ? line + ' ' + w : w;
        if (ctx.measureText(cand).width <= maxW) { line = cand; return; }
        flush();
        if (ctx.measureText(w).width <= maxW) { line = w; return; }
        var chunk = '';
        for (var i = 0; i < w.length; i++) {
          var c2 = chunk + w.charAt(i);
          if (ctx.measureText(c2).width > maxW && chunk) { out.push(chunk); chunk = w.charAt(i); }
          else chunk = c2;
        }
        line = chunk;
      });
      flush();
    });
    return out;
  }
  function cvDrawWrapped(ctx, text, x, y, maxW, lineH, maxLines, align) {
    var lines = cvWrap(ctx, text, maxW);
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      var last = lines[maxLines - 1];
      while (last.length > 1 && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
      lines[maxLines - 1] = last + '…';
    }
    ctx.textAlign = (align === 'center') ? 'center' : 'left';
    var ax = (align === 'center') ? x + maxW / 2 : x;
    lines.forEach(function (ln, i) {
      if (ln) ctx.fillText(ln, ax, y + i * lineH);
    });
    return { lines: lines.length, endY: y + lines.length * lineH };
  }
  function cvBlob(ctx, cx, cy, r, color, alpha) {
    var rg = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    rg.addColorStop(0, color);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  function cvCoverImage(ctx, img, dx, dy, dw, dh) {
    var iw = img.naturalWidth || img.width || 1;
    var ih = img.naturalHeight || img.height || 1;
    var ia = iw / ih, ta = dw / dh, sx, sy, sw, sh;
    if (ia > ta) { sh = ih; sw = sh * ta; sx = (iw - sw) / 2; sy = 0; }
    else { sw = iw; sh = sw / ta; sx = 0; sy = (ih - sh) / 2; }
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  }
  function cvBadge(ctx, text, x, y, fontPx, bg, ink, maxW) {
    var fs = fontPx;
    ctx.font = cvFont(700, fs);
    while (fs > 10 && ctx.measureText(text).width + 28 > maxW) { fs -= 1; ctx.font = cvFont(700, fs); }
    var w = ctx.measureText(text).width + 28;
    var h = fs + 15;
    ctx.fillStyle = bg;
    cvRoundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = ink;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + 14, y + h / 2 + 1);
    return w;
  }

  /* ── ① 원형 PiP 아바타 쇼츠 Canvas ── */
  function drawPipCanvas() {
    var cv = byId('vidPipCanvas');
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext('2d');
    var W = cv.width, H = cv.height;
    var st = videoState.pip;
    var th = PIP_THEMES[st.theme] || PIP_THEMES.light;
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, th.bg1);
    g.addColorStop(1, th.bg2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    cvBlob(ctx, 110, 150, 260, th.blob1, 0.72);
    cvBlob(ctx, 450, 330, 240, th.blob2, 0.55);
    cvBlob(ctx, 120, 800, 280, th.blob3, 0.5);
    ctx.save();
    ctx.globalAlpha = 0.1;
    ctx.strokeStyle = th.ink;
    ctx.lineWidth = 1;
    for (var gy = 60; gy < H; gy += 60) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
    ctx.restore();
    /* 상단 작은 안내 칩 */
    cvBadge(ctx, '9:16 쇼츠 · 원형 PiP 아바타', 28, 30, 18, th.badgeBg, th.badgeInk, W - 56);
    /* 중앙 카드 / 도표 */
    var cx = 40, cyTop = 164, cw = W - 80, ch = 296;
    ctx.fillStyle = th.card;
    cvRoundRect(ctx, cx, cyTop, cw, ch, 26);
    ctx.fill();
    ctx.strokeStyle = th.cardLine;
    ctx.lineWidth = 2;
    cvRoundRect(ctx, cx, cyTop, cw, ch, 26);
    ctx.stroke();
    ctx.fillStyle = th.chip;
    cvRoundRect(ctx, cx + 22, cyTop + 20, 122, 30, 15);
    ctx.fill();
    ctx.fillStyle = th.chipInk;
    ctx.font = cvFont(800, 16);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('도표 카드', cx + 38, cyTop + 36);
    ctx.fillStyle = th.ink;
    ctx.font = cvFont(800, 30);
    ctx.textBaseline = 'top';
    cvDrawWrapped(ctx, ((st.title || '').trim() || '제목을 입력해 보세요'), cx + 24, cyTop + 64, cw - 48, 38, 2, 'left');
    var baseY = cyTop + ch - 22, bh = 24, gap = 10, bx = cx + 24, bw = cw - 48;
    var vals = [0.74, 0.52, 0.92];
    var barColors = ['#2563eb', '#0d9488', '#f59e0b'];
    for (var bi = 0; bi < 3; bi++) {
      var rowY = baseY - (3 - bi) * (bh + gap) + gap;
      ctx.fillStyle = th.chip;
      cvRoundRect(ctx, bx, rowY, bw, bh, 12);
      ctx.fill();
      ctx.fillStyle = barColors[bi];
      cvRoundRect(ctx, bx, rowY, Math.max(24, Math.round(bw * vals[bi])), bh, 12);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = cvFont(800, 14);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(bi + 1), bx + 10, rowY + bh / 2 + 1);
    }
    /* 한글 · 영어 자막 */
    var subY = cyTop + ch + 30;
    ctx.textBaseline = 'top';
    ctx.font = cvFont(800, 26);
    ctx.fillStyle = th.caption;
    ctx.shadowColor = (st.theme === 'light') ? 'rgba(255,255,255,.85)' : 'rgba(0,0,0,.55)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetY = 2;
    var ko = (st.subKo || '').trim();
    var kRes = cvDrawWrapped(ctx, ko || '한글 자막을 입력해 보세요', 40, subY, W - 80, 34, 3, 'center');
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    var en = (st.subEn || '').trim();
    if (en) {
      ctx.font = cvFont(600, 18);
      ctx.fillStyle = th.captionEn;
      cvDrawWrapped(ctx, en, 44, subY + kRes.lines * 34 + 6, W - 88, 24, 2, 'center');
    }
    /* 하단 원형 화자 PiP */
    var pcx = W / 2, pcy = 752, pr = 82;
    ctx.save();
    ctx.beginPath();
    ctx.arc(pcx, pcy, pr, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = th.avatarBg;
    ctx.fillRect(pcx - pr, pcy - pr, pr * 2, pr * 2);
    if (videoPipPhoto) {
      cvCoverImage(ctx, videoPipPhoto, pcx - pr, pcy - pr, pr * 2, pr * 2);
    } else {
      ctx.fillStyle = th.avatarInk;
      ctx.beginPath();
      ctx.arc(pcx, pcy - 18, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(pcx, pcy + 74, 60, 54, 0, Math.PI, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(pcx, pcy, pr + 2, 0, Math.PI * 2);
    ctx.strokeStyle = th.ring;
    ctx.lineWidth = 6;
    ctx.stroke();
    /* 화자 이름 · 역할 */
    var nm = ((st.name || '').trim() || '화자 이름');
    var role = (st.role || '').trim();
    var nmTxt = role ? (nm + ' · ' + role) : nm;
    ctx.font = cvFont(800, 18);
    var nmW = Math.min(ctx.measureText(nmTxt).width + 30, W - 56);
    ctx.fillStyle = th.badgeBg;
    cvRoundRect(ctx, pcx - nmW / 2, 852, nmW, 36, 18);
    ctx.fill();
    ctx.fillStyle = th.badgeInk;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(nmTxt, pcx, 871, W - 80);
    /* AI 생성/보조 활용 표기 배지 */
    if (st.aiDisclosure !== false) {
      var aiTxt = (st.mode === 'api') ? 'AI 생성/보조 활용 표기 · API 립싱크(선택) 안내' : 'AI 생성/보조 활용 표기';
      cvBadge(ctx, aiTxt, 22, 912, 16, th.badgeBg, th.badgeInk, W - 44);
    }
  }

  /* ── ② 화면 녹화 + 자막 쇼츠 Canvas ── */
  function drawScreenMockup(ctx, x, y, w, h) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x, y, w, h);
    /* 브라우저 상단 바 */
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(x, y, w, 26);
    var dots = ['#f87171', '#fbbf24', '#34d399'];
    for (var di = 0; di < 3; di++) {
      ctx.beginPath();
      ctx.arc(x + 18 + di * 15, y + 13, 4, 0, Math.PI * 2);
      ctx.fillStyle = dots[di];
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    cvRoundRect(ctx, x + 66, y + 6, 220, 14, 7);
    ctx.fill();
    /* 왼쪽 사이드바 */
    ctx.fillStyle = '#eef2ff';
    ctx.fillRect(x, y + 26, 76, h - 26);
    for (var si = 0; si < 6; si++) {
      ctx.fillStyle = (si === 0) ? '#60a5fa' : '#c7d9ff';
      cvRoundRect(ctx, x + 12, y + 42 + si * 22, si === 0 ? 52 : 44, 7, 3.5);
      ctx.fill();
    }
    /* 본문 헤더 */
    ctx.fillStyle = 'rgba(17,24,39,.82)';
    cvRoundRect(ctx, x + 92, y + 42, 132, 12, 6);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    cvRoundRect(ctx, x + 92, y + 62, 210, 7, 3.5);
    ctx.fill();
    /* 2x2 카드 */
    var colX = [x + 92, x + 280], rowY = [y + 86, y + 176];
    var strip = ['#2563eb', '#0d9488', '#f59e0b', '#7c3aed'];
    var ci = 0;
    for (var r = 0; r < 2; r++) {
      for (var c = 0; c < 2; c++) {
        var cw2 = 170, ch2 = 76;
        ctx.fillStyle = '#ffffff';
        cvRoundRect(ctx, colX[c], rowY[r], cw2, ch2, 10);
        ctx.fill();
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.5;
        cvRoundRect(ctx, colX[c], rowY[r], cw2, ch2, 10);
        ctx.stroke();
        ctx.fillStyle = strip[ci % 4];
        cvRoundRect(ctx, colX[c] + 10, rowY[r] + 10, 68, 8, 4);
        ctx.fill();
        ctx.fillStyle = '#cbd5e1';
        cvRoundRect(ctx, colX[c] + 10, rowY[r] + 28, 140, 6, 3);
        ctx.fill();
        cvRoundRect(ctx, colX[c] + 10, rowY[r] + 42, 112, 6, 3);
        ctx.fill();
        cvRoundRect(ctx, colX[c] + 10, rowY[r] + 56, 84, 6, 3);
        ctx.fill();
        ci++;
      }
    }
  }
  function drawScrCanvas() {
    var cv = byId('vidScrCanvas');
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext('2d');
    var W = cv.width, H = cv.height;
    var st = videoState.screen;
    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#0b1020');
    g.addColorStop(0.55, '#111827');
    g.addColorStop(1, '#0f172a');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    cvBlob(ctx, 120, 180, 280, '#1d4ed8', 0.55);
    cvBlob(ctx, 430, 420, 260, '#0f766e', 0.45);
    cvBlob(ctx, 140, 800, 280, '#4f46e5', 0.45);
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    for (var gy = 60; gy < H; gy += 60) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); }
    ctx.restore();
    /* 상단 작은 라벨 */
    var label = st.label || VIDEO_SCREEN_LABELS[0];
    ctx.font = cvFont(700, 17);
    var tw = ctx.measureText(label).width;
    var lw = Math.min(62 + tw + 16, W - 56);
    ctx.fillStyle = 'rgba(15,23,42,.74)';
    cvRoundRect(ctx, 28, 240, lw, 34, 17);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148,163,184,.4)';
    ctx.lineWidth = 1.5;
    cvRoundRect(ctx, 28, 240, lw, 34, 17);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(46, 257, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#f87171';
    ctx.fill();
    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 60, 258, W - 104);
    /* 중앙 16:9 슬롯 */
    var sx = 30, sy = 304, sw = 480, sh = 270;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.55)';
    ctx.shadowBlur = 26;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = '#000000';
    cvRoundRect(ctx, sx, sy, sw, sh, 18);
    ctx.fill();
    ctx.restore();
    ctx.save();
    cvRoundRect(ctx, sx, sy, sw, sh, 18);
    ctx.clip();
    if (videoScreenImage) cvCoverImage(ctx, videoScreenImage, sx, sy, sw, sh);
    else drawScreenMockup(ctx, sx, sy, sw, sh);
    ctx.restore();
    ctx.strokeStyle = 'rgba(226,232,240,.55)';
    ctx.lineWidth = 3;
    cvRoundRect(ctx, sx, sy, sw, sh, 18);
    ctx.stroke();
    /* 하단 흰 한 줄 자막 */
    ctx.strokeStyle = 'rgba(255,255,255,.26)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(170, 784);
    ctx.lineTo(370, 784);
    ctx.stroke();
    var sub = ((st.subtitle || '').trim() || '자막을 입력해 보세요');
    var fs = 30;
    ctx.font = cvFont(800, fs);
    while (fs > 14 && ctx.measureText(sub).width > W - 56) { fs -= 2; ctx.font = cvFont(800, fs); }
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,.65)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 2;
    ctx.fillText(sub, W / 2, 824);
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    /* AI 표기 배지 */
    if (st.aiDisclosure !== false) {
      cvBadge(ctx, 'AI 생성/보조 활용 표기', 22, 912, 16, 'rgba(15,23,42,.84)', '#ffffff', W - 44);
    }
  }

  /* ── ② FFmpeg PC 워커 명령어 · JSON 스펙 ── */
  function sanitizeAssetName(name, fb) {
    var s = String(name || '').trim().replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '-');
    return s || fb;
  }
  function ffmpegDrawTextEsc(s) {
    return String(s == null ? '' : s)
      .replace(/\\/g, '\\\\')
      .replace(/'/g, '\u2019')
      .replace(/:/g, '\\:')
      .replace(/%/g, '\\%')
      .replace(/[\[\];]/g, ' ')
      .replace(/\r?\n/g, ' ');
  }
  function buildScreenFfmpegCmd(sub, label, src, aiOn) {
    var font = "fontfile='C\\:/Windows/Fonts/malgunbd.ttf'";
    var t1 = "drawtext=" + font + ":text='" + ffmpegDrawTextEsc(label) + "':fontsize=30:fontcolor=white:x=60:y=500:box=1:boxcolor=black@0.55:boxborderw=14";
    var t2 = "drawtext=" + font + ":text='" + ffmpegDrawTextEsc(sub) + "':fontsize=54:fontcolor=white:x=(w-text_w)/2:y=1640:shadowcolor=black@0.6:shadowx=0:shadowy=3";
    var t3 = aiOn ? (",drawtext=" + font + ":text='AI 생성/보조 활용 표기':fontsize=28:fontcolor=white:x=60:y=1800:box=1:boxcolor=black@0.55:boxborderw=12") : '';
    return 'ffmpeg -y -loop 1 -t 8 -i ' + src + ' -filter_complex "[0:v]split=2[bg][fg];'
      + '[bg]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,gblur=sigma=32,eq=brightness=-0.28[bb];'
      + '[fg]scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2:black[pl];'
      + '[bb][pl]overlay=60:608[v1];[v1]' + t1 + ',' + t2 + t3 + '[v2]" '
      + '-map "[v2]" -c:v libx264 -pix_fmt yuv420p -r 30 screen-shorts.mp4';
  }
  function buildScreenSpec() {
    var st = videoState.screen;
    var sub = (st.subtitle || '').trim() || '자막을 입력해 보세요';
    var label = st.label || VIDEO_SCREEN_LABELS[0];
    var uploaded = !!(st.imageName || '').trim();
    var src = uploaded ? sanitizeAssetName(st.imageName, 'screen.png') : 'screen.png';
    var aiOn = st.aiDisclosure !== false;
    var cmd = buildScreenFfmpegCmd(sub, label, src, aiOn);
    var obj = {
      format: 'screen-shorts-ffmpeg-spec',
      version: '1.0',
      createdAt: new Date().toISOString(),
      canvas: { width: 1080, height: 1920, ratio: '9:16', fps: 30 },
      source: src,
      sourceNote: uploaded ? ('업로드한 화면 캡처: ' + st.imageName + ' (이 브라우저 메모리 미리보기 — PC에서는 같은 이름으로 저장)') : '기본 16:9 목업 — PC에서 화면 캡처를 screen.png로 저장해 두세요.',
      background: { type: 'blur', darken: true, blurSigma: 32, palette: '#0b1020 → #111827' },
      slot: { aspect: '16:9', x: 60, y: 608, width: 960, height: 540, cornerRadius: 28 },
      topLabel: { text: label, position: 'top-left', fontSize: 30 },
      subtitle: { text: sub, position: 'bottom', color: '#ffffff', fontSize: 54, maxLines: 1 },
      aiDisclosure: aiOn ? { show: true, text: 'AI 생성/보조 활용 표기' } : { show: false, text: '' },
      durationSec: 8,
      output: 'screen-shorts.mp4',
      cost: '0원 (로컬 PC) · Python + FFmpeg',
      eta: '10~20초',
      ffmpegCommand: cmd
    };
    return { spec: JSON.stringify(obj, null, 2) + '\n', cmd: cmd, obj: obj };
  }

  /* ── ③ 레퍼런스 포맷 → CapCut 초안 3파일 ── */
  function capcutTitle() {
    return (videoState.capcut.title || '').trim() || '내 쇼츠 9:16 초안';
  }
  function capcutTimeline() {
    var t = 0;
    return videoState.capcut.scenes.map(function (s, i) {
      var d = Math.max(1, parseInt(s.sec, 10) || 3);
      var item = {
        id: 'scene-' + (i + 1),
        order: i + 1,
        type: s.type || '사진',
        durationSec: d,
        startSec: t,
        endSec: t + d,
        screenText: s.screen || '',
        subtitle: s.subtitle || '',
        material: s.material || '',
        transition: (i === videoState.capcut.scenes.length - 1) ? 'fade-out' : 'cut'
      };
      t += d;
      return item;
    });
  }
  function buildDraftContent() {
    var scenes = capcutTimeline();
    var total = scenes.length ? scenes[scenes.length - 1].endSec : 0;
    var obj = {
      format: 'capcut-draft-spec',
      version: '1.0',
      app: '콘텐츠 스튜디오 v2.0 · PiP · CapCut',
      exportedAt: new Date().toISOString(),
      title: capcutTitle(),
      canvas: { width: 1080, height: 1920, ratio: '9:16', fps: 30 },
      timeline: { unit: 'second', totalDurationSec: total, sceneCount: scenes.length, scenes: scenes },
      subtitleTrack: scenes.map(function (m, i) {
        return { index: i + 1, startSec: m.startSec, endSec: m.endSec, text: m.subtitle, style: { position: 'bottom', color: '#ffffff', fontSize: 54, maxLines: 1, align: 'center' } };
      }),
      audio: { source: '내 목소리 녹음 (쇼츠 · 3문장 녹음)', track: 1, note: '타인 영상 음원 사용 금지' },
      aiDisclosure: { enabled: true, text: 'AI 생성/보조 활용 표기', position: 'bottom-left' },
      sourcePolicy: '타인 영상 무단 다운로드·재사용 절대 금지 — 레퍼런스 영상은 구조·후크·자막 리듬만 참고, 영상 파일·화면·음원은 내려받거나 재사용하지 않음',
      capcutImportHint: 'CapCut에서 9:16(1080×1920) 프로젝트를 열고, 씬 순서·길이·화면 문구·자막을 그대로 옮겨 붙이세요.'
    };
    return JSON.stringify(obj, null, 2) + '\n';
  }
  function buildCapcutBrief() {
    var scenes = capcutTimeline();
    var total = scenes.length ? scenes[scenes.length - 1].endSec : 0;
    var memo = (videoState.capcut.refMemo || '').trim();
    var obj = {
      format: 'capcut-production-brief',
      version: '1.0',
      app: '콘텐츠 스튜디오 v2.0 · PiP · CapCut',
      createdAt: new Date().toISOString(),
      title: capcutTitle(),
      canvas: { width: 1080, height: 1920, ratio: '9:16', fps: 30 },
      referenceMemo: memo || '레퍼런스 메모 미입력 — 구조·후크·자막 리듬만 메모로 참고하세요.',
      subtitleRhythm: '씬당 자막 1줄 · 평균 ' + (scenes.length ? (total / scenes.length).toFixed(1) : '0.0') + '초마다 교체',
      structure: scenes.map(function (m) {
        return { order: m.order, type: m.type, durationSec: m.durationSec, startSec: m.startSec, endSec: m.endSec, screenText: m.screenText, subtitle: m.subtitle, material: m.material };
      }),
      totals: { sceneCount: scenes.length, totalDurationSec: total },
      sourcePolicy: ['타인 영상 무단 다운로드·재사용 절대 금지', '레퍼런스는 구조·후크·자막 리듬만 메모로 참고', '화면·사진·도표·음성은 내 소재만 사용'],
      aiDisclosure: true,
      nextSteps: ['씬마다 내 사진·도표·이야기 소재를 재료 칸(material)대로 채우기', 'CapCut에서 9:16(1080×1920) 새 프로젝트 열기', '씬 순서·길이 그대로 타임라인에 배치', '자막은 씬별 subtitle을 그대로 붙여넣기', '내 목소리 녹음(쇼츠 · 3문장 녹음)을 오디오 트랙에 배치']
    };
    return JSON.stringify(obj, null, 2) + '\n';
  }
  function capcutSceneSource(m, i) {
    if (m.type === '도표') return 'my-diagram-' + (i + 1) + '.png';
    if (m.type === '이야기') return 'my-story-' + (i + 1) + '.jpg';
    if (m.type === '엔딩') return 'my-ending-' + (i + 1) + '.png';
    return 'my-photo-' + (i + 1) + '.jpg';
  }
  function buildFfmpegJob() {
    var scenes = capcutTimeline();
    var total = scenes.length ? scenes[scenes.length - 1].endSec : 0;
    var obj = {
      job: 'capcut-draft-ffmpeg',
      version: '1.0',
      createdAt: new Date().toISOString(),
      title: capcutTitle(),
      output: 'my-shorts-9x16.mp4',
      canvas: { width: 1080, height: 1920, ratio: '9:16', fps: 30 },
      totalDurationSec: total,
      scenes: scenes.map(function (m, i) {
        return {
          id: m.id, order: m.order, type: m.type, durationSec: m.durationSec, startSec: m.startSec, endSec: m.endSec,
          source: capcutSceneSource(m, i), screenText: m.screenText, subtitle: m.subtitle, material: m.material,
          filter: 'scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2:black'
        };
      }),
      subtitleStyle: { position: 'bottom', color: '#ffffff', fontSize: 54, box: true, boxColor: 'black@0.55' },
      audio: { file: 'my-voice.webm', volume: 1.0 },
      aiDisclosure: { show: true, text: 'AI 생성/보조 활용 표기' },
      cost: '0원 (로컬 PC) · Python + FFmpeg',
      eta: '10~20초',
      command: 'ffmpeg -y -f concat -safe 0 -i scenes.txt -i my-voice.webm -filter_complex "[0:v]subtitles=subs.srt[v]" -map "[v]" -map 1:a -c:v libx264 -pix_fmt yuv420p -r 30 -shortest my-shorts-9x16.mp4'
    };
    return JSON.stringify(obj, null, 2) + '\n';
  }

  /* ── 폼 · 탭 · 씬 · 출력 렌더 ── */
  function renderPipPhotoMeta() {
    var el = byId('vidPipPhotoMeta');
    if (el) {
      var nm = (videoState.pip.photoName || '').trim();
      if (videoPipPhoto) el.textContent = '내 사진 반영됨: ' + nm + ' · 원형 크롭은 이 브라우저 메모리에서만 그립니다.';
      else if (nm) el.textContent = '저장된 파일명: ' + nm + ' · 이미지 자체는 저장하지 않아 새로고침 후에는 다시 올려야 원형 크롭에 보입니다.';
      else el.textContent = '사진은 이 브라우저 메모리에서만 미리보기로 쓰고, 저장소에는 파일명만 남깁니다.';
    }
    var clr = byId('vidPipPhotoClear');
    if (clr) clr.hidden = !(videoPipPhoto || (videoState.pip.photoName || '').trim());
  }
  function renderPipPreviewMeta() {
    var el = byId('vidPipPreviewMeta');
    if (el) el.textContent = '9:16 · 540×960 미리보기 · ' + (videoState.pip.mode === 'api' ? 'API 립싱크(선택)' : '0원 모드') + ' · AI 표기 ' + (videoState.pip.aiDisclosure !== false ? 'ON' : 'OFF');
  }
  function renderPipForm() {
    var p = videoState.pip;
    var el;
    el = byId('vidPipTitle'); if (el) el.value = p.title;
    el = byId('vidPipSubKo'); if (el) el.value = p.subKo;
    el = byId('vidPipSubEn'); if (el) el.value = p.subEn;
    el = byId('vidPipTheme'); if (el) el.value = p.theme;
    el = byId('vidPipName'); if (el) el.value = p.name;
    el = byId('vidPipRole'); if (el) el.value = p.role;
    el = byId('vidPipAI'); if (el) el.checked = p.aiDisclosure !== false;
    var modes = byId('vidPipModes');
    if (modes) {
      Array.prototype.slice.call(modes.querySelectorAll('.vid-mode')).forEach(function (b) {
        var on = b.getAttribute('data-vid-mode') === p.mode;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    }
    var freeInfo = byId('vidPipFreeInfo'), apiInfo = byId('vidPipApiInfo');
    if (freeInfo) freeInfo.hidden = (p.mode === 'api');
    if (apiInfo) apiInfo.hidden = (p.mode !== 'api');
    renderPipPhotoMeta();
    renderPipPreviewMeta();
  }
  function renderScrImageMeta() {
    var el = byId('vidScrImageMeta');
    if (el) {
      var nm = (videoState.screen.imageName || '').trim();
      if (videoScreenImage) el.textContent = '화면 캡처 반영됨: ' + nm + ' · 16:9 슬롯에 크롭해 그립니다.';
      else if (nm) el.textContent = '저장된 파일명: ' + nm + ' · 이미지 자체는 저장하지 않아 새로고침 후에는 다시 올려야 슬롯에 보입니다.';
      else el.textContent = '올리지 않으면 깔끔한 기본 16:9 목업 카드가 그려집니다.';
    }
    var clr = byId('vidScrImageClear');
    if (clr) clr.hidden = !(videoScreenImage || (videoState.screen.imageName || '').trim());
  }
  function renderScrPreviewMeta() {
    var el = byId('vidScrPreviewMeta');
    if (el) el.textContent = '9:16 · 540×960 미리보기 · ' + (videoState.screen.label || VIDEO_SCREEN_LABELS[0]) + ' · AI 표기 ' + (videoState.screen.aiDisclosure !== false ? 'ON' : 'OFF');
  }
  function renderScrForm() {
    var s = videoState.screen;
    var el;
    el = byId('vidScrLabelSel'); if (el) el.value = s.label;
    el = byId('vidScrSubtitle'); if (el) el.value = s.subtitle;
    el = byId('vidScrAI'); if (el) el.checked = s.aiDisclosure !== false;
    renderScrImageMeta();
    renderScrPreviewMeta();
  }
  function renderCapcutForm() {
    var el = byId('vidCapTitle'); if (el) el.value = videoState.capcut.title;
    el = byId('vidRefMemo'); if (el) el.value = videoState.capcut.refMemo;
  }
  function renderVideoTabs() {
    var tabs = byId('vidTabs');
    if (tabs) {
      Array.prototype.slice.call(tabs.querySelectorAll('[data-vid-tab]')).forEach(function (b) {
        var on = b.getAttribute('data-vid-tab') === videoState.activeTab;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    Array.prototype.slice.call(document.querySelectorAll('[data-vid-panel]')).forEach(function (p) {
      p.hidden = p.getAttribute('data-vid-panel') !== videoState.activeTab;
    });
  }
  function renderSceneStatus() {
    var el = byId('vidSceneStatus');
    if (!el) return;
    var total = 0;
    videoState.capcut.scenes.forEach(function (s) { total += Math.max(1, parseInt(s.sec, 10) || 3); });
    var n = videoState.capcut.scenes.length;
    var tail = (n >= VIDEO_SCENE_MAX) ? ' · 최대' : ((n <= VIDEO_SCENE_MIN) ? ' · 최소' : '');
    el.textContent = n + '개 씬 · 총 ' + total + '초' + tail;
  }
  function updateSceneHeader(i) {
    var box = byId('vidScenes');
    var s = videoState.capcut.scenes[i];
    if (!box || !s) return;
    var head = box.querySelector('[data-scene-index="' + i + '"] .vid-scene__n');
    if (head) head.textContent = '씬 ' + (i + 1) + ' · ' + s.type + ' · ' + s.sec + '초';
    renderSceneStatus();
  }
  function renderScenes() {
    var box = byId('vidScenes');
    if (!box) return;
    box.innerHTML = '';
    var scenes = videoState.capcut.scenes;
    scenes.forEach(function (s, i) {
      var card = document.createElement('div');
      card.className = 'vid-scene';
      card.setAttribute('data-scene-index', String(i));
      var top = document.createElement('div');
      top.className = 'vid-scene__top';
      var n = document.createElement('span');
      n.className = 'vid-scene__n';
      n.textContent = '씬 ' + (i + 1) + ' · ' + s.type + ' · ' + s.sec + '초';
      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'btn btn--sm';
      del.setAttribute('data-scene-act', 'del');
      del.setAttribute('data-index', String(i));
      del.setAttribute('aria-label', '씬 ' + (i + 1) + ' 삭제');
      del.textContent = '✕ 삭제';
      if (scenes.length <= VIDEO_SCENE_MIN) del.disabled = true;
      top.appendChild(n);
      top.appendChild(del);
      card.appendChild(top);
      var grid = document.createElement('div');
      grid.className = 'vid-scene__grid';
      function addField(labelText, inputEl, wide, id) {
        var f = document.createElement('div');
        f.className = 'field' + (wide ? ' field--wide' : '');
        var lab = document.createElement('label');
        lab.setAttribute('for', id);
        lab.textContent = labelText;
        f.appendChild(lab);
        f.appendChild(inputEl);
        grid.appendChild(f);
      }
      var sel = document.createElement('select');
      sel.className = 'input';
      sel.id = 'vidSceneType' + i;
      sel.setAttribute('data-scene-field', 'type');
      sel.setAttribute('data-index', String(i));
      CAPCUT_TYPES.forEach(function (t) {
        var o = document.createElement('option');
        o.value = t;
        o.textContent = t;
        if (t === s.type) o.selected = true;
        sel.appendChild(o);
      });
      var sec = document.createElement('input');
      sec.className = 'input';
      sec.type = 'number';
      sec.min = '1';
      sec.max = '15';
      sec.step = '1';
      sec.id = 'vidSceneSec' + i;
      sec.value = String(s.sec);
      sec.setAttribute('data-scene-field', 'sec');
      sec.setAttribute('data-index', String(i));
      var scr = document.createElement('input');
      scr.className = 'input';
      scr.type = 'text';
      scr.maxLength = 80;
      scr.autocomplete = 'off';
      scr.id = 'vidSceneScreen' + i;
      scr.value = s.screen || '';
      scr.placeholder = '예: 표지 — 내 사진 한 장';
      scr.setAttribute('data-scene-field', 'screen');
      scr.setAttribute('data-index', String(i));
      var sub = document.createElement('input');
      sub.className = 'input';
      sub.type = 'text';
      sub.maxLength = 120;
      sub.autocomplete = 'off';
      sub.id = 'vidSceneSub' + i;
      sub.value = s.subtitle || '';
      sub.placeholder = '예: 안녕하세요, 오늘은 준비한 이야기…';
      sub.setAttribute('data-scene-field', 'subtitle');
      sub.setAttribute('data-index', String(i));
      var mat = document.createElement('input');
      mat.className = 'input';
      mat.type = 'text';
      mat.maxLength = 120;
      mat.autocomplete = 'off';
      mat.id = 'vidSceneMat' + i;
      mat.value = s.material || '';
      mat.placeholder = '예: 내 대표 사진 1장 (가게·작업물)';
      mat.setAttribute('data-scene-field', 'material');
      mat.setAttribute('data-index', String(i));
      addField('유형', sel, false, 'vidSceneType' + i);
      addField('길이(초)', sec, false, 'vidSceneSec' + i);
      addField('화면 문구', scr, true, 'vidSceneScreen' + i);
      addField('자막', sub, true, 'vidSceneSub' + i);
      addField('내 소재 메모', mat, true, 'vidSceneMat' + i);
      card.appendChild(grid);
      box.appendChild(card);
    });
    var add = byId('vidSceneAdd');
    if (add) add.disabled = scenes.length >= VIDEO_SCENE_MAX;
    renderSceneStatus();
  }
  function capcutOutInfo(id) {
    for (var i = 0; i < VIDEO_OUTS.length; i++) if (VIDEO_OUTS[i].id === id) return VIDEO_OUTS[i];
    return VIDEO_OUTS[0];
  }
  function renderCapcutOutPreview() {
    var id = videoState.capcut.activeOut || 'draft';
    if (id !== 'draft' && id !== 'brief' && id !== 'job') id = 'draft';
    var info = capcutOutInfo(id);
    var text = videoCapOut[id] || '';
    var tabs = byId('vidOutTabs');
    if (tabs) {
      Array.prototype.slice.call(tabs.querySelectorAll('[data-vid-out]')).forEach(function (b) {
        var on = b.getAttribute('data-vid-out') === id;
        b.classList.toggle('is-on', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    }
    var nm = byId('vidOutName'); if (nm) nm.textContent = info.file;
    var meta = byId('vidOutMeta');
    if (meta) {
      var total = 0;
      videoState.capcut.scenes.forEach(function (s) { total += Math.max(1, parseInt(s.sec, 10) || 3); });
      meta.textContent = text.length + '자 · 씬 ' + videoState.capcut.scenes.length + '개 · 총 ' + total + '초';
    }
    var prev = byId('vidOutPreview'); if (prev) prev.textContent = text;
    var st = byId('vidOutStatus'); if (st) st.textContent = '실시간 생성됨 · 자동 저장';
  }
  function rebuildVideoOutputs() {
    var scr = buildScreenSpec();
    videoScrOut.cmd = scr.cmd;
    videoScrOut.spec = scr.spec;
    var cmdEl = byId('vidScrCmd'); if (cmdEl) cmdEl.textContent = scr.cmd;
    var specEl = byId('vidScrSpecPreview'); if (specEl) specEl.textContent = scr.spec;
    var specMeta = byId('vidScrSpecMeta'); if (specMeta) specMeta.textContent = scr.spec.length + '자 · 실시간 생성';
    videoCapOut.draft = buildDraftContent();
    videoCapOut.brief = buildCapcutBrief();
    videoCapOut.job = buildFfmpegJob();
    renderCapcutOutPreview();
  }
  function videoChanged() {
    saveVideo();
    renderPipPreviewMeta();
    renderScrPreviewMeta();
    drawPipCanvas();
    drawScrCanvas();
    rebuildVideoOutputs();
  }

  /* ── 불러오기: 쇼츠 · 3문장 / 한마디 제너레이터 ── */
  function ensureGenOuts() {
    if (!hasOuts(currentOuts())) {
      var lo = localOuts(genState);
      applyOuts(lo);
      genState.outs = lo;
      saveGen();
    }
    return currentOuts();
  }
  function loadPipFromShorts() {
    var lines = (shortsState.lines && shortsState.lines.length === 3) ? shortsState.lines : DEFAULT_LINES;
    var l1 = (lines[0] || '').trim();
    var l2 = (lines[1] || '').trim();
    var l3 = (lines[2] || '').trim();
    videoState.pip.title = l1.slice(0, 80);
    videoState.pip.subKo = [l2, l3].filter(Boolean).join('\n').slice(0, 200);
    var tEl = byId('vidPipTitle'); if (tEl) tEl.value = videoState.pip.title;
    var kEl = byId('vidPipSubKo'); if (kEl) kEl.value = videoState.pip.subKo;
    if (byId('vidPipStatus')) byId('vidPipStatus').textContent = '쇼츠 · 3문장 반영됨 · 자동 저장';
    videoChanged();
    var st = byId('vidPipLoadStatus');
    if (st) st.textContent = '🎬 쇼츠 · 3문장 녹음에서 불러옴 — 1문장 → 타이틀, 2~3문장 → 한글 자막에 반영했습니다. 내 목소리 녹음 파일은 [쇼츠 · 3문장 녹음]에서 내려받으세요.';
    toast('쇼츠 · 3문장을 원형 PiP 미리보기로 불러왔습니다');
  }
  function loadRefFromGen() {
    var o = ensureGenOuts();
    var biz = (genState.biz || '').trim() || '우리 가게';
    var cardLines = parseCardLines(o.card);
    var sLines = toThreeLines(o.shorts);
    videoState.capcut.title = (biz + ' — ' + genState.sel.who + '께 드리는 ' + genState.sel.thing + ' 이야기').slice(0, 80);
    videoState.capcut.refMemo = ('[후크] ' + o.say + '\n[구조] ① 고객 한마디 → ② 블로그 첫 문단 → ③ 카드뉴스 4컷 → ④ 쇼츠 3문장\n[자막 리듬] ' + o.shorts).slice(0, 800);
    var sc = videoState.capcut.scenes;
    var fills = [
      { type: '사진', sec: 3, screen: cardLines[0] || ('표지 — ' + biz), material: biz + ' 대표 사진 1장' },
      { type: '도표', sec: 4, screen: cardLines[1] || ('핵심 — ' + genState.sel.thing), material: genState.sel.thing + ' 보여주는 표·도표 캡처' },
      { type: '엔딩', sec: 3, screen: cardLines[3] || '마무리 · 궁금한 점은 편하게', material: '마무리 사진 또는 로고' }
    ];
    for (var i = 0; i < 3 && i < sc.length; i++) {
      sc[i].type = fills[i].type;
      sc[i].sec = fills[i].sec;
      sc[i].screen = (fills[i].screen || '').slice(0, 80);
      sc[i].subtitle = (sLines[i] || '').slice(0, 120);
      sc[i].material = (fills[i].material || '').slice(0, 120);
    }
    renderCapcutForm();
    renderScenes();
    videoChanged();
    toast('한마디 제너레이터 초안을 레퍼런스 메모와 씬으로 불러왔습니다');
  }
  function loadRefFromShorts() {
    var lines = (shortsState.lines && shortsState.lines.length === 3) ? shortsState.lines : DEFAULT_LINES;
    var memo = '[후크] ' + (lines[0] || '') + '\n[본문] ' + (lines[1] || '') + '\n[마무리] ' + (lines[2] || '') + '\n[자막 리듬] 한 줄씩 3~4초에 교체';
    videoState.capcut.refMemo = memo.slice(0, 800);
    if (!(videoState.capcut.title || '').trim()) videoState.capcut.title = (lines[0] || '내 쇼츠 9:16 초안').slice(0, 80);
    var sc = videoState.capcut.scenes;
    var screens = ['표지 — 내 사진 한 장', '핵심 — 내 이야기·도표', '마무리 · 궁금한 점은 편하게'];
    for (var i = 0; i < 3 && i < sc.length; i++) {
      sc[i].subtitle = (lines[i] || '').slice(0, 120);
      if (!(sc[i].screen || '').trim()) sc[i].screen = screens[i];
    }
    renderCapcutForm();
    renderScenes();
    videoChanged();
    toast('쇼츠 · 3문장을 레퍼런스 메모와 씬 자막으로 불러왔습니다');
  }

  /* ── 이벤트 연결 ── */
  var vidTabsEl = byId('vidTabs');
  if (vidTabsEl) {
    vidTabsEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-vid-tab]') : null;
      if (!b) return;
      var tab = b.getAttribute('data-vid-tab');
      if (VIDEO_TABS.indexOf(tab) < 0) return;
      videoState.activeTab = tab;
      saveVideo();
      renderVideoTabs();
      drawPipCanvas();
      drawScrCanvas();
    });
  }
  var vidModesEl = byId('vidPipModes');
  if (vidModesEl) {
    vidModesEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.vid-mode') : null;
      if (!b) return;
      var m = b.getAttribute('data-vid-mode');
      if (VIDEO_PIP_MODES.indexOf(m) < 0) return;
      videoState.pip.mode = m;
      renderPipForm();
      videoChanged();
      toast(m === 'api' ? 'API 립싱크 모드 안내 — 외부 호출·결제 없이 안내만 표시합니다' : '0원 내 사진/영상 모드로 돌아왔습니다');
    });
  }
  [['vidPipTitle', 'title'], ['vidPipSubKo', 'subKo'], ['vidPipSubEn', 'subEn'], ['vidPipName', 'name'], ['vidPipRole', 'role']].forEach(function (pair) {
    var el = byId(pair[0]);
    if (!el) return;
    el.addEventListener('input', function () {
      videoState.pip[pair[1]] = el.value.slice(0, pair[1] === 'subKo' || pair[1] === 'subEn' ? 200 : 80);
      var s = byId('vidPipStatus'); if (s) s.textContent = '입력 저장됨 · 실시간 미리보기';
      videoChanged();
    });
  });
  var vidPipThemeEl = byId('vidPipTheme');
  if (vidPipThemeEl) {
    vidPipThemeEl.addEventListener('change', function () {
      videoState.pip.theme = VIDEO_PIP_THEMES.indexOf(vidPipThemeEl.value) >= 0 ? vidPipThemeEl.value : 'light';
      videoChanged();
    });
  }
  var vidPipAIEl = byId('vidPipAI');
  if (vidPipAIEl) {
    vidPipAIEl.addEventListener('change', function () {
      videoState.pip.aiDisclosure = !!vidPipAIEl.checked;
      videoChanged();
    });
  }
  var vidPipPhotoEl = byId('vidPipPhoto');
  if (vidPipPhotoEl) {
    vidPipPhotoEl.addEventListener('change', function () {
      var file = vidPipPhotoEl.files && vidPipPhotoEl.files[0];
      if (!file) return;
      if (!/^image\//.test(file.type || '')) { toast('이미지 파일만 올릴 수 있습니다'); vidPipPhotoEl.value = ''; return; }
      videoState.pip.photoName = String(file.name || 'photo').slice(0, 120);
      videoChanged();
      var reader = new FileReader();
      reader.onload = function () {
        var img = new Image();
        img.onload = function () { videoPipPhoto = img; renderPipPhotoMeta(); drawPipCanvas(); };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
      toast('내 사진을 원형 PiP에 반영합니다 (메모리 전용 · 저장소에는 파일명만)');
    });
  }
  var vidPipPhotoClearEl = byId('vidPipPhotoClear');
  if (vidPipPhotoClearEl) {
    vidPipPhotoClearEl.addEventListener('click', function () {
      videoPipPhoto = null;
      videoState.pip.photoName = '';
      if (vidPipPhotoEl) vidPipPhotoEl.value = '';
      videoChanged();
      renderPipPhotoMeta();
      toast('내 사진을 뺐습니다 — 기본 아바타로 미리보기');
    });
  }
  var vidPipLoadShortsEl = byId('vidPipLoadShorts');
  if (vidPipLoadShortsEl) vidPipLoadShortsEl.addEventListener('click', loadPipFromShorts);
  var vidPipDownloadEl = byId('vidPipDownload');
  if (vidPipDownloadEl) vidPipDownloadEl.addEventListener('click', function () { downloadCanvasPng(byId('vidPipCanvas'), 'pip-shorts-preview.png'); });

  var vidScrLabelEl = byId('vidScrLabelSel');
  if (vidScrLabelEl) {
    vidScrLabelEl.addEventListener('change', function () {
      videoState.screen.label = VIDEO_SCREEN_LABELS.indexOf(vidScrLabelEl.value) >= 0 ? vidScrLabelEl.value : VIDEO_SCREEN_LABELS[0];
      var s = byId('vidScrStatus'); if (s) s.textContent = '입력 저장됨 · 실시간 미리보기';
      videoChanged();
    });
  }
  var vidScrSubtitleEl = byId('vidScrSubtitle');
  if (vidScrSubtitleEl) {
    vidScrSubtitleEl.addEventListener('input', function () {
      videoState.screen.subtitle = vidScrSubtitleEl.value.slice(0, 80);
      var s = byId('vidScrStatus'); if (s) s.textContent = '입력 저장됨 · 실시간 미리보기';
      videoChanged();
    });
  }
  var vidScrAIEl = byId('vidScrAI');
  if (vidScrAIEl) {
    vidScrAIEl.addEventListener('change', function () {
      videoState.screen.aiDisclosure = !!vidScrAIEl.checked;
      videoChanged();
    });
  }
  var vidScrImageEl = byId('vidScrImage');
  if (vidScrImageEl) {
    vidScrImageEl.addEventListener('change', function () {
      var file = vidScrImageEl.files && vidScrImageEl.files[0];
      if (!file) return;
      if (!/^image\//.test(file.type || '')) { toast('이미지 파일만 올릴 수 있습니다'); vidScrImageEl.value = ''; return; }
      videoState.screen.imageName = String(file.name || 'screen').slice(0, 120);
      videoChanged();
      var reader = new FileReader();
      reader.onload = function () {
        var img = new Image();
        img.onload = function () { videoScreenImage = img; renderScrImageMeta(); drawScrCanvas(); };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
      toast('화면 캡처를 16:9 슬롯에 반영합니다 (메모리 전용 · 저장소에는 파일명만)');
    });
  }
  var vidScrImageClearEl = byId('vidScrImageClear');
  if (vidScrImageClearEl) {
    vidScrImageClearEl.addEventListener('click', function () {
      videoScreenImage = null;
      videoState.screen.imageName = '';
      if (vidScrImageEl) vidScrImageEl.value = '';
      videoChanged();
      renderScrImageMeta();
      toast('화면 캡처를 뺐습니다 — 기본 16:9 목업으로 미리보기');
    });
  }
  var vidScrDownloadEl = byId('vidScrDownload');
  if (vidScrDownloadEl) vidScrDownloadEl.addEventListener('click', function () { downloadCanvasPng(byId('vidScrCanvas'), 'screen-shorts-preview.png'); });
  var vidScrCmdCopyEl = byId('vidScrCmdCopy');
  if (vidScrCmdCopyEl) {
    vidScrCmdCopyEl.addEventListener('click', function () {
      copyText(videoScrOut.cmd).then(function (ok) {
        if (ok) { toast('FFmpeg 실행 명령어를 복사했습니다'); copyFeedback(vidScrCmdCopyEl, '복사됨 ✓'); }
        else toast('복사하지 못했습니다. 명령어를 길게 눌러 직접 복사해 주세요');
      });
    });
  }
  var vidScrSpecCopyEl = byId('vidScrSpecCopy');
  if (vidScrSpecCopyEl) {
    vidScrSpecCopyEl.addEventListener('click', function () {
      copyText(videoScrOut.spec).then(function (ok) {
        if (ok) { toast('ffmpeg-screen-spec.json 복사됨 · 바로 붙여넣으세요'); copyFeedback(vidScrSpecCopyEl, '복사됨 ✓'); }
        else toast('복사하지 못했습니다. 미리보기에서 길게 눌러 직접 복사해 주세요');
      });
    });
  }
  var vidScrSpecDownloadEl = byId('vidScrSpecDownload');
  if (vidScrSpecDownloadEl) {
    vidScrSpecDownloadEl.addEventListener('click', function () {
      blobDownload('ffmpeg-screen-spec.json', new Blob([videoScrOut.spec], { type: 'application/json;charset=utf-8' }));
      toast('ffmpeg-screen-spec.json 다운로드 시작');
    });
  }

  var vidCapTitleEl = byId('vidCapTitle');
  if (vidCapTitleEl) {
    vidCapTitleEl.addEventListener('input', function () {
      videoState.capcut.title = vidCapTitleEl.value.slice(0, 80);
      videoChanged();
    });
  }
  var vidRefMemoEl = byId('vidRefMemo');
  if (vidRefMemoEl) {
    vidRefMemoEl.addEventListener('input', function () {
      videoState.capcut.refMemo = vidRefMemoEl.value.slice(0, 800);
      videoChanged();
    });
  }
  var vidRefLoadGenEl = byId('vidRefLoadGen');
  if (vidRefLoadGenEl) vidRefLoadGenEl.addEventListener('click', loadRefFromGen);
  var vidRefLoadShortsEl = byId('vidRefLoadShorts');
  if (vidRefLoadShortsEl) vidRefLoadShortsEl.addEventListener('click', loadRefFromShorts);
  var vidSceneAddEl = byId('vidSceneAdd');
  if (vidSceneAddEl) {
    vidSceneAddEl.addEventListener('click', function () {
      var sc = videoState.capcut.scenes;
      if (sc.length >= VIDEO_SCENE_MAX) { toast('씬은 최대 5개까지입니다'); return; }
      sc.push({ type: CAPCUT_TYPES[sc.length % CAPCUT_TYPES.length], sec: 3, screen: '', subtitle: '', material: '' });
      renderScenes();
      videoChanged();
      toast('씬을 추가했습니다 (' + sc.length + '개)');
    });
  }
  var vidScenesEl = byId('vidScenes');
  if (vidScenesEl) {
    vidScenesEl.addEventListener('input', function (e) {
      var t = e.target;
      if (!t || !t.getAttribute) return;
      var f = t.getAttribute('data-scene-field');
      var idx = parseInt(t.getAttribute('data-index'), 10);
      if (!f || isNaN(idx) || !videoState.capcut.scenes[idx]) return;
      if (f === 'type') return;
      if (f === 'sec') {
        var v = parseInt(t.value, 10);
        if (!v || v < 1) return;
        if (v > 15) v = 15;
        videoState.capcut.scenes[idx].sec = v;
      } else {
        videoState.capcut.scenes[idx][f] = t.value;
      }
      videoChanged();
      updateSceneHeader(idx);
    });
    vidScenesEl.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || !t.getAttribute) return;
      var f = t.getAttribute('data-scene-field');
      var idx = parseInt(t.getAttribute('data-index'), 10);
      if (!f || isNaN(idx) || !videoState.capcut.scenes[idx]) return;
      if (f === 'type') {
        videoState.capcut.scenes[idx].type = CAPCUT_TYPES.indexOf(t.value) >= 0 ? t.value : '사진';
      } else if (f === 'sec') {
        var v = parseInt(t.value, 10);
        if (!v || v < 1) v = 3;
        if (v > 15) v = 15;
        videoState.capcut.scenes[idx].sec = v;
        t.value = String(v);
      }
      videoChanged();
      updateSceneHeader(idx);
    });
    vidScenesEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-scene-act="del"]') : null;
      if (!b) return;
      var idx = parseInt(b.getAttribute('data-index'), 10);
      if (isNaN(idx)) return;
      if (videoState.capcut.scenes.length <= VIDEO_SCENE_MIN) { toast('씬은 최소 3개를 유지합니다'); return; }
      videoState.capcut.scenes.splice(idx, 1);
      renderScenes();
      videoChanged();
      toast('씬을 삭제했습니다 (' + videoState.capcut.scenes.length + '개)');
    });
  }
  var vidOutTabsEl = byId('vidOutTabs');
  if (vidOutTabsEl) {
    vidOutTabsEl.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-vid-out]') : null;
      if (!b) return;
      var id = b.getAttribute('data-vid-out');
      if (id !== 'draft' && id !== 'brief' && id !== 'job') return;
      videoState.capcut.activeOut = id;
      saveVideo();
      renderCapcutOutPreview();
    });
  }
  var vidOutCopyEl = byId('vidOutCopy');
  if (vidOutCopyEl) {
    vidOutCopyEl.addEventListener('click', function () {
      var id = videoState.capcut.activeOut || 'draft';
      var text = videoCapOut[id] || '';
      if (!text) { toast('복사할 내용이 없습니다'); return; }
      copyText(text).then(function (ok) {
        if (ok) { toast(capcutOutInfo(id).file + ' 복사됨 · 바로 붙여넣으세요'); copyFeedback(vidOutCopyEl, '복사됨 ✓'); }
        else toast('복사하지 못했습니다. 미리보기에서 길게 눌러 직접 복사해 주세요');
      });
    });
  }
  var vidOutDownloadEl = byId('vidOutDownload');
  if (vidOutDownloadEl) {
    vidOutDownloadEl.addEventListener('click', function () {
      var id = videoState.capcut.activeOut || 'draft';
      var info = capcutOutInfo(id);
      blobDownload(info.file, new Blob([videoCapOut[id] || ''], { type: info.mime + ';charset=utf-8' }));
      toast(info.file + ' 다운로드 시작');
    });
  }
  function initVideo() {
    renderVideoTabs();
    renderPipForm();
    renderScrForm();
    renderCapcutForm();
    renderScenes();
    rebuildVideoOutputs();
    drawPipCanvas();
    drawScrCanvas();
  }

  /* ── 시트 연결 · 발급코드 권한 · 가입 위저드 · 동료 소통 5/5 · 백그라운드 자료 미리보기 (v2.0 최종) ── */
  var PERM_DEFS = [
    { key: 'blog', label: '블로그', view: 'blog' },
    { key: 'card', label: '카드뉴스', view: 'card' },
    { key: 'shorts', label: '쇼츠 · 3문장 녹음', view: 'shorts' },
    { key: 'video', label: '영상 · PiP', view: 'video' },
    { key: 'geo', label: 'GEO 홈페이지', view: 'geo' }
  ];
  function clampPeer(n) {
    n = parseInt(n, 10);
    if (!isFinite(n) || n < 0) return 0;
    if (n > 5) return 5;
    return n;
  }
  var connectState = (function () {
    var s = readJSON(LS.connect, null);
    if (!s || typeof s !== 'object') s = {};
    var p = (s.permissions && typeof s.permissions === 'object') ? s.permissions : null;
    var peer = (s.peer && typeof s.peer === 'object') ? s.peer : {};
    return {
      execUrl: typeof s.execUrl === 'string' ? s.execUrl : '',
      code: typeof s.code === 'string' ? s.code : '',
      codeActive: !!s.codeActive,
      permissions: {
        blog: p ? p.blog !== false : true,
        card: p ? p.card !== false : true,
        shorts: p ? p.shorts !== false : true,
        video: p ? p.video !== false : true,
        geo: p ? p.geo !== false : true
      },
      connected: !!s.connected,
      lastTestAt: s.lastTestAt || 0,
      lastTestMsg: typeof s.lastTestMsg === 'string' ? s.lastTestMsg : '',
      queue: Array.isArray(s.queue) ? s.queue.filter(function (q) { return q && typeof q === 'object'; }) : [],
      lastPayload: s.lastPayload && typeof s.lastPayload === 'object' ? s.lastPayload : null,
      lastTransport: typeof s.lastTransport === 'string' ? s.lastTransport : '',
      lastBadge: typeof s.lastBadge === 'string' ? s.lastBadge : '',
      peer: { consent: !!peer.consent, given: clampPeer(peer.given), received: clampPeer(peer.received) },
      ts: s.ts || 0
    };
  })();
  function saveConnect() {
    connectState.ts = Date.now();
    writeJSON(LS.connect, connectState);
  }
  var sheetCard = byId('sheetCard');
  var sheetBadge = byId('sheetBadge');
  var sheetExecUrl = byId('sheetExecUrl');
  var sheetSave = byId('sheetSave');
  var sheetTest = byId('sheetTest');
  var sheetClear = byId('sheetClear');
  var sheetStatus = byId('sheetStatus');
  var permCard = byId('permCard');
  var permBadge = byId('permBadge');
  var permCodeInput = byId('permCodeInput');
  var permCodeApply = byId('permCodeApply');
  var permCodeClear = byId('permCodeClear');
  var permList = byId('permList');
  var permStatus = byId('permStatus');
  var wizardCard = byId('wizardCard');
  var wizardProgressText = byId('wizardProgressText');
  var wizardBar = byId('wizardBar');
  var wizardBarFill = byId('wizardBarFill');
  var wizardList = byId('wizardList');
  var peerCard = byId('peerCard');
  var peerBadge = byId('peerBadge');
  var peerConsent = byId('peerConsent');
  var peerGrid = byId('peerGrid');
  var peerGiven = byId('peerGiven');
  var peerReceived = byId('peerReceived');
  var peerGivenAdd = byId('peerGivenAdd');
  var peerReceivedAdd = byId('peerReceivedAdd');
  var peerReset = byId('peerReset');
  var peerStatus = byId('peerStatus');
  var blogQueueSend = byId('blogQueueSend');
  var blogQueueBadge = byId('blogQueueBadge');
  var blogQueueNote = byId('blogQueueNote');
  var blogQueuePreview = byId('blogQueuePreview');
  var blogQueueCopy = byId('blogQueueCopy');
  var blogQueueDownload = byId('blogQueueDownload');

  function joinQuery(url, qs) { return url + (url.indexOf('?') >= 0 ? '&' : '?') + qs; }
  function fetchJson(url, opts) {
    return window.fetch(url, opts).then(function (r) {
      return r.text().then(function (t) {
        var d = null;
        try { d = t ? JSON.parse(t) : null; } catch (e) { d = null; }
        return { ok: !!r.ok, status: r.status, data: d, raw: t };
      });
    });
  }
  function permDefForView(view) {
    for (var i = 0; i < PERM_DEFS.length; i++) if (PERM_DEFS[i].view === view) return PERM_DEFS[i];
    return null;
  }
  function parseDemoCode(code) {
    var up = String(code || '').toUpperCase();
    if (/(^|[-_ ,/])(ALL|전체)([-_ ,/]|$)/.test(up)) return { blog: true, card: true, shorts: true, video: true, geo: true };
    var p = { blog: false, card: false, shorts: false, video: false, geo: false };
    var hit = false;
    function mark(re, key) { if (re.test(up)) { p[key] = true; hit = true; } }
    mark(/블로그|BLOG/, 'blog');
    mark(/카드|CARD/, 'card');
    mark(/쇼츠|SHORTS/, 'shorts');
    mark(/영상|PIP|VIDEO/, 'video');
    mark(/GEO/, 'geo');
    if (!hit) return { blog: true, card: true, shorts: true, video: false, geo: true };
    return p;
  }
  function normalizePerms(obj) {
    var out = {};
    PERM_DEFS.forEach(function (d) {
      out[d.key] = (obj && typeof obj === 'object' && d.key in obj) ? !!obj[d.key] : false;
    });
    return out;
  }
  function setPermStatus(text, isWarn) {
    if (!permStatus) return;
    permStatus.textContent = text || '';
    permStatus.style.color = isWarn ? 'var(--warn)' : '';
  }
  function updatePermBadge() {
    if (!permBadge) return;
    if (!connectState.codeActive) {
      permBadge.textContent = '기본 데모 — 전체 메뉴 열림';
      permBadge.className = 'badge badge--soft';
      return;
    }
    var off = 0;
    PERM_DEFS.forEach(function (d) { if (!connectState.permissions[d.key]) off++; });
    permBadge.textContent = off ? ('발급코드 적용 · 잠금 ' + off + '개') : '발급코드 적용 · 전체 열림';
    permBadge.className = 'badge ' + (off ? 'badge--soft' : 'badge--live');
  }
  function applyPermissions() {
    sideLinks.forEach(function (b) {
      var view = b.getAttribute('data-view');
      var def = permDefForView(view);
      if (!def) return;
      var locked = !!connectState.codeActive && !connectState.permissions[def.key];
      b.classList.toggle('is-locked', locked);
      if (locked) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
      var lock = b.querySelector('.side-lock');
      if (lock) lock.hidden = !locked;
    });
    var curDef = permDefForView(currentView);
    if (curDef && connectState.codeActive && !connectState.permissions[curDef.key]) showView('home');
    updatePermBadge();
  }
  function renderPermList() {
    if (!permList) return;
    permList.innerHTML = '';
    PERM_DEFS.forEach(function (d) {
      var on = connectState.codeActive ? !!connectState.permissions[d.key] : true;
      var row = document.createElement('label');
      row.className = 'perm-row' + (on ? '' : ' is-off');
      row.setAttribute('data-perm-row', d.key);
      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = on;
      cb.setAttribute('data-perm-toggle', d.key);
      cb.setAttribute('aria-label', d.label + ' 권한');
      var k = document.createElement('span');
      k.className = 'perm-k';
      k.textContent = d.label;
      var v = document.createElement('span');
      v.className = 'perm-v';
      v.textContent = on ? '✅ ON' : '⬜ OFF';
      row.appendChild(cb);
      row.appendChild(k);
      row.appendChild(v);
      permList.appendChild(row);
    });
  }
  function renderSheetUI() {
    if (sheetBadge) {
      sheetBadge.textContent = connectState.connected ? '연결됨' : '미연결(데모 모드)';
      sheetBadge.className = 'badge ' + (connectState.connected ? 'badge--live' : 'badge--soft');
    }
    if (sheetStatus) {
      var t;
      if (connectState.connected) {
        t = '연결됨 · health OK' + (connectState.lastTestAt ? ' · ' + fmtStamp(connectState.lastTestAt) : '') + (connectState.lastTestMsg ? ' · ' + connectState.lastTestMsg : '');
      } else if (connectState.lastTestMsg) {
        t = '미연결(데모 모드) · ' + connectState.lastTestMsg + ' — 실패해도 모든 초안은 이 브라우저에 안전하게 저장됩니다.';
      } else if (connectState.execUrl) {
        t = '미연결(데모 모드) · 저장된 URL 있음 · [연결 테스트 (health)]를 눌러 확인하세요.';
      } else {
        t = '미연결(데모 모드) · URL을 저장하고 [연결 테스트]를 눌러 주세요.';
      }
      sheetStatus.textContent = t;
    }
  }
  function wizardSteps() {
    var genDone = !!((genState.biz || '').trim());
    var recMeta = readJSON(LS.recMeta, null);
    var shortsDone = !!(recMeta && recMeta.ts) || !!shortsState.fromGen || shortsState.lines.some(function (l, i) { return (l || '') !== DEFAULT_LINES[i]; });
    var accDone = accState.presets.length !== DEFAULT_ACCOUNTS.length;
    if (!accDone) {
      for (var i = 0; i < accState.presets.length; i++) {
        var p = accState.presets[i], d = DEFAULT_ACCOUNTS[i];
        if (p.id !== d.id || p.name !== d.name || p.platform !== d.platform || p.topic !== d.topic || p.tone !== d.tone) { accDone = true; break; }
      }
    }
    var geoDone = !!((geoState.brand || '').trim());
    var sheetDone = !!connectState.connected;
    return [
      { n: 1, label: '① 내 가게 한마디', desc: '한마디 제너레이터에 업종·가게명 한 줄 적기', view: 'gen', scroll: 'genBiz', done: genDone },
      { n: 2, label: '② 목소리 3문장', desc: '쇼츠 · 3문장 녹음에서 내 목소리로 3문장 녹음하거나 3문장 반영', view: 'shorts', scroll: 'rec', done: shortsDone },
      { n: 3, label: '③ 멀티 계정 등록', desc: '멀티 계정 · 설정에서 내 계정 프리셋 추가·수정', view: 'settings', scroll: 'accWork', done: accDone },
      { n: 4, label: '④ GEO 기본 정보', desc: 'GEO 홈페이지에 가게·브랜드명과 한 줄 소개 입력', view: 'geo', scroll: 'geoBrand', done: geoDone },
      { n: 5, label: '⑤ 시트 · PC 브릿지 연결', desc: 'Apps Script /exec URL 저장 후 연결 테스트', view: 'settings', scroll: 'sheetCard', done: sheetDone }
    ];
  }
  function renderWizard() {
    var steps = wizardSteps();
    var done = 0;
    steps.forEach(function (s) { if (s.done) done++; });
    if (wizardProgressText) wizardProgressText.textContent = done + ' / 5';
    if (wizardBarFill) wizardBarFill.style.width = (done * 20) + '%';
    if (wizardBar) wizardBar.setAttribute('aria-valuenow', String(done));
    if (!wizardList) return;
    wizardList.innerHTML = '';
    steps.forEach(function (s) {
      var li = document.createElement('li');
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'wiz-item' + (s.done ? ' is-done' : '');
      btn.setAttribute('data-wiz-step', String(s.n));
      btn.setAttribute('data-goto', s.view);
      if (s.scroll) btn.setAttribute('data-scroll', s.scroll);
      btn.setAttribute('aria-pressed', s.done ? 'true' : 'false');
      var mark = document.createElement('span');
      mark.className = 'wiz-mark';
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = s.done ? '✅' : '○';
      var body = document.createElement('span');
      body.className = 'wiz-body';
      var lb = document.createElement('span');
      lb.className = 'wiz-label';
      lb.textContent = s.label;
      var ds = document.createElement('span');
      ds.className = 'wiz-desc';
      ds.textContent = s.desc;
      body.appendChild(lb);
      body.appendChild(ds);
      var go = document.createElement('span');
      go.className = 'wiz-go';
      go.textContent = '이동 →';
      btn.appendChild(mark);
      btn.appendChild(body);
      btn.appendChild(go);
      li.appendChild(btn);
      wizardList.appendChild(li);
    });
  }
  function renderPeer() {
    var on = !!connectState.peer.consent;
    if (peerConsent) peerConsent.checked = on;
    if (peerBadge) {
      peerBadge.textContent = on ? '동의됨 — 참여 중' : '동의 전 — 잠김';
      peerBadge.className = 'badge ' + (on ? 'badge--live' : 'badge--soft');
    }
    if (peerGrid) {
      peerGrid.classList.toggle('is-locked', !on);
      peerGrid.setAttribute('aria-disabled', on ? 'false' : 'true');
    }
    if (peerGivenAdd) peerGivenAdd.disabled = !on;
    if (peerReceivedAdd) peerReceivedAdd.disabled = !on;
    if (peerReset) peerReset.disabled = !on;
    if (peerGiven) peerGiven.textContent = connectState.peer.given + ' / 5';
    if (peerReceived) peerReceived.textContent = connectState.peer.received + ' / 5';
    if (peerStatus) {
      peerStatus.textContent = on
        ? ('내가 누른 ' + connectState.peer.given + '건 / 받은 ' + connectState.peer.received + '건 — 자동 품앗이·본인 명의 계정끼리 상호 클릭은 하지 않습니다.')
        : '동의 전 — 잠김. 동의 체크를 켜면 카운터가 열립니다.';
    }
  }
  function buildBlogQueuePayload() {
    var a = activeAccount() || { id: '', name: '블로그1', platform: '네이버 블로그', tone: '담백하게' };
    var title = (blogTitle ? blogTitle.value : '').trim();
    var bodyText = (blogBody ? blogBody.value : '').trim();
    var tagsRaw = blogTags ? blogTags.value : '';
    var tags = tagsRaw.split(/[,\uFF0C\n]+/).map(function (t) { return t.trim().replace(/^#/, ''); }).filter(Boolean);
    if (!tags.length && a.topic) tags = a.topic.split(/[·,\/]+/).map(function (t) { return t.trim(); }).filter(Boolean);
    return {
      action: 'queue',
      type: 'blog_draft',
      status: 'QUEUED_DRAFT',
      account: { id: a.id, name: a.name, platform: a.platform, tone: a.tone },
      title: title,
      body: bodyText,
      disclosure: (blogDisclosure && blogDisclosure.checked) ? DISCLOSURE : '',
      tags: tags,
      createdAt: new Date().toISOString(),
      source: 'content-studio-v2'
    };
  }
  function renderQueue() {
    if (!blogQueuePreview) return;
    var p = connectState.lastPayload;
    if (!p) {
      blogQueuePreview.hidden = true;
      blogQueuePreview.textContent = '';
      if (blogQueueCopy) blogQueueCopy.disabled = true;
      if (blogQueueDownload) blogQueueDownload.disabled = true;
      if (blogQueueBadge) { blogQueueBadge.textContent = '대기'; blogQueueBadge.className = 'badge badge--soft'; }
      if (blogQueueNote) blogQueueNote.textContent = '상태 QUEUED_DRAFT · 지정 계정(블로그1·2·3) · 제목 · 본문 · 태그가 담깁니다. 아직 보낸 초안이 없습니다.';
      return;
    }
    blogQueuePreview.hidden = false;
    blogQueuePreview.textContent = JSON.stringify(p, null, 2);
    if (blogQueueCopy) blogQueueCopy.disabled = false;
    if (blogQueueDownload) blogQueueDownload.disabled = false;
    if (blogQueueBadge) {
      blogQueueBadge.textContent = connectState.lastBadge || (connectState.lastTransport === 'sheet' ? '시트 큐 전송됨 ✓' : '로컬 큐 저장');
      blogQueueBadge.className = 'badge ' + (connectState.lastTransport === 'sheet' ? 'badge--live' : 'badge--soft');
    }
    if (blogQueueNote) {
      blogQueueNote.textContent = '상태 QUEUED_DRAFT · 계정 ' + (p.account ? p.account.name : '') + ' · 태그 ' + (p.tags && p.tags.length ? p.tags.join(', ') : '없음') + ' · '
        + (connectState.lastTransport === 'sheet' ? '시트 /exec로 POST됐습니다.' : '이 브라우저 로컬 큐에 저장됨 — JSON으로 내려받아 PC 워커에 건넬 수 있습니다.');
    }
  }
  function pushQueue(payload, transport, badgeText) {
    connectState.queue.push({
      id: 'q_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1000),
      transport: transport,
      status: 'QUEUED_DRAFT',
      ts: Date.now(),
      payload: payload
    });
    if (connectState.queue.length > 50) connectState.queue = connectState.queue.slice(-50);
    connectState.lastPayload = payload;
    connectState.lastTransport = transport;
    connectState.lastBadge = badgeText || '';
    saveConnect();
    renderQueue();
    renderBgPreview();
    renderDashboard();
    renderWizard();
  }
  function sendBlogQueue() {
    var payload = buildBlogQueuePayload();
    if (!payload.title && !payload.body) {
      toast('제목이나 본문을 먼저 적어 주세요');
      return;
    }
    if (connectState.connected && connectState.execUrl) {
      if (connectState.lastBadge) { /* noop */ }
      if (blogQueueBadge) blogQueueBadge.textContent = '시트로 전송 중…';
      fetchJson(connectState.execUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      }).then(function (res) {
        if (res.ok && res.data && (res.data.ok === true || res.data.status === 'QUEUED_DRAFT' || res.data.queued)) {
          pushQueue(payload, 'sheet', '시트 큐 전송됨 ✓');
          toast('시트 큐에 QUEUED_DRAFT로 적재했습니다');
        } else {
          pushQueue(payload, 'local', '시트 응답 실패 → 로컬 큐 저장');
          toast('시트 전송 실패 → 로컬 큐에 저장했습니다');
        }
      }, function () {
        pushQueue(payload, 'local', '시트 전송 실패 → 로컬 큐 저장');
        toast('시트 전송 실패 → 로컬 큐에 저장했습니다');
      });
    } else {
      pushQueue(payload, 'local', '로컬 큐 저장 (시트 미연결)');
      toast('로컬 큐에 저장했습니다 (시트 미연결 · 데모 모드)');
    }
  }
  function queueDownload() {
    var p = connectState.lastPayload;
    if (!p) { toast('먼저 [PC 임시저장 큐 보내기]를 눌러 주세요'); return; }
    var d = new Date();
    var stamp = d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds());
    blobDownload('content-studio-blog-queue-' + stamp + '.json', new Blob([JSON.stringify(p, null, 2)], { type: 'application/json;charset=utf-8' }));
    toast('PC 임시저장 큐 JSON을 다운로드했습니다');
  }
  var BG_SVG = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 190" role="img" aria-label="백그라운드 자동 자료 도표 샘플 — 한 주 상담 문의 흐름">',
    '<rect x="0" y="0" width="360" height="190" rx="12" fill="#ffffff"/>',
    '<rect x="0.5" y="0.5" width="359" height="189" rx="12" fill="none" stroke="#e5e7eb"/>',
    '<text x="16" y="27" font-family="Pretendard, Malgun Gothic, Noto Sans KR, sans-serif" font-size="13" font-weight="700" fill="#111827">한 주 상담 문의 흐름 — 샘플 도표</text>',
    '<text x="16" y="44" font-family="Pretendard, Malgun Gothic, Noto Sans KR, sans-serif" font-size="10" fill="#6b7280">DATA 샘플 · 시트·PC 워커 연결 시 실제 자료로 교체</text>',
    '<text x="16" y="75" font-family="Pretendard, Malgun Gothic, Noto Sans KR, sans-serif" font-size="11" fill="#374151">월</text>',
    '<rect x="52" y="62" width="99" height="16" rx="5" fill="#2563eb"/>',
    '<text x="159" y="75" font-family="Pretendard, Malgun Gothic, Noto Sans KR, sans-serif" font-size="10" fill="#374151">3건</text>',
    '<text x="16" y="101" font-family="Pretendard, Malgun Gothic, Noto Sans KR, sans-serif" font-size="11" fill="#374151">화</text>',
    '<rect x="52" y="88" width="164" height="16" rx="5" fill="#2563eb"/>',
    '<text x="224" y="101" font-family="Pretendard, Malgun Gothic, Noto Sans KR, sans-serif" font-size="10" fill="#374151">5건</text>',
    '<text x="16" y="127" font-family="Pretendard, Malgun Gothic, Noto Sans KR, sans-serif" font-size="11" fill="#374151">수</text>',
    '<rect x="52" y="114" width="131" height="16" rx="5" fill="#60a5fa"/>',
    '<text x="191" y="127" font-family="Pretendard, Malgun Gothic, Noto Sans KR, sans-serif" font-size="10" fill="#374151">4건</text>',
    '<text x="16" y="153" font-family="Pretendard, Malgun Gothic, Noto Sans KR, sans-serif" font-size="11" fill="#374151">목</text>',
    '<rect x="52" y="140" width="230" height="16" rx="5" fill="#0d9488"/>',
    '<text x="290" y="153" font-family="Pretendard, Malgun Gothic, Noto Sans KR, sans-serif" font-size="10" fill="#374151">7건</text>',
    '</svg>'
  ].join('');
  function renderBgPreview() {
    Array.prototype.slice.call(document.querySelectorAll('[data-bg-stage]')).forEach(function (stage) {
      if (!stage.getAttribute('data-bg-ready')) {
        stage.innerHTML = BG_SVG;
        stage.setAttribute('data-bg-ready', '1');
      }
    });
    var note = connectState.connected
      ? '시트·PC 워커 연결됨 — 실제 도표·인포그래픽·공식 캡처는 워커가 채워 둡니다. 지금은 SVG 샘플 1종 미리보기.'
      : '시트·PC 워커 미연결 — 지금은 SVG 샘플 1종만 표시하고, 연결 후 워커가 도표·인포그래픽·공식 캡처를 채워 둡니다.';
    Array.prototype.slice.call(document.querySelectorAll('[data-bg-note]')).forEach(function (el) { el.textContent = note; });
  }
  function renderConnectUI() {
    renderSheetUI();
    renderPermList();
    applyPermissions();
    renderWizard();
    renderPeer();
    renderQueue();
    renderBgPreview();
  }
  function useDemoCode(code, msg) {
    connectState.code = code;
    connectState.codeActive = true;
    connectState.permissions = parseDemoCode(code);
    saveConnect();
    renderConnectUI();
    renderDashboard();
    setPermStatus(msg, false);
    toast('발급코드 데모 권한을 적용했습니다');
  }
  function applyCode() {
    var code = (permCodeInput ? permCodeInput.value : '').trim();
    if (!code) { setPermStatus('발급코드를 입력해 주세요. (예: CS2-DEMO-블로그-카드-GEO)', true); return; }
    if (connectState.connected && connectState.execUrl && typeof window.fetch === 'function') {
      setPermStatus('발급코드 확인 중… GET ?action=code');
      var url = joinQuery(connectState.execUrl, 'action=code&code=' + encodeURIComponent(code));
      fetchJson(url).then(function (res) {
        if (res.ok && res.data && res.data.permissions) {
          connectState.code = code;
          connectState.codeActive = true;
          connectState.permissions = normalizePerms(res.data.permissions);
          saveConnect();
          renderConnectUI();
          renderDashboard();
          setPermStatus('시트 응답에서 발급코드 권한을 읽었습니다.', false);
          toast('발급코드 권한을 시트 응답에서 적용했습니다');
        } else {
          useDemoCode(code, '시트 응답에 권한이 없어 데모 프리뷰 권한으로 적용했습니다.');
        }
      }, function () {
        useDemoCode(code, '시트 응답 실패 → 데모 프리뷰 권한으로 적용했습니다.');
      });
    } else {
      useDemoCode(code, connectState.connected ? '데모 프리뷰 권한으로 적용했습니다.' : '데모 프리뷰 권한으로 적용했습니다 (시트 미연결).');
    }
  }
  function clearCode() {
    connectState.code = '';
    connectState.codeActive = false;
    connectState.permissions = { blog: true, card: true, shorts: true, video: true, geo: true };
    saveConnect();
    if (permCodeInput) permCodeInput.value = '';
    renderConnectUI();
    renderDashboard();
    setPermStatus('발급코드를 해제했습니다 — 기본 데모 모드(8개 메뉴 전체 열림).', false);
    toast('발급코드를 해제했습니다 — 기본 데모 모드');
  }
  function testSheet() {
    var url = connectState.execUrl;
    if (!url) {
      connectState.connected = false;
      connectState.lastTestMsg = '저장된 /exec URL이 없습니다. URL을 먼저 저장해 주세요.';
      saveConnect();
      renderConnectUI();
      renderDashboard();
      return;
    }
    if (typeof window.fetch !== 'function') {
      connectState.connected = false;
      connectState.lastTestMsg = '이 브라우저에는 fetch가 없어 연결 테스트를 할 수 없습니다.';
      saveConnect();
      renderConnectUI();
      renderDashboard();
      return;
    }
    if (sheetStatus) sheetStatus.textContent = '연결 테스트 중… GET ?action=health';
    fetchJson(joinQuery(url, 'action=health')).then(function (res) {
      var ok = res.ok && res.data && (res.data.ok === true || res.data.status === 'ok' || res.data.service === 'content-studio');
      connectState.lastTestAt = Date.now();
      if (ok) {
        connectState.connected = true;
        connectState.lastTestMsg = 'health OK' + (res.data.version ? ' · ' + res.data.version : '');
        saveConnect();
        renderConnectUI();
        renderDashboard();
        toast('시트 /exec 연결됨 — 실제 큐 전송을 사용할 수 있습니다');
      } else {
        connectState.connected = false;
        connectState.lastTestMsg = '응답 확인 실패 (HTTP ' + res.status + ')';
        saveConnect();
        renderConnectUI();
        renderDashboard();
        toast('연결 실패 → 데모 모드로 안전하게 동작합니다');
      }
    }, function (err) {
      connectState.lastTestAt = Date.now();
      connectState.connected = false;
      connectState.lastTestMsg = '네트워크 오류: ' + ((err && err.message) ? err.message : 'fetch 실패');
      saveConnect();
      renderConnectUI();
      renderDashboard();
      toast('연결 실패 → 데모 모드로 안전하게 동작합니다');
    });
  }
  if (sheetSave) sheetSave.addEventListener('click', function () {
    var url = (sheetExecUrl ? sheetExecUrl.value : '').trim();
    if (!url) { connectState.lastTestMsg = 'URL을 입력해 주세요.'; renderSheetUI(); toast('Apps Script /exec URL을 입력해 주세요'); return; }
    if (!/^https?:\/\/\S+$/i.test(url)) { connectState.lastTestMsg = 'https:// 로 시작하는 URL을 넣어 주세요.'; renderSheetUI(); toast('https:// 로 시작하는 Apps Script /exec URL을 넣어 주세요'); return; }
    connectState.execUrl = url;
    connectState.connected = false;
    connectState.lastTestMsg = '';
    saveConnect();
    renderConnectUI();
    renderDashboard();
    toast('/exec URL을 저장했습니다. [연결 테스트]로 확인해 주세요');
  });
  if (sheetTest) sheetTest.addEventListener('click', testSheet);
  if (sheetClear) sheetClear.addEventListener('click', function () {
    connectState.execUrl = '';
    connectState.connected = false;
    connectState.lastTestMsg = '';
    connectState.lastTestAt = 0;
    saveConnect();
    if (sheetExecUrl) sheetExecUrl.value = '';
    renderConnectUI();
    renderDashboard();
    toast('시트 연결을 해제했습니다 — 데모 모드');
  });
  if (permCodeApply) permCodeApply.addEventListener('click', applyCode);
  if (permCodeClear) permCodeClear.addEventListener('click', clearCode);
  if (permList) {
    permList.addEventListener('change', function (e) {
      var cb = e.target.closest ? e.target.closest('[data-perm-toggle]') : null;
      if (!cb) return;
      var key = cb.getAttribute('data-perm-toggle');
      connectState.permissions[key] = !!cb.checked;
      if (!connectState.codeActive) { connectState.codeActive = true; connectState.code = connectState.code || ''; }
      saveConnect();
      renderPermList();
      applyPermissions();
      renderDashboard();
      renderWizard();
      toast((PERM_DEFS.filter(function (d) { return d.key === key; })[0] || { label: key }).label + ' 권한을 ' + (cb.checked ? 'ON' : 'OFF') + '로 바꿨습니다');
    });
  }
  if (wizardList) {
    wizardList.addEventListener('click', function (e) {
      var btn = e.target.closest ? e.target.closest('[data-wiz-step]') : null;
      if (!btn) return;
      var view = btn.getAttribute('data-goto');
      var target = btn.getAttribute('data-scroll');
      showView(view);
      if (target) {
        window.setTimeout(function () {
          var el = byId(target);
          if (el && el.scrollIntoView) {
            var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            el.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
          }
        }, 60);
      }
    });
  }
  if (peerConsent) peerConsent.addEventListener('change', function () {
    connectState.peer.consent = !!peerConsent.checked;
    saveConnect();
    renderPeer();
    renderDashboard();
    toast(connectState.peer.consent ? '동료 소통 5/5 참여에 동의했습니다' : '동의를 껐습니다 — 카운터가 잠깁니다');
  });
  if (peerGivenAdd) peerGivenAdd.addEventListener('click', function () {
    if (!connectState.peer.consent) return;
    if (connectState.peer.given >= 5) { toast('오늘 내가 누른 5건을 채웠습니다'); return; }
    connectState.peer.given += 1;
    saveConnect();
    renderPeer();
    renderDashboard();
  });
  if (peerReceivedAdd) peerReceivedAdd.addEventListener('click', function () {
    if (!connectState.peer.consent) return;
    if (connectState.peer.received >= 5) { toast('오늘 받은 5건을 채웠습니다'); return; }
    connectState.peer.received += 1;
    saveConnect();
    renderPeer();
    renderDashboard();
  });
  if (peerReset) peerReset.addEventListener('click', function () {
    if (!connectState.peer.consent) return;
    connectState.peer.given = 0;
    connectState.peer.received = 0;
    saveConnect();
    renderPeer();
    renderDashboard();
    toast('오늘 동료 소통 기록을 초기화했습니다');
  });
  if (blogQueueSend) blogQueueSend.addEventListener('click', sendBlogQueue);
  if (blogQueueCopy) blogQueueCopy.addEventListener('click', function () {
    var p = connectState.lastPayload;
    if (!p) { toast('먼저 [PC 임시저장 큐 보내기]를 눌러 주세요'); return; }
    copyText(JSON.stringify(p, null, 2)).then(function (ok) {
      if (ok) { toast('큐 페이로드 JSON을 복사했습니다'); copyFeedback(blogQueueCopy, '복사됨 ✓'); }
      else toast('복사하지 못했습니다. 미리보기를 길게 눌러 직접 복사해 주세요');
    });
  });
  if (blogQueueDownload) blogQueueDownload.addEventListener('click', queueDownload);
  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-bg-download]') : null;
    if (!btn) return;
    blobDownload('background-data-sample.svg', new Blob([BG_SVG], { type: 'image/svg+xml;charset=utf-8' }));
    toast('백그라운드 자료 SVG 샘플을 다운로드했습니다');
  });
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('.bg-badge') : null;
    if (!b) return;
    toast(b.getAttribute('data-bg-kind') === 'DATA'
      ? 'DATA 샘플 도표입니다. INFO·SHOT은 시트·PC 워커 연결 후 받아옵니다.'
      : 'INFO·SHOT 자료는 시트·PC 워커 연결 후 자동으로 채워집니다 (지금은 DATA 샘플 1종).');
  });
  function initConnect() {
    if (sheetExecUrl) sheetExecUrl.value = connectState.execUrl || '';
    if (permCodeInput) permCodeInput.value = connectState.code || '';
    renderConnectUI();
    if (connectState.codeActive) {
      setPermStatus('저장된 발급코드 권한을 적용 중입니다.', false);
    } else {
      setPermStatus('기본 데모 모드 — 발급코드가 없으면 8개 메뉴가 모두 열립니다.', false);
    }
  }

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
    var geoHas = geoHasContent();
    var videoHas = videoHasContent();
    var draftNames = [];
    if (genHas) draftNames.push('한마디');
    if (blogHas) draftNames.push('블로그');
    if (cardHas) draftNames.push('카드뉴스');
    if (shortsHas) draftNames.push('쇼츠');
    if (geoHas) draftNames.push('GEO');
    if (videoHas) draftNames.push('PiP · CapCut');
    var draftCount = byId('dashDraftCount');
    if (draftCount) draftCount.textContent = draftNames.length + ' / 6';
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

    var geoSt = byId('dashGeoStatus');
    var geoSub = byId('dashGeoSub');
    if (geoSt) geoSt.textContent = geoHas ? '저장됨' : '비어 있음';
    if (geoSub) geoSub.textContent = geoHas
      ? (((geoState.brand || '').trim() || '브랜드 미입력') + ' · ' + geoFormatShort(geoState.format) + ' · 링크 ' + geoLinkCount() + '개')
      : 'GEO 홈페이지에서 4개 파일 만들기';

    var vidSt = byId('dashVideoStatus');
    var vidSub = byId('dashVideoSub');
    if (vidSt) vidSt.textContent = videoHas ? '저장됨' : '기본값';
    if (vidSub) vidSub.textContent = videoSummary();

    var shSt = byId('dashSheetStatus');
    var shSub = byId('dashSheetSub');
    if (shSt) shSt.textContent = connectState.connected ? '연결됨' : '미연결(데모 모드)';
    if (shSub) {
      if (connectState.connected) {
        shSub.textContent = 'health OK' + (connectState.lastTestAt ? ' · ' + fmtStamp(connectState.lastTestAt) : '') + (connectState.codeActive ? ' · 발급코드' : ' · 권한 전체');
      } else if (connectState.execUrl) {
        shSub.textContent = 'URL 저장됨 · 연결 테스트 필요';
      } else {
        shSub.textContent = '설정에서 Apps Script /exec URL 연결';
      }
    }
    var qCnt = byId('dashQueueCount');
    var qSub = byId('dashQueueSub');
    if (qCnt) qCnt.textContent = connectState.queue.length + '건';
    if (qSub) {
      var lp = connectState.lastPayload;
      if (lp) {
        var ttl = String(lp.title || lp.body || '제목 없음').replace(/\s+/g, ' ').slice(0, 20);
        qSub.textContent = '최근: ' + ttl + (connectState.lastTransport === 'sheet' ? ' · 시트 전송' : ' · 로컬 저장');
      } else {
        qSub.textContent = '블로그에서 [PC 임시저장 큐 보내기]';
      }
    }
    var wizAll = wizardSteps();
    var wizDone = 0;
    var wizNext = null;
    wizAll.forEach(function (s) {
      if (s.done) wizDone++;
      else if (!wizNext) wizNext = s;
    });
    var wSt = byId('dashWizardStatus');
    var wSub = byId('dashWizardSub');
    if (wSt) wSt.textContent = wizDone + ' / 5';
    if (wSub) wSub.textContent = (wizDone >= 5) ? '5단계 모두 완료 ✓' : ('다음: ' + (wizNext ? wizNext.label : '5단계'));
    var pSt = byId('dashPeerStatus');
    var pSub = byId('dashPeerSub');
    if (pSt) pSt.textContent = (connectState.peer.consent ? connectState.peer.given : 0) + ' / 5';
    if (pSub) pSub.textContent = connectState.peer.consent ? ('받은 ' + connectState.peer.received + ' / 5 · 동의 기반') : '동의 전 — 설정에서 동의 체크';

    var box = byId('dashRecent');
    if (!box) return;
    box.innerHTML = '';
    var rows = [
      { k: '✨ 한마디 제너레이터', p: ((genState.biz || '').trim() || '우리 가게') + ' · ' + genState.sel.who + ' · ' + genState.sel.thing + ' · ' + genState.sel.tone, s: genHas ? '작성됨' : '기본값', live: genHas, view: 'gen' },
      { k: '📝 블로그', p: blogHas ? ((blogState.title || '').trim() || (blogState.body || '').trim().slice(0, 48)) : '아직 비어 있음', s: blogHas ? '저장됨' : '비어 있음', live: blogHas, view: 'blog' },
      { k: '🃏 카드뉴스', p: (cardState.slides[0].text || '').trim() || '아직 비어 있음', s: cardHas ? '저장됨' : '기본 슬라이드', live: cardHas, view: 'card' },
      { k: '🎬 쇼츠 3문장', p: (shortsState.lines[0] || '').trim() || '기본 3문장', s: shortsHas ? '이어받음' : '기본 3문장', live: shortsHas, view: 'shorts' },
      { k: '🌐 GEO 홈페이지', p: geoHas ? (((geoState.brand || '').trim() || '브랜드 미입력') + ' · ' + geoFormatShort(geoState.format) + ' · 링크 ' + geoLinkCount() + '개') : '아직 비어 있음', s: geoHas ? '저장됨' : '비어 있음', live: geoHas, view: 'geo' },
      { k: '🎥 PiP · CapCut', p: videoSummary(), s: videoHas ? '저장됨' : '기본값', live: videoHas, view: 'video' }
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
  initGeo();
  initVideo();
  initConnect();
  showView('home', { scrollTop: false });
})();
