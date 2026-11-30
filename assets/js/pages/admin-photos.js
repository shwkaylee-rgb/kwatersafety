/* 관리자 > 사이트 사진: 사진 자리마다 사진 바꾸기, 크기·맞춤·초점 조절, 원래대로
   사진 자리 목록과 화면 적용 방법은 assets/js/common.js 의 PHOTO_SLOTS·KWSA_PHOTOS 한 곳에 있습니다.
   설정: settings/sitePhotos { slots: { 자리키: { url, path, w, h, fit, x, y, size, ratio, height, alt, consent, by, byName, at } }, updatedAt, updatedBy }
   사진 파일: Storage site-photos/ (브라우저에서 웹용으로 줄여 WebP(안 되면 JPEG)로 올림) */
import { db, fs, state, toast, errMsg, esc, fmtDate, storageApi, displayName } from '../app.js';
import { logAdmin } from '../admin-log.js';

const KP = window.KWSA_PHOTOS;
const SLOTS = KP ? KP.slots : [];
const MAX_INPUT = 40 * 1024 * 1024;        // 고를 수 있는 원본 사진 최대 크기
const MAX_UPLOAD = 4.8 * 1024 * 1024;      // 줄인 뒤 올릴 수 있는 크기 (storage.rules 5MB 미만)
const DEVICES = { pc: { w: 1280, h: 800, label: '컴퓨터' }, mobile: { w: 390, h: 760, label: '휴대폰' } };
const FIT_NAMES = { cover: '채우기', contain: '전체 보이기' };
const HERO_H = { 100: '화면 가득(기본)', 80: '화면의 80%', 60: '화면의 60%' };
const BANNER_H = { sm: '낮게', md: '보통(기본)', lg: '높게' };
const RATIO_NAMES = { '4:3': '4:3 (기본)', '3:2': '3:2', '16:9': '16:9 가로로 길게', '1:1': '1:1 정사각형', '3:4': '3:4 세로로 길게' };
const SIZE_PRESETS = [[75, '작게'], [100, '보통'], [125, '크게'], [150, '아주 크게']];

let box, saved = {}, ed = null, device = 'pc';
const docRef = () => fs.doc(db, 'settings', 'sitePhotos');
const slotOf = key => SLOTS.find(s => s.key === key);
const defPos = slot => ({ x: 50, y: slot.key.startsWith('banner') ? 40 : 50 });

export async function tabPhotos(container) {
  box = container; ed = null;
  if (!KP) { box.innerHTML = '<p class="board-empty">사진 설정을 불러오지 못했습니다. 페이지를 새로 고쳐 주세요.</p>'; return; }
  box.innerHTML = '<p class="board-empty">불러오는 중…</p>';
  try { const d = await fs.getDoc(docRef()); saved = (d.exists() && d.data().slots) || {}; }
  catch (e) { box.innerHTML = '<p class="board-empty">' + esc(errMsg(e)) + '</p>'; return; }
  renderList();
}

