// 테이블 탭: 엑셀처럼 보고 고치는 표. 셀 선택·입력·복사·붙여넣기·행 추가/삭제·되돌리기를 맡는다.
(() => {
  'use strict';
  const T = window.GachaTables, KEY = 'gacha-tables-v2', OLD_KEY = 'gacha-tables-v1';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const fmt = n => Number(n).toLocaleString('ko-KR');
  const copy = x => JSON.parse(JSON.stringify(x));

  window.mountSheet = (root, onApply) => {
    const $ = s => root.querySelector(s), tip = document.querySelector('#tip');
    let base = T.defaultTables(Date.now()), tables = copy(base);
    try {
      let saved = JSON.parse(localStorage.getItem(KEY));
      if (!saved) {
        // GachaInfo 를 두 테이블로 나누기 전에 저장한 값이면, 구조가 그대로인 두 테이블만 이어받는다
        const old = JSON.parse(localStorage.getItem(OLD_KEY));
        if (old) saved = Object.fromEntries(['base', 'tables'].map(k => [k, { ...copy(base), GachaShop: old[k].GachaShop, GachaConfig: old[k].GachaConfig }]));
      }
      if (saved && Object.keys(T.SCHEMA).every(t => Array.isArray(saved.tables[t]) && Array.isArray(saved.base[t]))) ({ base, tables } = saved);
      // IsPityTarget 이 생기기 전에 저장한 값이면 그때의 규칙(5성 캐릭터가 천장 대상)대로 채운다
      for (const data of [base, tables]) for (const r of data.GachaInfo) {
        const head = T.groupInfo(data, r.RewardGroupID).list[0];
        r.IsPityTarget ??= head?.grade === 5 && head.type === 'Character' ? 'TRUE' : 'FALSE';
      }
      // 고치지 않은 설정은 바뀐 기획서 값을 따른다
      for (const now of T.defaultTables(Date.now()).GachaConfig) {
        const b = base.GachaConfig.find(x => x.ConfigKey === now.ConfigKey), t = tables.GachaConfig.find(x => x.ConfigKey === now.ConfigKey);
        if (b && t && t.Value === b.Value) t.Value = now.Value;
        if (b && t && t.Desc === b.Desc) t.Desc = now.Desc;
        if (b) { b.Value = now.Value; b.Desc = now.Desc; }
      }
    } catch { /* 저장된 값이 없거나 읽을 수 없으면 기획서 값으로 시작한다 */ }

    let name = 'GachaShop', issues = [], undo = [], editing = null, dragging = false;
    const sel = { r: 0, c: 0, r2: 0, c2: 0 };
    const schema = () => T.SCHEMA[name], rows = () => tables[name], cols = () => schema().cols;
    const range = () => ({ r1: Math.min(sel.r, sel.r2), r2: Math.max(sel.r, sel.r2), c1: Math.min(sel.c, sel.c2), c2: Math.max(sel.c, sel.c2) });
    const baseRow = r => base[name].find(x => x[schema().pk] === r[schema().pk]);
    const issueAt = (r, c) => issues.find(x => x.table === name && x.row === r && x.col === c);

    root.innerHTML = `
      <div class="sheet-top"><div><h2></h2><p class="muted"></p></div><div class="row">
        <button data-act="undo">되돌리기</button><button data-act="add">선택한 행 복제</button><button data-act="del">선택한 행 삭제</button><button data-act="reset">기본값으로</button></div></div>
      <div class="fx-bar"><b></b><span></span></div>
      <div class="grid" tabindex="0" role="grid" aria-label="데이터 테이블"><table><thead></thead><tbody></tbody></table></div>
      <div class="sheet-foot"><div class="sheet-tabs" role="tablist" aria-label="테이블"></div><div class="sheet-sum"></div></div>
      <div class="sheet-msg" role="status"></div>
      <datalist id="targetList">${Object.entries(T.TARGETS).map(([id, t]) => `<option value="${id}">${t.grade}성 ${t.name}${t.spare ? ' (미사용)' : ''}</option>`).join('')}</datalist>`;
    const grid = $('.grid'), body = $('tbody');

    /* 그리기 */
    function drawAll() {
      $('h2').innerHTML = `${name} <small>${schema().page ? `기획서 ${schema().page}p${schema().changed ? ' 에서 구조 변경' : ''}` : '새로 추가한 테이블'}</small>`;
      $('.sheet-top p').textContent = schema().desc;
      $('thead').innerHTML = `<tr><th class="no"></th>${cols().map((c, i) => `<th data-c="${i}"><b>${c.name}</b><i>${c.type}</i></th>`).join('')}</tr>`;
      drawBody(); grid.scrollTop = grid.scrollLeft = 0;
    }
    function drawBody() {
      body.innerHTML = rows().map((r, i) => {
        const b = baseRow(r);
        return `<tr><th class="no${b ? '' : ' new'}" data-r="${i}">${i + 1}</th>${cols().map((c, j) => {
          const v = r[c.name], ref = T.refName(tables, name, c.name, r), is = issueAt(i, c.name);
          const cls = [c.type === 'int' ? 'n' : '', c.name === 'Desc' ? 'long' : '', is ? (is.level === 'error' ? 'err' : 'warn') : '', b && b[c.name] !== v ? 'mod' : ''].join(' ');
          return `<td class="${cls}" data-r="${i}" data-c="${j}">${esc(v)}${ref ? `<em>${esc(ref)}</em>` : ''}</td>`;
        }).join('')}</tr>`;
      }).join('');
      $('.sheet-tabs').innerHTML = Object.keys(T.SCHEMA).map(t => {
        const bad = issues.some(x => x.table === t && x.level === 'error');
        return `<button role="tab" data-sheet="${t}" aria-selected="${t === name}">${t}<small>${tables[t].length}행</small>${bad ? '<i class="dot" title="오류 있음"></i>' : ''}</button>`;
      }).join('');
      drawMessage(); drawSelection();
    }
    function drawMessage() {
      const errs = issues.filter(x => x.level === 'error'), list = [...errs, ...issues.filter(x => x.level === 'warn')];
      const changed = JSON.stringify(tables) !== JSON.stringify(base);
      $('.sheet-msg').innerHTML = `<p class="${errs.length ? 'bad' : 'ok'}">${errs.length ? `✕ 오류 ${errs.length}건. 모두 고칠 때까지 모집은 마지막 정상 값으로 동작합니다` : changed ? '✓ 고친 값이 모집과 확률 검증에 적용되어 있습니다' : '✓ 기본값 그대로입니다'}</p>`
        + list.slice(0, 6).map(x => `<button data-go="${issues.indexOf(x)}" class="${x.level}">${x.table} ${x.row + 1}행 ${x.col}: ${esc(x.msg)}</button>`).join('')
        + (list.length > 6 ? `<p class="muted">외 ${list.length - 6}건</p>` : '');
      $('[data-act=undo]').disabled = !undo.length; $('[data-act=reset]').disabled = !changed;
      $('[data-act=add]').disabled = $('[data-act=del]').disabled = !rows().length;
    }
    function drawSelection(scroll) {
      const n = rows().length, q = range();
      for (const k of ['r', 'r2']) sel[k] = Math.max(0, Math.min(sel[k], n - 1));
      let sum = 0, nums = 0, count = 0;
      [...body.rows].forEach((tr, i) => [...tr.cells].forEach((td, j) => {
        const inR = i >= q.r1 && i <= q.r2;
        if (!j) return td.classList.toggle('on', inR);
        const on = inR && j - 1 >= q.c1 && j - 1 <= q.c2;
        td.classList.toggle('sel', on); td.classList.toggle('cur', i === sel.r && j - 1 === sel.c);
        if (on) { count++; const c = cols()[j - 1], v = rows()[i][c.name]; if (c.type === 'int' && /^\d+$/.test(v)) { sum += +v; nums++; } }
      }));
      [...$('thead').rows[0].cells].forEach((th, j) => th.classList.toggle('on', j > 0 && j - 1 >= q.c1 && j - 1 <= q.c2));
      const c = cols()[sel.c], r = rows()[sel.r];
      $('.fx-bar b').textContent = r ? `${c.name} · ${sel.r + 1}행` : '행 없음';
      $('.fx-bar span').textContent = r ? c.desc : '';
      const groups = {};
      if (name === 'GachaInfo') for (const x of rows()) groups[x.GachaGroupID] = (groups[x.GachaGroupID] || 0) + (+x.Weight || 0);
      $('.sheet-sum').innerHTML = Object.entries(groups).map(([g, v]) => `<span class="${v === 10000 ? '' : 'bad'}">그룹 ${esc(g)} Weight 합 <b>${fmt(v)}</b></span>`).join('')
        + (count > 1 ? `<span>선택 <b>${count}칸</b>${nums > 1 ? ` · 합계 <b>${fmt(sum)}</b>` : ''}</span>` : '');
      if (scroll) {
        const td = body.rows[sel.r2]?.cells[sel.c2 + 1]; if (!td) return;
        const g = grid.getBoundingClientRect(), t = td.getBoundingClientRect(), top = $('thead').offsetHeight, left = body.rows[0].cells[0].offsetWidth;
        if (t.top < g.top + top) grid.scrollTop -= g.top + top - t.top; else if (t.bottom > g.top + grid.clientHeight) grid.scrollTop += t.bottom - g.top - grid.clientHeight;
        if (t.left < g.left + left) grid.scrollLeft -= g.left + left - t.left; else if (t.right > g.left + grid.clientWidth) grid.scrollLeft += t.right - g.left - grid.clientWidth;
      }
    }
    function select(r, c, extend) {
      r = Math.max(0, Math.min(r, rows().length - 1)); c = Math.max(0, Math.min(c, cols().length - 1));
      sel.r2 = r; sel.c2 = c; if (!extend) { sel.r = r; sel.c = c; }
      drawSelection(true);
    }
    function open(t) { name = t; Object.assign(sel, { r: 0, c: 0, r2: 0, c2: 0 }); drawAll(); }

    /* 고치기 */
    function check() {
      const out = T.build(tables, Date.now()); issues = out.issues;
      if (out.game) onApply(out.game);
    }
    function change(fn) {
      const before = JSON.stringify(tables); fn();
      if (JSON.stringify(tables) === before) return drawBody();
      undo.push(before); if (undo.length > 100) undo.shift();
      saved();
    }
    function saved() {
      try {
        if (JSON.stringify(tables) === JSON.stringify(base)) [KEY, OLD_KEY].forEach(k => localStorage.removeItem(k)); else localStorage.setItem(KEY, JSON.stringify({ base, tables }));
      } catch { /* 저장할 수 없는 환경이면 새로고침할 때 기획서 값으로 돌아간다 */ }
      check(); drawBody();
    }
    const nextPk = () => String(rows().reduce((m, r) => Math.max(m, +r[schema().pk] || 0), 0) + 1);
    const cloneRow = r => ({ ...r, [schema().pk]: schema().pk === 'ConfigKey' ? '' : nextPk() });
    function addRows() {
      const q = range(), n = q.r2 - q.r1 + 1;
      change(() => { rows().slice(q.r1, q.r2 + 1).forEach((r, i) => rows().splice(q.r2 + 1 + i, 0, cloneRow(r))); });
      sel.r = q.r2 + 1; sel.r2 = q.r2 + n; sel.c = 0; sel.c2 = cols().length - 1; drawSelection(true);
    }
    function removeRows() { const q = range(); change(() => rows().splice(q.r1, q.r2 - q.r1 + 1)); select(q.r1, sel.c); }
    function paste(text) {
      const data = text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map(l => l.split('\t')), q = range();
      const one = data.length === 1 && data[0].length === 1;
      const h = one ? q.r2 - q.r1 + 1 : data.length, w = one ? q.c2 - q.c1 + 1 : data[0].length;
      change(() => {
        for (let i = 0; i < h; i++) {
          if (!rows()[q.r1 + i]) rows().push(Object.fromEntries(cols().map(c => [c.name, ''])));
          for (let j = 0; j < w; j++) { const c = cols()[q.c1 + j]; if (c) rows()[q.r1 + i][c.name] = T.normalize(c, one ? data[0][0] : data[i][j]); }
        }
      });
      sel.r = q.r1; sel.c = q.c1; sel.r2 = q.r1 + h - 1; sel.c2 = Math.min(q.c1 + w - 1, cols().length - 1); drawSelection();
    }
    function edit(clear) {
      const r = rows()[sel.r], c = cols()[sel.c]; if (!r) return;
      select(sel.r, sel.c);
      const td = body.rows[sel.r].cells[sel.c + 1], opts = c.type === 'bool' ? ['TRUE', 'FALSE'] : c.options;
      td.style.minWidth = td.offsetWidth + 'px'; td.classList.add('editing');
      td.innerHTML = opts ? `<select aria-label="${c.name}">${opts.map(o => `<option>${o}</option>`).join('')}</select>`
        : `<input aria-label="${c.name}" ${c.name === 'TargetID' ? 'list="targetList"' : ''} ${c.type === 'datetime' ? 'placeholder="2026-11-01 11:00"' : ''}>`;
      const el = td.firstElementChild; el.value = clear && !opts ? '' : r[c.name]; el.focus(); if (!clear && el.select) el.select();
      const done = keep => {
        if (editing !== done) return; editing = null;
        if (keep) change(() => { r[c.name] = T.normalize(c, el.value); }); else drawBody();
      };
      editing = done; hideTip();
      el.onblur = () => done(true);
      if (opts) el.onchange = () => { done(true); grid.focus({ preventScroll: true }); };
      el.onkeydown = e => {
        e.stopPropagation(); if (e.isComposing) return;
        const move = { Enter: [e.shiftKey ? -1 : 1, 0], Tab: [0, e.shiftKey ? -1 : 1], Escape: [0, 0] }[e.key];
        if (!move) return;
        e.preventDefault(); done(e.key !== 'Escape'); grid.focus({ preventScroll: true }); select(sel.r + move[0], sel.c + move[1]);
      };
    }
    function undoOne() { if (!undo.length) return; tables = JSON.parse(undo.pop()); saved(); }

    /* 마우스 */
    grid.addEventListener('mousedown', e => {
      if (e.target.closest('.editing') || e.button) return;
      const cell = e.target.closest('td,th'); if (!cell) return;
      e.preventDefault(); if (editing) editing(true); grid.focus({ preventScroll: true });
      const { r, c } = cell.dataset;
      if (r !== undefined && c !== undefined) { select(+r, +c, e.shiftKey); dragging = true; }
      else if (r !== undefined) { if (!e.shiftKey) sel.r = +r; sel.r2 = +r; sel.c = 0; sel.c2 = cols().length - 1; drawSelection(); }
      else if (c !== undefined) { Object.assign(sel, { r: 0, r2: rows().length - 1, c: +c, c2: +c }); drawSelection(); }
    });
    addEventListener('mouseup', () => { dragging = false; });
    grid.addEventListener('dblclick', e => { if (e.target.closest('td') && !editing) edit(false); });

    /* 설명 팝업 */
    const hideTip = () => { tip.hidden = true; };
    function showTip(cell) {
      const c = cols()[cell.dataset.c]; if (!c) return hideTip();
      let html;
      if (cell.tagName === 'TH') {
        html = `<b>${c.name}</b> <span class="tag">${c.type}</span><p>${c.desc}</p>${c.ref ? `<p class="muted">▸ ${c.ref} 참조</p>` : ''}${c.idle ? '<p class="muted">시뮬레이터 동작에는 영향이 없습니다</p>' : ''}`;
      } else {
        const r = rows()[cell.dataset.r], is = issueAt(+cell.dataset.r, c.name), b = baseRow(r), v = r[c.name], t = c.name === 'TargetID' && T.TARGETS[v], out = [];
        if (is) out.push(`<p class="${is.level === 'error' ? 'bad' : 'caution'}">${esc(is.msg)}</p>`);
        if (b && b[c.name] !== v) out.push(`<p>기본값: ${esc(b[c.name]) || '(빈칸)'}</p>`);
        if (t) out.push(`<p>${t.grade}성 ${t.type === 'Character' ? '캐릭터' : '장비'} · ${t.name}</p>`);
        if (name === 'GachaInfo' && (c.name === 'Weight' || c.name === 'RewardGroupID')) {
          const g = T.groupInfo(tables, r.RewardGroupID), n = g.list.length;
          if (c.name === 'RewardGroupID' && n) out.push(`<p>${g.label}</p><p class="muted">${g.list.map(x => x.name).join(', ')}</p>`);
          if (c.name === 'Weight' && n && /^\d+$/.test(v)) out.push(`<p>묶음 확률 ${(v / 100).toFixed(2)} %</p><p>${g.label} · 하나당 ${(Math.floor(v / n * 10 + 1e-7) / 1000).toFixed(3)} %</p>`);
        }
        if (name === 'GachaConfig' && c.name === 'Value') out.push(`<p>${esc(r.Desc)}</p>${T.ID_KEYS.includes(r.ConfigKey) ? '<p class="muted">시뮬레이터 동작에는 영향이 없습니다</p>' : ''}`);
        html = `<b>${c.name}</b>${out.join('') || `<p>${c.desc}</p>`}`;
      }
      tip.innerHTML = html; tip.className = 'col-tip'; tip.hidden = false;
      const b = cell.getBoundingClientRect(), h = tip.offsetHeight;
      tip.style.left = Math.max(8, Math.min(b.left, innerWidth - tip.offsetWidth - 8)) + 'px';
      tip.style.top = (b.bottom + 6 + h > innerHeight ? b.top - h - 6 : b.bottom + 6) + 'px';
    }
    let wait = 0;
    grid.addEventListener('mouseover', e => {
      const cell = e.target.closest('[data-c]'); clearTimeout(wait);
      if (!cell || editing) return hideTip();
      if (dragging) { hideTip(); return cell.dataset.r !== undefined && select(+cell.dataset.r, +cell.dataset.c, true); }
      if (cell.tagName === 'TH') return showTip(cell);
      hideTip(); wait = setTimeout(() => { if (cell.isConnected && !editing) showTip(cell); }, 450);
    });
    grid.addEventListener('mouseleave', () => { clearTimeout(wait); hideTip(); });
    grid.addEventListener('scroll', () => { clearTimeout(wait); hideTip(); });

    /* 키보드 */
    grid.addEventListener('keydown', e => {
      if (editing) return;
      const step = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], PageUp: [-12, 0], PageDown: [12, 0] }[e.key], mod = e.ctrlKey || e.metaKey;
      clearTimeout(wait); hideTip();
      if (step) {
        const far = mod ? 1e6 : 1; e.preventDefault();
        select((e.shiftKey ? sel.r2 : sel.r) + step[0] * far, (e.shiftKey ? sel.c2 : sel.c) + step[1] * far, e.shiftKey);
      } else if (e.key === 'Tab') {
        const c = sel.c + (e.shiftKey ? -1 : 1); if (c < 0 || c >= cols().length) return;
        e.preventDefault(); select(sel.r, c);
      } else if (e.key === 'Enter' || e.key === 'F2') { e.preventDefault(); edit(false); }
      else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); const q = range(); change(() => { for (let r = q.r1; r <= q.r2; r++) for (let c = q.c1; c <= q.c2; c++) if (rows()[r]) rows()[r][cols()[c].name] = ''; }); }
      else if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); undoOne(); }
      else if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); Object.assign(sel, { r: 0, c: 0, r2: rows().length - 1, c2: cols().length - 1 }); drawSelection(); }
      else if (!mod && !e.altKey && (e.key.length === 1 || e.key === 'Process')) edit(true);
    });
    const active = () => document.activeElement === grid && !editing;
    document.addEventListener('copy', e => {
      if (!active() || !rows().length) return;
      const q = range(); e.preventDefault();
      e.clipboardData.setData('text/plain', rows().slice(q.r1, q.r2 + 1).map(r => cols().slice(q.c1, q.c2 + 1).map(c => r[c.name]).join('\t')).join('\n'));
    });
    document.addEventListener('paste', e => { if (active()) { e.preventDefault(); paste(e.clipboardData.getData('text/plain')); } });

    root.addEventListener('click', e => {
      const d = e.target.closest('button')?.dataset; if (!d) return;
      if (d.sheet) open(d.sheet);
      else if (d.go) { const x = issues[d.go]; if (x.table !== name) open(x.table); select(x.row, cols().findIndex(c => c.name === x.col)); grid.focus({ preventScroll: true }); }
      else if (d.act === 'undo') undoOne();
      else if (d.act === 'add') addRows();
      else if (d.act === 'del') removeRows();
      else if (d.act === 'reset') { const fresh = T.defaultTables(Date.now()); change(() => { tables = copy(fresh); base = fresh; }); }
    });

    check(); drawAll();
    // 저장된 값에 오류가 있으면 고칠 때까지 기본값으로 모집한다
    if (issues.some(x => x.level === 'error')) onApply(T.build(T.defaultTables(Date.now()), Date.now()).game);
  };
})();