/* ---------- 목록 ---------- */
function thumbHTML(slot, s) {
  s = s || {};
  const fit = s.fit === 'contain' ? 'contain' : 'cover', p = defPos(slot), pos = (s.x ?? p.x) + '% ' + (s.y ?? p.y) + '%';
  if (slot.kind === 'bg') {
    const ar = slot.key === 'hero' ? '16 / 10' : slot.key === 'mission' ? '16 / 7' : '4 / 1.2';
    return '<div class="sp-thumb sp-thumb-bg" style="aspect-ratio:' + ar + ';background-image:url(&quot;' + esc(s.url || slot.def) + '&quot;);background-size:' + fit + ';background-position:' + pos + '"></div>';
  }
  if (slot.kind === 'photo') {
    const ar = KP.ratios[s.ratio] || '4 / 3';
    return s.url ? '<div class="sp-thumb" style="aspect-ratio:' + ar + '"><img src="' + esc(s.url) + '" alt="" style="object-fit:' + fit + ';object-position:' + pos + '"></div>'
      : '<div class="sp-thumb sp-thumb-empty" style="aspect-ratio:' + ar + '"><span>사진 넣을 자리<br><small>(' + esc(slot.hint || '') + ')</small></span></div>';
  }
  return '<div class="sp-thumb sp-thumb-img"><img src="' + esc(s.url || slot.def) + '" alt=""></div>';
}
function statusHTML(slot, s) {
  if (!s) return '<span class="muted">원래 사진</span>' + (slot.kind === 'photo' ? ' <span class="muted">(비어 있음)</span>' : '');
  return (s.url ? '<b class="sp-badge">바꾼 사진</b>' : '<b class="sp-badge sp-badge-soft">크기·위치 조절</b>') +
    ' <small class="muted">' + esc(fmtDate(s.at, true)) + (s.byName ? ' · ' + esc(s.byName) : '') + '</small>';
}
function renderList() {
  const groups = [...new Set(SLOTS.map(s => s.group))];
  box.innerHTML =
    '<p class="form-help sp-intro">홈페이지의 사진 자리마다 사진을 바꾸고, 크기·맞춤 방식·초점(사진에서 꼭 보여야 할 곳)을 조절할 수 있습니다. ' +
      '올린 사진은 웹용으로 자동으로 줄어들고, 저장하면 바로 홈페이지에 반영됩니다. <b>[원래대로]</b>를 누르면 처음 사진으로 돌아갑니다.</p>' +
    groups.map(g => '<section class="sp-group"><h3 class="list-title">' + esc(g) + '</h3><div class="sp-grid">' +
      SLOTS.filter(s => s.group === g).map(slot => {
        const s = saved[slot.key];
        return '<article class="sp-card" data-key="' + slot.key + '">' + thumbHTML(slot, s) +
          '<div class="sp-card-body"><b>' + esc(slot.label) + '</b>' +
            (slot.faces ? '<small class="sp-faces">학생 얼굴 주의 · 게시 동의 확인 필요</small>' : '') +
            '<small><a href="' + slot.page + '" target="_blank" rel="noopener">' + esc(slot.page) + ' 보기 ↗</a></small>' +
            '<span class="sp-status">' + statusHTML(slot, s) + '</span></div>' +
          '<div class="btn-row sp-card-btns"><button type="button" class="btn btn-primary btn-sm" data-pick="' + slot.key + '">사진 바꾸기</button>' +
            '<button type="button" class="btn btn-outline btn-sm" data-edit="' + slot.key + '">크기·위치 조절</button>' +
            (s ? '<button type="button" class="link-btn" data-reset="' + slot.key + '">원래대로</button>' : '') + '</div></article>';
      }).join('') + '</div></section>').join('');
  box.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', () => openEditor(b.dataset.pick, true)));
  box.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => openEditor(b.dataset.edit, false)));
  box.querySelectorAll('[data-reset]').forEach(b => b.addEventListener('click', () => resetSlot(b.dataset.reset)));
}

/* ---------- 원래대로 ---------- */
async function resetSlot(key) {
  const slot = slotOf(key), s = saved[key];
  if (!s || !confirm('「' + slot.label + '」을(를) 원래 사진·크기로 되돌릴까요?' + (s.url ? '\n올렸던 사진 파일도 지워집니다.' : ''))) return false;
  try {
    await fs.updateDoc(docRef(), new fs.FieldPath('slots', key), fs.deleteField(), 'updatedAt', fs.serverTimestamp(), 'updatedBy', state.user.uid);
    if (s.path) removeFile(s.path);
    delete saved[key];
    logAdmin('사이트 사진 원래대로', slot.label, s.url ? '바꾼 사진을 지우고 처음 사진으로' : '크기·위치 조절을 처음대로');
    toast('원래대로 되돌렸습니다.');
    if (ed && ed.slot.key === key) closeEditor(true); else renderList();
    return true;
  } catch (e) { toast(errMsg(e)); return false; }
}
async function removeFile(path) {
  if (!/^site-photos\//.test(path || '')) return;
  try { const { m, s } = await storageApi(); await m.deleteObject(m.ref(s, path)); } catch (e) { console.warn('예전 사진 파일을 지우지 못했습니다.', e); }
}

/* ---------- 사진 줄이기 (웹용) ---------- */
function loadImage(file) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => { URL.revokeObjectURL(url); ok(im); };
    im.onerror = () => { URL.revokeObjectURL(url); no(new Error('사진을 열 수 없습니다. JPG·PNG·WebP 사진을 골라 주세요. (아이폰 HEIC 사진은 JPG로 바꿔 올려 주세요)')); };
    im.src = url;
  });
}
const toBlob = (c, type, q) => new Promise(r => c.toBlob(r, type, q));
async function shrink(file, maxW) {
  const im = await loadImage(file);
  const k = Math.min(1, maxW / im.naturalWidth, 4000 / im.naturalHeight);
  const w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
  g.drawImage(im, 0, 0, w, h);
  let blob = await toBlob(c, 'image/webp', 0.82);
  if (!blob || blob.type !== 'image/webp') {   // WebP를 못 만드는 브라우저: 흰 바탕 JPEG
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(im, 0, 0, w, h);
    blob = await toBlob(c, 'image/jpeg', 0.85);
  }
  for (const q of [0.7, 0.55]) if (blob && blob.size > MAX_UPLOAD) blob = await toBlob(c, blob.type, q);
  if (!blob || blob.size > MAX_UPLOAD) throw new Error('사진을 충분히 줄이지 못했습니다. 더 작은 사진을 골라 주세요.');
  return { blob, w, h, type: blob.type, from: { w: im.naturalWidth, h: im.naturalHeight, size: file.size } };
}
const kb = n => n > 1024 * 1024 ? (n / 1024 / 1024).toFixed(1) + 'MB' : Math.round(n / 1024) + 'KB';

/* ---------- 편집 화면 ---------- */
function openEditor(key, pick) {
  const slot = slotOf(key), s = saved[key] || {}, p = defPos(slot);
  ed = { slot, pending: null, dirty: false,
    d: { fit: s.fit === 'contain' ? 'contain' : 'cover', x: s.x ?? p.x, y: s.y ?? p.y, size: s.size || 100, ratio: s.ratio || (slot.kind === 'photo' ? '4:3' : 'auto'),
      height: s.height || (slot.height === 'hero' ? 100 : 'md'), alt: s.alt ?? (slot.kind === 'photo' ? slot.hint || '' : ''), consent: !!s.consent } };
  const d = ed.d, opt = (name, map, v) => Object.entries(map).map(([k, t]) =>
    '<label class="sp-opt"><input type="radio" name="' + name + '" value="' + k + '"' + (String(k) === String(v) ? ' checked' : '') + '><span>' + t + '</span></label>').join('');
  let sizeHTML = '';
  if (slot.height === 'hero') sizeHTML = '<fieldset class="sp-field"><legend>높이</legend><div class="sp-opts">' + opt('height', HERO_H, d.height) + '</div></fieldset>';
  if (slot.height === 'banner') sizeHTML = '<fieldset class="sp-field"><legend>배너 높이</legend><div class="sp-opts">' + opt('height', BANNER_H, d.height) + '</div></fieldset>';
  if (slot.kind === 'photo') sizeHTML = '<fieldset class="sp-field"><legend>사진 칸 비율</legend><div class="sp-opts">' + opt('ratio', RATIO_NAMES, d.ratio) + '</div>' +
    '<p class="form-help">세 칸이 나란히 있으므로 세 칸을 같은 비율로 맞추면 보기 좋습니다.</p></fieldset>';
  if (slot.kind === 'img') sizeHTML =
    '<fieldset class="sp-field"><legend>표시 크기 <b id="sp-size-v">' + d.size + '%</b></legend>' +
      '<div class="sp-opts">' + SIZE_PRESETS.map(([v, t]) => '<button type="button" class="chip" data-size="' + v + '">' + t + '</button>').join('') + '</div>' +
      '<input type="range" name="size" min="40" max="160" step="5" value="' + d.size + '" aria-label="표시 크기(%)">' +
      '<p class="form-help">원래 크기를 100%로 봅니다. 놓인 칸보다 커지지는 않습니다.</p></fieldset>' +
    '<fieldset class="sp-field"><legend>사진 비율</legend><div class="sp-opts">' + opt('ratio', { auto: '사진 원래 비율(기본)', ...RATIO_NAMES, '4:3': '4:3' }, d.ratio) + '</div></fieldset>';

  box.innerHTML =
    '<p><button type="button" class="link-btn" data-back>← 사진 자리 목록</button></p>' +
    '<div class="sp-editor">' +
      '<div class="sp-controls">' +
        '<h3 class="sp-title">' + esc(slot.group) + ' · ' + esc(slot.label) + '</h3>' +
        (slot.note ? '<p class="form-help">' + esc(slot.note) + '</p>' : '') +
        '<label class="sp-drop" id="sp-drop"><input type="file" accept="image/*" id="sp-file" hidden>' +
          '<b>새 사진 고르기</b><span>눌러서 고르거나 사진을 여기로 끌어 놓으세요</span>' +
          '<small>가로 최대 ' + slot.maxW + 'px의 웹용 사진(WebP)으로 자동으로 줄여 올립니다.</small></label>' +
        '<p class="form-help" id="sp-fileinfo">' + (saved[slot.key]?.url ? '지금 사진: 바꾼 사진 (' + (saved[slot.key].w || '?') + '×' + (saved[slot.key].h || '?') + ')' : '지금 사진: 원래 사진') + '</p>' +
        sizeHTML +
        '<fieldset class="sp-field"><legend>맞춤 방식</legend><div class="sp-opts">' +
          opt('fit', { cover: '채우기 — 칸을 꽉 채움(가장자리가 잘릴 수 있음)', contain: '전체 보이기 — 사진 전체가 보임(여백이 생길 수 있음)' }, d.fit) + '</div></fieldset>' +
        '<fieldset class="sp-field" id="sp-focus-field"><legend>초점 위치 <small>— 사진을 누르거나 끌어서 꼭 보여야 할 곳을 고르세요 (방향키도 됩니다)</small></legend>' +
          '<div class="sp-focus" id="sp-focus" tabindex="0" role="slider" aria-label="초점 위치"><img id="sp-focus-img" alt=""><span class="sp-dot" id="sp-dot"></span></div>' +
          '<p class="form-help" id="sp-focus-empty" hidden>사진을 먼저 골라 주세요.</p>' +
          '<div class="form-row"><label>좌우 <small id="sp-x-v"></small><input type="range" name="x" min="0" max="100" value="' + d.x + '"></label>' +
          '<label>위아래 <small id="sp-y-v"></small><input type="range" name="y" min="0" max="100" value="' + d.y + '"></label></div>' +
          '<p class="form-help" id="sp-focus-help"></p></fieldset>' +
        (slot.kind !== 'bg' ? '<label class="sp-field">사진 설명 <small>(화면을 볼 수 없는 분과 검색엔진이 읽습니다)</small><input name="alt" maxlength="120" value="' + esc(d.alt) + '"></label>' : '') +
        (slot.faces ? '<label class="check sp-consent"><input type="checkbox" name="consent"' + (d.consent ? ' checked' : '') + '> <span><b>학생 얼굴이 식별되지 않거나, 게시 동의(학교·보호자)를 받은 사진입니다.</b> <small>(필수)</small></span></label>' : '') +
        '<div class="btn-row"><button type="button" class="btn btn-primary" id="sp-save">저장하고 홈페이지에 반영</button>' +
          '<button type="button" class="btn btn-outline" data-back>취소</button>' +
          (saved[slot.key] ? '<button type="button" class="link-btn" id="sp-reset">원래대로</button>' : '') + '</div>' +
      '</div>' +
      '<div class="sp-preview">' +
        '<div class="sp-preview-head"><b>미리보기</b><div class="chips">' + Object.entries(DEVICES).map(([k, v]) =>
          '<button type="button" class="chip' + (k === device ? ' is-active' : '') + '" data-device="' + k + '">' + v.label + '</button>').join('') + '</div></div>' +
        '<div class="sp-frame-wrap" id="sp-wrap"><iframe id="sp-frame" title="미리보기: ' + esc(slot.page) + '" src="' + slot.page + '#kwsa-photo-preview" tabindex="-1"></iframe></div>' +
        '<p class="form-help">실제 페이지를 ' + '줄여서 보여 줍니다. 저장하기 전에는 다른 사람에게 보이지 않습니다.</p>' +
      '</div>' +
    '</div>';

  const $ = sel => box.querySelector(sel);
  box.querySelectorAll('[data-back]').forEach(b => b.addEventListener('click', () => closeEditor()));
  $('#sp-reset')?.addEventListener('click', () => resetSlot(slot.key));
  $('#sp-save').addEventListener('click', save);
  box.querySelectorAll('[data-device]').forEach(b => b.addEventListener('click', () => {
    device = b.dataset.device;
    box.querySelectorAll('[data-device]').forEach(x => x.classList.toggle('is-active', x === b));
    layoutFrame(); setTimeout(() => updatePreview(true), 60);
  }));
  const change = () => { ed.dirty = true; syncFocus(); updatePreview(false); };
  box.querySelectorAll('input[type=radio]').forEach(r => r.addEventListener('change', () => { d[r.name] = r.name === 'height' && slot.height === 'hero' ? Number(r.value) : r.value; change(); }));
  box.querySelectorAll('input[name=x],input[name=y]').forEach(r => r.addEventListener('input', () => { d[r.name] = Number(r.value); change(); }));
  const sizeIn = $('input[name=size]');
  if (sizeIn) {
    sizeIn.addEventListener('input', () => { d.size = Number(sizeIn.value); change(); });
    box.querySelectorAll('[data-size]').forEach(b => b.addEventListener('click', () => { d.size = Number(b.dataset.size); sizeIn.value = d.size; change(); }));
  }
  $('input[name=alt]')?.addEventListener('input', e => { d.alt = e.target.value; ed.dirty = true; });
  $('input[name=consent]')?.addEventListener('change', e => { d.consent = e.target.checked; ed.dirty = true; });

  // 사진 고르기 (누르기·끌어 놓기)
  const file = $('#sp-file'), drop = $('#sp-drop');
  file.addEventListener('change', () => file.files[0] && pickFile(file.files[0]));
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('is-over'); }));
  drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) pickFile(f); });

  // 초점 고르기
  const fbox = $('#sp-focus');
  const setXY = (cx, cy) => {
    const r = $('#sp-focus-img').getBoundingClientRect();
    if (!r.width) return;
    d.x = Math.round(Math.max(0, Math.min(100, (cx - r.left) / r.width * 100)));
    d.y = Math.round(Math.max(0, Math.min(100, (cy - r.top) / r.height * 100)));
    $('input[name=x]').value = d.x; $('input[name=y]').value = d.y; change();
  };
  let dragging = false;
  fbox.addEventListener('pointerdown', e => { dragging = true; fbox.setPointerCapture(e.pointerId); setXY(e.clientX, e.clientY); });
  fbox.addEventListener('pointermove', e => { if (dragging) setXY(e.clientX, e.clientY); });
  fbox.addEventListener('pointerup', () => { dragging = false; });
  fbox.addEventListener('keydown', e => {
    const step = e.shiftKey ? 10 : 2, mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!mv) return;
    e.preventDefault();
    d.x = Math.max(0, Math.min(100, d.x + mv[0])); d.y = Math.max(0, Math.min(100, d.y + mv[1]));
    $('input[name=x]').value = d.x; $('input[name=y]').value = d.y; change();
  });

  $('#sp-frame').addEventListener('load', () => updatePreview(true));
  window.addEventListener('resize', layoutFrame);
  layoutFrame(); syncFocus();
  const top = box.getBoundingClientRect().top + window.scrollY - 90;
  if (window.scrollY > top) window.scrollTo(0, top);
  if (pick) file.click();
}

function closeEditor(force) {
  if (!force && ed && ed.dirty && !confirm('저장하지 않은 변경이 있습니다. 그래도 목록으로 돌아갈까요?')) return;
  if (ed && ed.pending) URL.revokeObjectURL(ed.pending.url);
  window.removeEventListener('resize', layoutFrame);
  ed = null; renderList();
}

async function pickFile(file) {
  const info = box.querySelector('#sp-fileinfo');
  if (!/^image\//.test(file.type)) { toast('사진 파일만 올릴 수 있습니다.'); return; }
  if (file.size > MAX_INPUT) { toast('40MB보다 큰 사진은 고를 수 없습니다.'); return; }
  info.textContent = '사진을 웹용으로 줄이는 중…';
  try {
    const r = await shrink(file, ed.slot.maxW);
    if (ed.pending) URL.revokeObjectURL(ed.pending.url);
    ed.pending = { ...r, url: URL.createObjectURL(r.blob), name: file.name };
    ed.dirty = true;
    info.innerHTML = '새 사진: <b>' + esc(file.name) + '</b> — ' + r.from.w + '×' + r.from.h + ' (' + kb(r.from.size) + ') → <b>' + r.w + '×' + r.h + ' ' + (r.type === 'image/webp' ? 'WebP' : 'JPEG') + ' (' + kb(r.blob.size) + ')</b>' +
      (r.from.w < ed.slot.maxW * 0.6 && ed.slot.kind === 'bg' ? '<br><span class="sp-warn">사진이 작아서 큰 화면에서는 흐릿하게 보일 수 있습니다. 가로 ' + ed.slot.maxW + 'px 이상 사진을 권합니다.</span>' : '');
    syncFocus(); updatePreview(true);
  } catch (e) { info.textContent = ''; toast(e.message || errMsg(e)); }
}

// 지금 편집 중인 사진(새로 고른 사진 → 바꾼 사진 → 원래 사진 순)
function currentUrl() {
  const s = saved[ed.slot.key] || {};
  return ed.pending ? ed.pending.url : s.url || (ed.slot.kind === 'photo' ? '' : ed.slot.def);
}
function draftSetting() {
  const { slot, d, pending } = ed, s = saved[slot.key] || {};
  const o = { fit: d.fit, x: d.x, y: d.y };
  if (slot.height) o.height = d.height;
  if (slot.kind === 'photo') o.ratio = d.ratio;
  if (slot.kind === 'img') { o.size = d.size; o.ratio = d.ratio; }
  if (slot.kind !== 'bg') o.alt = String(d.alt || '').trim().slice(0, 120);
  if (slot.faces) o.consent = !!d.consent;
  if (pending) Object.assign(o, { url: pending.url, w: pending.w, h: pending.h });
  else if (s.url) Object.assign(o, { url: s.url, path: s.path, w: s.w, h: s.h });
  return o;
}
function syncFocus() {
  if (!ed) return;
  const $ = sel => box.querySelector(sel), url = currentUrl(), { d, slot } = ed;
  const img = $('#sp-focus-img'), fixedRatio = slot.kind !== 'img' || d.ratio !== 'auto';
  $('#sp-focus').hidden = !url; $('#sp-focus-empty').hidden = !!url;
  if (url && img.getAttribute('src') !== url) img.src = url;
  $('#sp-dot').style.left = d.x + '%'; $('#sp-dot').style.top = d.y + '%';
  $('#sp-x-v').textContent = d.x + '%'; $('#sp-y-v').textContent = d.y + '%';
  const sv = $('#sp-size-v'); if (sv) sv.textContent = d.size + '%';
  box.querySelectorAll('[data-size]').forEach(b => b.classList.toggle('is-active', Number(b.dataset.size) === d.size));
  $('#sp-focus-field').classList.toggle('is-off', !fixedRatio);
  $('#sp-focus-help').textContent = !fixedRatio ? '사진 원래 비율로 보일 때는 잘리는 곳이 없어 초점이 쓰이지 않습니다. 비율을 고르면 초점이 적용됩니다.'
    : d.fit === 'contain' ? '전체 보이기에서는 남는 여백 쪽으로 사진이 붙는 위치를 정합니다.' : '칸 모양에 맞게 잘릴 때 이 점이 최대한 화면 안에 남도록 맞춥니다.';
}

/* ---------- 미리보기 (실제 페이지를 iframe으로 줄여서) ---------- */
function layoutFrame() {
  const wrap = box && box.querySelector('#sp-wrap'), fr = wrap && wrap.querySelector('iframe');
  if (!fr) return;
  const dev = DEVICES[device], avail = wrap.clientWidth || 600;
  const k = device === 'pc' ? avail / dev.w : Math.min(1, avail / dev.w, 560 / dev.h);
  fr.style.width = dev.w + 'px'; fr.style.height = dev.h + 'px';
  fr.style.transform = 'scale(' + k + ')';
  fr.style.left = Math.max(0, (avail - dev.w * k) / 2) + 'px';
  wrap.style.height = Math.round(dev.h * k) + 'px';
}
function updatePreview(scroll) {
  if (!ed) return;
  const fr = box.querySelector('#sp-frame'), w = fr && fr.contentWindow;
  if (!w || !w.KWSA_PHOTOS) return;   // 아직 불러오는 중이면 load 때 다시 부름
  const map = { ...saved, [ed.slot.key]: draftSetting() };
  // 공통 배너를 볼 때는 메뉴별 배너 설정을 잠시 빼서 공통 배너가 보이게 함
  if (ed.slot.key === 'banner') SLOTS.filter(s => s.banner).forEach(s => delete map[s.key]);
  try {
    w.KWSA_PHOTOS.apply(map);
    if (!scroll) return;
    const doc = w.document, sel = ed.slot.banner ? '.sub-banner' : ed.slot.sel;
    const el = doc.querySelector(sel);
    if (!el || ed.slot.kind === 'bg') w.scrollTo(0, el && ed.slot.key === 'mission' ? el.offsetTop - 80 : 0);
    else el.scrollIntoView({ block: 'center' });
  } catch (e) { console.warn(e); }
}

/* ---------- 저장 ---------- */
async function save() {
  const { slot, d, pending } = ed, old = saved[slot.key] || {};
  const hasPhoto = !!(pending || old.url);
  if (slot.faces && hasPhoto && !d.consent) { toast('학생 얼굴 확인(게시 동의) 항목에 체크해 주세요.'); box.querySelector('input[name=consent]')?.focus(); return; }
  const btn = box.querySelector('#sp-save'); btn.disabled = true; btn.textContent = pending ? '사진 올리는 중…' : '저장하는 중…';
  let newPath = '';
  try {
    const o = draftSetting();
    if (pending) {
      const { m, s } = await storageApi();
      newPath = 'site-photos/' + slot.key + '-' + Date.now() + (pending.type === 'image/webp' ? '.webp' : '.jpg');
      const ref = m.ref(s, newPath);
      await m.uploadBytes(ref, pending.blob, { contentType: pending.type, cacheControl: 'public, max-age=31536000' });
      o.url = await m.getDownloadURL(ref); o.path = newPath;
    }
    Object.keys(o).forEach(k => o[k] === undefined && delete o[k]);
    o.by = state.user.uid; o.byName = displayName(); o.at = fs.serverTimestamp();
    try {
      await fs.updateDoc(docRef(), new fs.FieldPath('slots', slot.key), o, 'updatedAt', fs.serverTimestamp(), 'updatedBy', state.user.uid);
    } catch (e) {
      if (e.code !== 'not-found') throw e;
      await fs.setDoc(docRef(), { slots: { [slot.key]: o }, updatedAt: fs.serverTimestamp(), updatedBy: state.user.uid });
    }
    if (pending && old.path && old.path !== newPath) removeFile(old.path);
    const parts = [FIT_NAMES[o.fit], '초점 ' + o.x + '%·' + o.y + '%'];
    if (slot.height === 'hero') parts.push('높이 ' + HERO_H[o.height]);
    if (slot.height === 'banner') parts.push('높이 ' + BANNER_H[o.height]);
    if (o.ratio) parts.push('비율 ' + (o.ratio === 'auto' ? '원래' : o.ratio));
    if (o.size) parts.push('크기 ' + o.size + '%');
    if (pending) parts.unshift('새 사진 ' + pending.w + '×' + pending.h);
    if (slot.faces && pending) parts.push('게시 동의 확인');
    logAdmin(pending ? '사이트 사진 바꿈' : '사이트 사진 조절', slot.label, parts.join(' · '));
    saved[slot.key] = { ...o, at: new Date() };
    toast('저장했습니다. 홈페이지에 바로 반영됩니다.');
    closeEditor(true);
  } catch (e) {
    if (newPath) removeFile(newPath);
    toast(errMsg(e)); btn.disabled = false; btn.textContent = '저장하고 홈페이지에 반영';
  }
}
