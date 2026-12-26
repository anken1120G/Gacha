'use strict';
(() => {
  const G = window.Gacha, T = window.GachaTables;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const fmt = n => Math.round(n).toLocaleString('ko-KR');
  // 소수점 셋째 자리까지 표기하고 넷째 자리에서 버린다 (27p)
  const pct = w => (Math.floor(w * 1000 / 100 + 1e-7) / 1000).toFixed(3) + ' %';
  const stars = g => `<span class="st s${g}" aria-label="${g}성">${'★'.repeat(g)}</span>`;
  const rarity = r => r <= 0 ? '발생하지 않음' : 1 / r >= 1e8 ? '1억 번에 1번 미만' : `${fmt(1 / r)}번에 1번`;

  // game 은 테이블을 읽어 만든 값이다. 테이블을 고치면 applyGame 으로 통째로 바뀐다
  let game = T.build(T.defaultTables(Date.now()), Date.now()).game, spec = game, cfg = game.cfg;
  let state = G.newState(), current = game.banners[0], playing = null;
  const banner = () => current;
  const openBanners = () => game.banners.filter(b => T.isOpen(b, Date.now()));
  // 고른 배너가 닫혔으면 상시 배너로 옮긴다 (19p)
  function refreshBanner() {
    const list = openBanners();
    if (!list.includes(current)) current = list.find(b => b.GachaType === 'Normal') || list[0] || current;
    return list;
  }

  const WEAPON = {
    sword: '<path d="M60 14 71 34V92H49V34Z"/><path d="M60 22V90M34 92H86M40 100H80M54 100V130H66V100"/><circle cx="60" cy="136" r="6"/>',
    spear: '<path d="M60 8 72 34 60 48 48 34Z"/><path d="M60 14V48M57 48V142H63V48M50 54H70"/>',
    polearm: '<path d="M56 60V142H62V60M50 62H68"/><path d="M56 60C52 38 60 18 82 10C94 28 88 48 62 60Z"/><path d="M64 52Q80 40 82 18" stroke-width="1"/>',
    trident: '<path d="M57 50V142H63V50M36 16V36Q36 50 60 50Q84 50 84 36V16M60 50V8M31 24 36 14 41 24M55 18 60 6 65 18M79 24 84 14 89 24"/>',
    bow: '<path d="M44 12C92 34 92 116 44 138M50 14C102 38 102 112 50 136"/><path d="M44 12V138" stroke-width="1"/><path d="M26 75H104M96 69 106 75 96 81M26 75 20 69M26 75 20 81"/>',
    gun: '<path d="M46 14H74V24H70V112H50V24H46ZM48 44H72M48 74H72M50 112 44 138H76L70 112"/><circle cx="60" cy="100" r="3"/>',
    axe: '<path d="M56 14V142H63V14Z"/><path d="M63 22Q92 14 98 44Q92 70 63 60Z"/>',
    mace: '<circle cx="60" cy="36" r="21"/><path d="M56 57V142H64V57M60 15V7M81 36H89M39 36H31M75 21 81 15M45 21 39 15M75 51 80 56M45 51 40 56"/>',
    club: '<path d="M52 12H68L66 104H54ZM55 104V142H65V104M52 34H68M53 58H67M50 104H70"/>',
    star: '<path d="M60 22 72 63 113 75 72 87 60 128 48 87 7 75 48 63Z"/><circle cx="60" cy="75" r="8"/>'
  };
  const KIND = {
    spear: ['죽창', '장창', '기창'], polearm: ['청룡언월도', '언월도', '월도', '협도'], trident: ['당파', '낭선'],
    bow: ['흑각궁', '쇠뇌', '단궁', '목궁', '석궁', '동개활'], gun: ['신기전', '천자총통', '승자총통', '조총'],
    axe: ['도끼'], mace: ['철퇴'], club: ['곤봉', '철편', '편곤'], star: ['표창']
  };
  const weaponKind = name => Object.keys(KIND).find(k => KIND[k].includes(name)) || 'sword';
  const figure = row => {
    const s = 'fill="none" stroke="#555" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
    if (row.RewardType === 'Equipment') return `<svg viewBox="0 0 120 150" aria-hidden="true"><g ${s}>${WEAPON[weaponKind(row.name)]}</g></svg>`;
    return '<img class="portrait" src="art/portrait.png" draggable="false" alt="">';
  };
  const normalRoster = '<picture><source media="(max-width:1000px),(pointer:coarse)" srcset="art/roster-mobile.svg"><img class="roster" src="art/roster.svg" draggable="false" alt="상시 5성 영웅 다섯 명"></picture>';
  const fullBody = '<img src="art/standing.png" draggable="false" alt="">';
  const currency = (icon, label, value) => `<img src="art/${icon}.png" alt="${label}" title="${label}"><b>${fmt(value)}</b>`;
  // 목업의 불꽃은 실제 불 속성일 때만 사용한다.
  const glyph = {
    바람:'M2 9h13a3 3 0 1 0-3-3M3 13h16a2 2 0 1 0-2-2M5 17h8a2 2 0 1 1-2 2',
    물:'M12 2Q5 11 5 15a7 7 0 1 0 14 0Q19 11 12 2ZM8 15q0 3 3 4',
    풀:'M3 21 16 8M6 18Q0 6 21 3q-1 19-15 15Z',
    달:'M14 3a9 9 0 1 0 7 13A10 10 0 0 1 14 3Z',
    해:'M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
    산:'M2 19 10 4l5 9 3-5 4 11ZM7 10l3 2 3-2',
    얼음:'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3',
    번개:'M13 3 5 14h6l-2 8L20 9h-7l4-6Z'
  };
  function emblem(row) {
    if (!row.element) return '';
    const icon = row.element === '불' ? '<img src="art/fire.png" alt="">' :
      `<svg viewBox="0 0 24 24" fill="#fff" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><path d="${glyph[row.element] || ''}"/></svg>`;
    return `<span class="emblem" role="img" aria-label="${row.element} 속성" title="${row.element} 속성">${icon}</span>`;
  }

  /* 메인 화면 (19p) */
  function remainText() {
    if (current.close === null) return '기간 제한 없음';
    const m = Math.max(0, Math.floor((current.close - Date.now()) / 6e4)), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60);
    return d ? `남은 시간 ${d}일 ${h}시간` : `남은 시간 ${h}시간 ${m % 60}분`;
  }
  function render() {
    const list = refreshBanner(), b = banner(), c = state.counters[b.GachaType], w = state.wallet;
    $('#banners').innerHTML = list.map(x => `<button data-banner="${x.key}" aria-pressed="${x === b}">${x.name}</button>`).join('');
    const purse = `<div>${currency('ticket', '모집권', w.ticket)}</div><div>${currency('gem', '보석', w.gem)}</div>`;
    $$('.topbar').forEach(el => { el.innerHTML = purse; });
    const equip = b.pickup.length && b.pickup[0].RewardType === 'Equipment';
    $('#heroArt').innerHTML = b.GachaType === 'Normal' ? normalRoster : equip ? figure(b.pickup[0]) : fullBody;
    $('#heroInfo').innerHTML = b.pickup.length ? `${emblem(b.pickup[0])}${b.pickup.map(x => x.name).join('<br>')}<sup>UP</sup><div>${stars(5)}</div>` : `상시 모집<p>${b.pityName} ${b.pool.P5.length}종이 같은 확률</p>`;
    $('#remain').textContent = remainText();
    $('#guaranteeText').textContent = `${cfg.GuaranteeCycle}회 모집 시 ${cfg.GuaranteeGrade}성 이상 확정`;
    $$('.products').forEach(el => { el.innerHTML = b.products.map(p => `<button class="sk big" data-draw="${p.DrawCount}">${p.name}<small>${currency('ticket', '모집권', p.CostAmount)}</small></button>`).join(''); });

    const n = c.PityCount + 1, wt = G.weightsAt(b, cfg, n), hard = cfg.HardPityCount;
    $('#inspector').innerHTML = `
      <div>천장까지 <b>${Math.max(0, hard - c.PityCount)}회</b></div>
      <div class="meter" role="img" aria-label="천장 ${c.PityCount} / ${hard}"><i style="width:${Math.min(100, c.PityCount / hard * 100)}%"></i><u style="left:${(cfg.SoftPityStart - 1) / hard * 100}%" title="확률 상승 시작"></u></div>
      <dl>
        <dt>다음 뽑기</dt><dd>${n}번째</dd>
        <dt>다음 ${b.pityName} 확률</dt><dd>${pct(wt.P5)}</dd>
        <dt>PityCount</dt><dd>${c.PityCount} / ${hard}</dd>
        <dt>GuaranteeCount</dt><dd>${c.GuaranteeCount} / ${cfg.GuaranteeCycle}</dd>
        <dt>PickUpGuarantee</dt><dd>${b.pickup.length ? (c.PickUpGuarantee ? 'TRUE · 픽업 확정' : 'FALSE') : '해당 없음'}</dd>
        </dl>
      <div class="thumbs bag">${thumb('high', fmt(w.high))}${thumb('normal', fmt(w.normal))}</div>`;
    $('#btnMiss').disabled = !b.pickup.length;
  }

  /* 판정 과정 */
  function reason(r) {
    const t = [];
    if (r.hard) t.push('하드 천장'); else if (r.soft) t.push('확률 상승 구간');
    if (r.half) t.push({ win: '픽업 판정 성공', lose: '픽업 놓침', guaranteed: '픽업 확정 사용' }[r.half]);
    if (r.rerolled) t.push(`${cfg.GuaranteeCycle}번째 ${cfg.GuaranteeGrade}성 보장`);
    return t.map(x => `<span class="tag">${x}</span>`).join('') || '일반 추첨';
  }
  const ICON = {
    high: ['고급 마일리지', '<img src="art/mileage-high.png" alt="" draggable="false">', '4성·5성을 중복으로 뽑으면 받습니다. 고급 마일리지 상점에서 모집권을 살 수 있습니다.'],
    normal: ['일반 마일리지', '<img src="art/mileage-normal.png" alt="" draggable="false">', '3성을 중복으로 뽑으면 받습니다. 일반 마일리지 상점에서 성장 재화와 모집권을 살 수 있습니다.'],
    growth: ['개별 성장 재료', '<img src="art/growth-material.png" alt="" draggable="false">', '이미 보유한 캐릭터를 다시 뽑으면 받습니다. 그 캐릭터의 성장에 씁니다.']
  };
  const thumb = (kind, count) => `<span class="thumb t-${kind}" data-kind="${kind}" data-count="${count}" role="img" aria-label="${ICON[kind][0]} ${count}개">${ICON[kind][1]}<b>${count}</b></span>`;
  // 보상 아이콘에 마우스를 올리면 기다림 없이 이름과 쓰임을 보여준다
  let tipThumb = null;
  function thumbTip(el) {
    const tip = $('#tip');
    if (!el) { if (tipThumb) tip.hidden = true; tipThumb = null; return; }
    if (el === tipThumb && !tip.hidden) return;
    tipThumb = el;
    const [name, , desc] = ICON[el.dataset.kind], b = el.getBoundingClientRect();
    tip.className = 'col-tip'; tip.innerHTML = `<b>${name}</b>${el.dataset.count}개<p>${desc}</p>`; tip.hidden = false;
    tip.style.left = Math.max(8, Math.min(b.left, innerWidth - tip.offsetWidth - 8)) + 'px';
    tip.style.top = (b.bottom + 6 + tip.offsetHeight > innerHeight ? b.top - tip.offsetHeight - 6 : b.bottom + 6) + 'px';
  }
  document.addEventListener('pointerover', e => thumbTip(e.target.closest?.('.thumb')));
  document.documentElement.addEventListener('pointerleave', () => thumbTip(null));
  document.addEventListener('click', () => { if (!tipThumb?.isConnected) thumbTip(null); });
  addEventListener('scroll', () => thumbTip(null), true);
  const rewardThumbs = r => r.isNew ? '' : (r.growth ? thumb('growth', r.growth) : '') + thumb(r.mileageType, r.mileage);
  const reward = r => r.isNew ? '<span class="tag">NEW</span>' : `<div class="thumbs">${rewardThumbs(r)}</div>`;
  const costOf = c => `모집권 ${c.ticket}`;
  function renderTrace(res) {
    $('#trace').innerHTML = `<table><thead><tr><th class="num">천장 횟수</th><th class="num">${banner().pityName} 확률</th><th class="num">4성 보장 횟수</th><th>판정</th><th>결과</th><th>지급</th><th>소모 재화</th></tr></thead><tbody>${res.map(r =>
      `<tr><td class="num">${r.n}번째</td><td class="num">${pct(r.p5)}</td><td class="num">${r.g}번째</td><td>${reason(r)}</td><td><span class="g${r.row.grade}">${r.row.grade}성</span> ${r.row.name}</td><td>${reward(r)}</td><td>${costOf(r.cost)}</td></tr>`).join('')}</tbody></table>`;
  }

  /* 팝업 */
  const dlg = $('#dlg');
  function openDialog(title, body, wide) {
    dlg.className = wide ? 'wide' : '';
    $('#dlgBody').innerHTML = `<h2>${title}<button class="x" data-close aria-label="닫기">✕</button></h2>${body}`;
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
  }
  function openConfirm(message, action) {
    dlg.className = 'confirm';
    $('#dlgBody').innerHTML = `<p>${message}</p><div class="actions"><button data-close>${action ? '아니오' : '확인'}</button>${action}</div>`;
    if (!dlg.open) dlg.showModal();
  }
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });

  const TYPE_LABEL = { PickUp: '캐릭터 픽업', EquipPickUp: '장비 픽업', Normal: '상시' };
  const LOG_NAME = { PickUp: '픽업 가챠', EquipPickUp: '장비 픽업 가챠', Normal: '상시 가챠' };
  let logType = '';
  /* 확률 정보 · 모집 기록 팝업. 한 팝업 안에서 탭으로 오간다 */
  function showInfo(tab) {
    const tabs = [['odds', '모집 상세'], ['history', '모집 기록']].map(([k, v]) => `<button role="tab" data-info="${k}" aria-selected="${k === tab}">${v}</button>`).join('');
    openDialog(`<span class="info-tabs" role="tablist">${tabs}</span>`, `<div class="info">${tab === 'odds' ? oddsBody() : historyBody()}</div>`, true);
  }
  // 문구는 모두 테이블 값에서 만든다. 배너나 확률을 고쳐도 따로 고칠 글이 없다
  function oddsBody() {
    const b = banner(), up = b.pickup.length > 0, em = x => `<em>${x}</em>`, p = w => em(pct(w));
    const kind = g => g.rows[0].RewardType === 'Character' ? '캐릭터' : '장비';
    const name = g => `${g.rows[0].grade}성 ${g.IsPickUp ? '픽업 ' : up && g.IsPityTarget ? '상시 ' : ''}${kind(g)}`;
    const rank = g => [g.IsPickUp ? 0 : 1, -g.rows[0].grade, g.IsPityTarget ? 0 : 1, kind(g) === '캐릭터' ? 0 : 1];
    const list = G.rates(b, cfg).sort((x, y) => { const m = rank(x.group), n = rank(y.group), i = m.findIndex((v, k) => v !== n[k]); return i < 0 ? 0 : m[i] - n[i]; });
    const rate = (label, base, total, tail) => `${label}의 기본 확률은 ${p(base)}, 종합 확률(천장 · 보장 포함)은 ${p(total)}${tail || '입니다.'}`;
    const within = (n, label) => `이며, 최대 ${em(n)}회 모집 시 최소 1개의 ${label}를 획득할 수 있습니다.`;
    const even = g => g.rows.length > 1 ? `모든 ${name(g)}의 확률은 균등합니다.` : '';
    const hard = cfg.HardPityCount, pity = list.filter(x => x.group.IsPityTarget), sum = k => pity.reduce((s, x) => s + x[k], 0);
    const types = [...new Set(b.rows.map(r => r.RewardType))], grades = t => [5, 4, 3].filter(g => b.rows.some(r => r.RewardType === t && r.grade === g));
    const coin = g => `${g >= 4 ? '고급' : '일반'} 마일리지`, grow = cfg.Mileage_CharGrowthCount;

    const guide = [
      `「${b.name}」에서는 모집권을 사용하여 모집할 수 있습니다. 모집권이 부족하면 1개당 보석 ${em(G.GEM_PER_TICKET)}개로 구매할 수 있습니다.`,
      `${b.pityName}를 획득하지 못한 모집 횟수는 누적되며, ${b.pityName} 획득 후 횟수가 초기화됩니다. 누적 횟수는 ${TYPE_LABEL[b.GachaType]} 배너끼리 공유합니다.`,
      b.pool.N5.length && `5성 ${[...new Set(b.groups.N5.map(kind))].join(' · ')}를 획득해도 누적 횟수는 초기화되지 않습니다.`,
      up && `픽업이 아닌 ${b.pityName}를 획득하면, 다음에 획득하는 ${b.pityName}는 픽업 대상으로 확정됩니다.`
    ];
    const odds = [
      up && rate(b.pityName, sum('base'), sum('total'), within(hard, b.pityName)),
      ...list.map(({ group: g, base, total }) => rate(name(g), base, total, g.IsPickUp && pity.filter(x => x.group.IsPickUp).length === 1 ? within(hard * 2, name(g)) : !up && pity.length === 1 && g.IsPityTarget ? within(hard, name(g)) : '') + ' ' + even(g)),
      `${em(cfg.SoftPityStart)}회째부터 ${b.pityName}의 확률이 1회마다 ${p(cfg.SoftPityWeightAdd)}p씩 오르고, 나머지 확률은 그만큼 비율대로 줄어듭니다.`,
      `${em(cfg.GuaranteeCycle)}회 모집할 때마다 ${cfg.GuaranteeGrade}성 이상을 1개 이상 획득합니다.`
    ];
    const extra = [
      ...(types.includes('Character') ? grades('Character') : []).map(g => {
        const m = cfg['Mileage_Grade' + g], late = `${em(grow + 2)}회부터는 매회 ${coin(g)} ${em(fmt(m * cfg.Mileage_CharMaxRate))}개를 획득합니다.`;
        return `${g}성 캐릭터 첫 획득 시, 해당 캐릭터만 획득합니다. 이미 보유한 ${g}성 캐릭터 획득 시, ${grow ? `${em(grow > 1 ? `2회~${grow + 1}` : 2)}회까지 매회 개별 성장 재료 ${em(1)}개와 ${coin(g)} ${em(m)}개를 획득하며, ` : ''}${late}`;
      }),
      types.includes('Equipment') && `장비 첫 획득 시, 해당 장비만 획득합니다. 이미 보유한 장비 획득 시, 매회 ${grades('Equipment').map(g => `${g}성은 ${coin(g)} ${em(cfg['Mileage_Grade' + g])}개`).join(', ')}를 획득합니다.`
    ];
    const para = (title, lines) => `<section><h3>${title}</h3><ul>${lines.filter(Boolean).map(x => `<li>${x}</li>`).join('')}</ul></section>`;
    let soft = '';
    for (let n = cfg.SoftPityStart; n <= hard; n++) soft += `<div><span>${n}회</span><b>${pct(G.weightsAt(b, cfg, n).P5)}</b></div>`;

    return `<h2>「${b.name}」 모집 상세</h2>${para('모집 안내', guide)}${para('확률 설명', odds)}
      <details><summary>회차별 ${b.pityName} 확률 (${cfg.SoftPityStart}회부터)</summary><div class="steps">${soft}</div></details>
      ${para('특별 안내', extra)}
      <section><h3>대상 리스트</h3>${list.map(({ group: g, base, total }) => `<div class="group" data-group="${g.RewardGroupID}">
        <h4 class="k${g.rows[0].grade}">${name(g)}</h4>
        <p>${rate(name(g), base, total)}${g.rows.length > 1 ? `<br>${even(g)} 하나당 기본 ${p(base / g.rows.length)}, 종합 ${p(total / g.rows.length)}` : ''}</p>
        <div class="names">${g.rows.map(r => `<span>${g.IsPickUp ? '<i class="tag">픽업</i>' : ''}${r.name}</span>`).join('')}</div></div>`).join('')}</section>
      <p class="note">표기된 확률은 소수점 넷째 자리에서 버림하여 합이 100 % 가 되지 않을 수 있습니다</p>`;
  }
  // 천장은 GachaType 이 같은 배너끼리 이어지므로 기록도 종류별로 묶어 본다. 종료된 픽업 배너의 기록도 픽업 가챠에 함께 나온다
  function historyBody() {
    const time = t => new Date(t).toLocaleString('ko-KR', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
    const all = G.recent(state.history, Date.now()), type = logType;
    const types = G.GACHA_TYPES.filter(t => t === type || game.banners.some(b => b.GachaType === t) || all.some(r => r.GachaType === t));
    const options = types.map(t => `<option value="${t}" ${t === type ? 'selected' : ''}>${LOG_NAME[t]}</option>`).join('');
    const list = all.filter(r => r.GachaType === type), c = state.counters[type];
    const same = game.banners.find(b => b.GachaType === type), target = same ? same.pityName : '천장 대상';
    const status = `<div class="pity"><div>현재 누적<b>${c.PityCount}회</b></div><div>${target} 확정까지<b>${Math.max(0, cfg.HardPityCount - c.PityCount)}회</b></div>${type === 'Normal' ? '' : `<div>다음 ${target}<b>${c.PickUpGuarantee ? '픽업 확정' : '픽업 확률 ' + pct(cfg.HalfPityWeight / cfg.HalfPityTotal * 1e4)}</b></div>`}
      <p>누적 횟수는 ${TYPE_LABEL[type]} 배너끼리 공유하며, 배너가 끝나도 다음 배너로 이어집니다</p></div>`;
    return `<label class="log-pick">배너 <select id="logFilter">${options}</select></label>${status}
      ${list.length ? `<table><thead><tr><th>일시</th><th>배너</th><th>대상</th><th>등급</th><th class="num">누적 횟수</th><th>소모 재화</th></tr></thead><tbody>${list.map(r =>
        `<tr class="${r.key === 'P5' ? 'hit' : ''}"><td>${time(r.time)}</td><td>${r.bannerName}</td><td>${r.row.name}</td><td class="g${r.row.grade}">${r.row.grade}성${r.row.IsPickUp ? ' · 픽업' : ''}</td><td class="num">${r.n}번째${r.key === 'P5' ? '에 획득' : ''}</td><td>${costOf(r.cost)}</td></tr>`).join('')}</tbody></table><p class="note">최근 ${G.HISTORY_MONTHS}개월까지 보관합니다. 색칠한 줄에서 누적 횟수가 초기화되었습니다.</p>` : '<p class="muted">모집 기록이 없습니다.</p>'}`;
  }

  /* 구매 */
  const productOf = count => current.products.find(p => p.DrawCount === count);
  // 화면을 띄워 둔 사이에 기간이 끝났으면 알리고 목록을 새로 그린다
  function closedNow() {
    if (T.isOpen(current, Date.now())) return false;
    openConfirm('종료된 배너입니다', ''); $('#show').hidden = true; render(); return true;
  }
  function requestDraw(count) {
    if (playing || closedNow()) return;
    const q = G.quote(state.wallet, productOf(count).CostAmount);
    if (!q.missing) return doDraw(count);
    openConfirm(`모집권이 <b>${fmt(q.missing)}개</b> 부족합니다.<br>추가로 구매하시겠습니까?`, `<button class="primary" data-buy="${count}">보석 ${fmt(q.price)} 구매</button>`);
  }
  function doDraw(count) {
    if (playing || closedNow()) return;
    const out = G.purchase(state, current, productOf(count), cfg, Math.random, Date.now());
    if (!out.ok) return requestDraw(count);
    state = out.state;
    $('#trace').innerHTML = '<p class="muted">연출이 끝나면 표시됩니다.</p>';
    play(out.results);
  }

  /* 연출 (20 ~ 25p). 화면을 누르면 한 단계 넘어가고(개별 연출만), 건너뛰기를 누르면 남은 연출 전체에 적용된다 */
  // 1초 낙하 → 80ms 정지 → 충돌·수축 240ms → 한 점으로 120ms 대기
  const OMEN_REVEAL = 1000 + 80 + 240 + 120;
  const OMEN = { 3: 1020, 4: 1420, 5: 1920 };
  const OMEN_REVERSAL_RATE = 0.30; // 5성 전조 중 보라색에서 반전할 비율
  // 20쪽 연필 원화. 각 시트는 585 × 329 칸이며 마지막 장은 원본 PNG다.
  const skyName = { 3: 'blue', 4: 'violet', 5: 'gold' };
  const omenArt = {};
  const sequence = (name, count) => Array.from({ length: count }, (_, i) => name + i);
  const omenFiles = [...sequence('mono', 13), 3, 4, 5, ...['blue', 'violet', 'gold', 'turn'].flatMap(name => sequence(name, 6))];
  function preloadOmen(key) {
    const image = omenArt[key] = new Image();
    image.decoding = 'async';
    image.src = skyName[key] ? `art/sky-${skyName[key]}.png` : `art/paper/${key}.webp`;
    return image.decode();
  }
  Promise.allSettled(omenFiles.map(preloadOmen));

  function paintOmen(canvas, grade, reverse, since) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = OMEN_REVEAL + (reverse ? 900 : 0);
    const revealDuration = 600; // 공개 중간 24장과 원화까지 25구간
    // 중간 프레임이 늦어도 다음 장의 시간을 밀지 않는다. 한 장을 넘길 때만 두 장을 포갠다.
    function tile(name, index, opacity = 1) {
      const image = omenArt[name];
      if (!image.complete || !image.naturalWidth) return;
      const cols = image.naturalWidth / 585;
      ctx.globalAlpha = opacity;
      ctx.drawImage(image, index % cols * 585, Math.floor(index / cols) * 329, 585, 329, 0, 0, 585, 329);
    }
    function mono(n, opacity) {
      tile('mono' + Math.floor(n / 6), n % 6, opacity);
    }
    function frame() {
      if (!canvas.isConnected) return;
      const ms = performance.now() - since;
      if (ms < OMEN_REVEAL) {
        const f = reduced ? 0 : Math.min(ms * .06, 60) + Math.max(0, Math.min(12, (ms - 1080) / 20));
        const n = Math.floor(f);
        mono(n, 1);
        if (f > n) mono(n + 1, f - n);
      } else {
        const first = ms < start;
        const target = first ? 4 : grade;
        const key = reverse && !first ? 'turn' : skyName[target];
        const f = reduced ? 25 : Math.min(25, (ms - (first ? OMEN_REVEAL : start)) * 25 / revealDuration);
        const n = Math.floor(f);
        const draw = (i, alpha) => {
          if (i === 0 && key !== 'turn') mono(72, alpha);
          else if (i === 0) tile(4, 0, alpha);
          else if (i === 25) tile(target, 0, alpha);
          else tile(key + Math.floor((i - 1) / 4), (i - 1) % 4, alpha);
        };
        draw(n, 1);
        if (f > n) draw(n + 1, f - n);
        if (f === 25 && !first && omenArt[target].complete) return;
      }
      requestAnimationFrame(frame);
    }
    frame();
  }

  // 등급별 원화와 효과를 첫 재생 전에 준비한다. 이 단계에서는 반전 여부를 뽑지 않는다.
  function prepareOmen() {
    if (playing || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const layer = document.createElement('div');
    layer.className = 'omen prepare';
    layer.inert = true;
    layer.innerHTML = [3, 4, 5].map(g => `<img src="${omenArt[g].src}" alt="">${omenWave(g, 0, g === 5)}`).join('') +
      '<button class="sk skip">건너뛰기</button>';
    const canvas = document.createElement('canvas');
    canvas.width = 585; canvas.height = 329;
    canvas.getContext('2d', { alpha: false, willReadFrequently: true }).fillRect(0, 0, 585, 329);
    const impact = document.createElement('div');
    impact.className = 'impact';
    impact.append(canvas);
    layer.prepend(impact);
    $('#stage').append(layer);
    requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => layer.remove())));
  }
  prepareOmen();

  function omenWave(grade, delay, pickup = false) {
    const rings = Array.from({ length: grade - 2 }, (_, i) =>
      `<i class="ripple" style="--lag:${i * 165}ms"></i>`).join('');
    const debris = Array.from({ length: grade === 5 ? 36 : grade === 4 ? 14 : 0 }, (_, i) =>
      `<i class="shard" style="--angle:${i * 137.5}deg;--reach:${12 + i * 17 % 34}cqw;--size:${.45 + (i * 7 % 13) / 10}cqw;--lag:${i * 61 % 260}ms"></i>`).join('');
    const glints = pickup ? '<b></b><b></b><b></b>' : '';
    return `<div class="wave tone${grade}" style="--start:${delay}ms">${rings}${debris}${glints}</div>`;
  }

  function stepView(s) {
    if (s.kind === 'omen') {
      // 5성 한 번당 한 번만, 추첨에 쓰는 Math.random과 분리해 판정한다.
      const reverse = s.grade === 5 && crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32 < OMEN_REVERSAL_RATE;
      const start = OMEN_REVEAL + (reverse ? 900 : 0);
      const fracture = reverse ? `${omenWave(4, OMEN_REVEAL)}
        <svg class="fracture" viewBox="0 0 585 329" style="--split:${start - 350}ms">
          <g id="fissure">
            <path pathLength="1" d="M381 218l-31 -20 -24 4 -34 -27 -9 1 -25 -34 -43 -12 -15 -29 -45 -7 -14 -22"/>
            <path pathLength="1" d="M381 218l20 -29 -3 -22 25 -28 -3 -9 42 -38 -5 -24 23 -20 6 -48"/>
            <path pathLength="1" d="M381 218l-12 22 -44 16 -4 15 -47 12 -7 26 -31 20"/>
            <path pathLength="1" d="M381 218l46 13 17 18 36 -4 21 27 24 4 18 32 42 10"/>
            <path pathLength="1" d="M292 175l-54 1 -29 23 -45 5m259 -65 35 -4 21 -22 52 -10m-51 142 33 -29 23 2"/>
          </g>
          <use href="#fissure" x="1.15" y="-.7" opacity=".4"/>
        </svg>` : '';
      const since = performance.now();
      queueMicrotask(() => paintOmen($('#show .omen canvas'), s.grade, reverse, since));
      return [`<div class="omen">
        <div class="impact"><canvas width="585" height="329"></canvas></div>
        ${fracture}${omenWave(s.grade, start, s.pickup && s.grade === 5)}
      </div>`, start + OMEN[s.grade]];
    }

    if (s.kind === 'common') return ['<div class="common" role="img" aria-label="5성"></div>', 1300];
    const r = s.res.row;
    if (s.kind === 'hero') return [`<div class="action a${r.grade}" role="img" aria-label="${r.name} 액션 연출"><img src="hero-action.png" alt="" draggable="false"><div class="edge"></div></div>`, 2200];
    const art = r.RewardType === 'Character' ? '<img src="art/hero.png" alt="" draggable="false">' : figure(r);
    return [`<div class="one a${r.grade}">${art}<div><h4>${emblem(r)}${r.name}</h4>${stars(r.grade)}<p>${r.element ? r.element + ' 속성' : '장비'}</p>${reward(s.res)}</div></div>`, 0];
  }
  // 결과 카드 이펙트. 4성은 등장 파동 + 반짝임, 5성은 흐르는 금빛 테두리 + 솟는 입자까지 더한다
  const SPARK = { 4: [[10, 16], [86, 34], [12, 52], [90, 88]], 5: [[8, 10], [90, 24], [12, 46], [84, 58], [30, 4], [92, 88]] };
  function cardFx(grade, i) {
    if (grade < 4) return '';
    const sparks = SPARK[grade].map(([x, y], k) => `<i class="spark" style="left:${x}%;top:${y}%;--d:${(k * .37).toFixed(2)}s"></i>`).join('');
    const motes = grade === 5 ? Array.from({ length: 9 }, (_, k) => `<i class="mote" style="left:${6 + k * 11}%;--d:${(k * .73 % 2.4).toFixed(2)}s"></i>`).join('') : '';
    return `<div class="fx f${grade}" style="--i:${i * 70}ms" aria-hidden="true"><i class="ring"></i>${grade === 5 ? '<i class="ring late"></i><i class="flow"></i>' : ''}<div class="gloss"><i></i></div>${motes}${sparks}</div>`;
  }
  function play(results) {
    const show = $('#show'); let steps = G.buildSteps(results), skipped = false, bySkip = false, timer = 0, shownAt = 0;
    playing = true; show.hidden = false;
    const next = (fromSkip = false) => {
      clearTimeout(timer); bySkip = fromSkip;
      const s = steps.shift();
      if (!s) return finish();
      const [html, ms] = stepView(s);
      show.innerHTML = `${html}<button class="sk skip" ${skipped && s.kind !== 'card' ? 'disabled' : ''}>건너뛰기</button>`;
      show.dataset.step = s.kind; show.current = s; shownAt = performance.now();
      if (ms) timer = setTimeout(next, ms);
    };
    show.onclick = e => {
      if (!playing) return;
      // 연달아 눌린 터치로 카드가 지나가지 않게 최소 노출 시간을 둔다. 5성은 더 길게 보여준다
      const s = show.current, card = s.kind === 'card', five = card && s.res.row.grade === 5, seen = performance.now() - shownAt;
      if (!e.target.closest('.skip')) {
        if (card && seen > (five ? 1000 : 250)) next();
        return;
      }
      // 연출은 한 번만 받는다. 카드는 건너뛰기로 막 넘어온 직후의 연타만 거른다
      if (card ? bySkip && seen < 250 : skipped) return;
      skipped = true;
      steps = steps.filter(s => G.keepAfterSkip(s, cfg));
      // 5성 카드에서 일찍 누르면 최소 노출 시간이 되는 때에 넘긴다
      if (five && seen < 1000) { clearTimeout(timer); timer = setTimeout(next, 1000 - seen, true); }
      else if (!card && G.keepAfterSkip(s, cfg)) show.querySelector('.skip').disabled = true;
      else next(true);
    };
    const finish = () => {
      playing = null; show.dataset.step = 'result';
      // 높은 등급부터 보여주고, 등급이 같으면 뽑은 순서를 지킨다
      const ordered = [...results].sort((a, b) => b.row.grade - a.row.grade);
      show.innerHTML = `<div class="result"><h4><img src="art/title.png" alt="획득 결과"></h4><div class="cards ${results.length === 1 ? 'single' : ''}">${ordered.map((r, i) =>
        `<div class="unit b${r.row.grade}">${cardFx(r.row.grade, i)}${r.isNew ? '<em>NEW</em>' : ''}${figure(r.row)}<b>${emblem(r.row)}${r.row.name}</b>${stars(r.row.grade)}<footer class="thumbs">${rewardThumbs(r)}</footer></div>`).join('')}</div>
        <div class="again"><button class="sk big" data-done>확인</button><div class="products"></div></div><div class="topbar"></div></div>`;
      render(); renderTrace(results);
    };
    next();
  }

  /* 확률 검증 */
  let simRun = 0;
  function runSim() {
    const id = ++simRun, b = game.banners.find(x => x.key === $('#simBanner').value), total = +$('#simCount').value, c = { ...cfg }, sim = G.newSim(c);
    $('#btnSim').disabled = true;
    (function chunk() {
      if (id !== simRun) return;
      G.simulate(sim, b, c, Math.random, Math.min(50000, total - sim.total));
      $('#simStatus').textContent = `${fmt(sim.total)} / ${fmt(total)}회`;
      if (sim.total < total) return setTimeout(chunk);
      $('#btnSim').disabled = false; $('#simStatus').textContent = `${fmt(total)}회 완료`;
      renderSim(sim, b, c);
    })();
  }
  function renderSim(s, b, c) {
    const t = G.theory(b, c), p2 = x => (x * 100).toFixed(2) + ' %', lim = c.HardPityCount * (b.pickup.length ? 2 : 1), hasMiss = b.pickup.length > 0;
    const maxP5 = s.hist.reduce((m, v, i) => v ? i : m, 0);
    const mark = ok => ok ? '<span class="ok">✓ 지켜짐</span>' : '<span class="bad">✕ 어긋남</span>';
    const rows = [
      [b.pityName + ' 평균 간격', s.p5 ? (s.total / s.p5).toFixed(2) + '회' : '—', t.mean.toFixed(2) + '회', ''],
      [b.pityName + ' 실제 획득률', p2(s.p5 / s.total), p2(1 / t.mean), ''],
      hasMiss && ['픽업 평균 간격', s.pickup ? (s.total / s.pickup).toFixed(2) + '회' : '—', t.pickupMean.toFixed(2) + '회', ''],
      [b.pityName + ' 최장 간격', maxP5 + '회', `${c.HardPityCount}회 이내`, mark(maxP5 <= c.HardPityCount)],
      hasMiss && ['픽업 최장 간격', s.maxPickupGap + '회', `${lim}회 이내`, mark(s.maxPickupGap <= lim)],
      ['4성 이상 최장 간격', s.max4Gap + '회', `${c.GuaranteeCycle}회 이내`, mark(s.max4Gap <= c.GuaranteeCycle)],
      [`하드 천장 발동 (${b.pityName} 중)`, `${fmt(s.hard)}번`, rarity(t.hardRate), ''],
      ['4성 보장으로 다시 뽑은 비율', p2(s.reroll / s.total), '—', '']
    ].filter(Boolean);
    const W = 1000, H = 280, L = 48, B = 30, T = 12, N = c.HardPityCount, real = s.hist.map(v => s.p5 ? v / s.p5 : 0);
    const top = Math.max(...real, ...t.pmf) || 1, step = [.01, .02, .05, .1, .2, .25, .5].find(x => top / x <= 5) || 1, max = Math.ceil(top / step - 1e-9) * step;
    const bw = (W - L) / N, y = v => T + (H - T - B) * (1 - v / max);
    let grid = '', bars = '';
    for (let v = 0; v <= max + 1e-9; v += step) grid += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#e8e8e8"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${Math.round(v * 100)}%</text>`;
    const every = N > 100 ? 20 : 10;
    for (let n = 1; n <= N; n++) {
      const x = L + (n - 1) * bw, h = y(0) - y(real[n]), w = Math.max(1, bw - 2), r = Math.min(4, w / 2, h);
      bars += `<rect class="hit" data-n="${n}" x="${x}" y="${T}" width="${bw}" height="${H - T - B}" fill="transparent"/><path class="bar" pointer-events="none" fill="#e8761a" d="M${x + 1} ${y(0)}v${-(h - r)}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - r}z"/>`;
      if (n === 1 || n % every === 0) bars += `<text x="${x + bw / 2}" y="${H - 10}" text-anchor="middle">${n}</text>`;
    }
    const line = t.pmf.slice(1).map((v, i) => `${i ? 'L' : 'M'}${L + (i + .5) * bw} ${y(v)}`).join('');
    $('#simOut').innerHTML = `
      <div class="card"><h2>${b.name} · ${fmt(s.total)}회 결과</h2><div class="scroll"><table class="checks"><thead><tr><th>항목</th><th class="num">시뮬레이션</th><th class="num">이론값 · 기준</th><th>규칙</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r[0]}</td><td class="num">${r[1]}</td><td class="num">${r[2]}</td><td>${r[3]}</td></tr>`).join('')}</tbody></table></div></div>
      <div class="card chart"><h2>${b.pityName}가 몇 번째에 나왔나 <small>가로축: 뽑은 횟수 · 세로축: 전체 ${b.pityName} 중 비율</small></h2>
        <div class="legend"><span><i></i>시뮬레이션</span><span><i class="l"></i>이론값</span></div>
        <svg viewBox="0 0 ${W + 12} ${H}" role="img" aria-label="${b.pityName} 획득 횟수 분포">${grid}${bars}<path d="${line}" fill="none" stroke="#333" stroke-width="2" pointer-events="none"/></svg>
        <details><summary>표로 보기</summary><div class="scroll"><table><thead><tr><th>뽑은 횟수</th><th class="num">시뮬레이션</th><th class="num">이론값</th></tr></thead><tbody>${t.pmf.slice(1).map((v, i) => `<tr><td>${i + 1}번째</td><td class="num">${p2(real[i + 1])}</td><td class="num">${p2(v)}</td></tr>`).join('')}</tbody></table></div></details></div>`;
    const tip = $('#tip'), svg = $('#simOut svg');
    svg.onpointermove = e => {
      const n = +e.target.dataset?.n; if (!n) return void (tip.hidden = true);
      tip.className = ''; tip.innerHTML = `<b>${n}번째</b><br>시뮬레이션 ${p2(real[n])}<br>이론값 ${p2(t.pmf[n])}`;
      tip.hidden = false;
      tip.style.left = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8) + 'px'; tip.style.top = e.clientY + 14 + 'px';
    };
    svg.onpointerleave = () => { tip.hidden = true; };
  }

  /* 테이블 */
  function renderTheory() {
    const f = g => { const b = g.banners.find(x => x.pickup.length); if (!b) return Array(4).fill('—'); const t = G.theory(b, g.cfg); return [t.mean.toFixed(1) + '회', t.pickupMean.toFixed(1) + '회', g.cfg.HardPityCount * 2 + '회', rarity(t.hardRate)]; };
    const now = f(game), org = f(spec);
    $('#cfgResult').innerHTML = `<h2>이 값이면 <small>픽업 배너 이론값</small></h2><div class="facts">${['천장 대상 평균', '픽업 평균', '픽업 최대', '하드 천장 발동 빈도'].map((k, i) => `<div>${k}<b>${now[i]}</b>기획서 값 ${org[i]}</div>`).join('')}</div>`;
  }
  function applyGame(g) {
    const old = current; game = g; cfg = g.cfg;
    current = g.banners.find(b => b.key === old.key) || g.banners.find(b => b.group === old.group && b.GachaType === old.GachaType) || g.banners[0];
    simRun++; $('#btnSim').disabled = false; $('#simStatus').textContent = ''; $('#simOut').innerHTML = '';
    render(); renderTheory();
    $('#simBanner').innerHTML = openBanners().map(b => `<option value="${b.key}">${b.name}${b.pickup.length ? ` (${b.pickup.map(x => x.name).join(', ')})` : ''}</option>`).join('');
  }

  /* 이벤트 */
  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    const d = t.dataset;
    if (d.tab) { $$('[data-tab]').forEach(x => x.setAttribute('aria-selected', x === t)); $$('main>section').forEach(s => { s.hidden = s.id !== 'tab-' + d.tab; }); }
    else if (d.banner) { current = game.banners.find(b => b.key === d.banner) || current; render(); }
    else if (d.draw) requestDraw(+d.draw);
    else if (d.buy) {
      if (closedNow()) return;
      const q = G.quote(state.wallet, productOf(+d.buy).CostAmount);
      if (q.short) return openConfirm(`보석이 <b>${fmt(q.short)}개</b> 부족합니다.<br>충전하시겠습니까?`, `<button class="primary" data-charge="${d.buy}">충전</button>`);
      const out = G.buyTickets(state, q.missing);
      dlg.close();
      if (out.ok) { state = out.state; render(); doDraw(+d.buy); }
    }
    else if (d.charge || t.id === 'btnCharge') { state.wallet.gem += 10000; render(); if (d.charge) requestDraw(+d.charge); }
    else if (t.id === 'btnOdds') { logType = current.GachaType; showInfo('odds'); }
    else if (t.id === 'btnHistory') { logType = current.GachaType; showInfo('history'); }
    else if (d.info) showInfo(d.info);
    else if ('done' in d) $('#show').hidden = true;
    else if (playing) return;
    else if (d.pity) { state.counters[current.GachaType].PityCount = Math.min(+d.pity, cfg.HardPityCount - 1); render(); }
    else if (t.id === 'btnMiss') { state.counters[current.GachaType].PickUpGuarantee = true; render(); }
    else if (t.id === 'btnReset') { state = G.newState(); $('#show').hidden = true; $('#trace').innerHTML = '<p class="muted">아직 모집하지 않았습니다.</p>'; render(); }
    else if (t.id === 'btnSim') runSim();
  });
  dlg.addEventListener('change', e => {
    if (e.target.id !== 'logFilter') return;
    logType = e.target.value; showInfo('history'); $('#logFilter').focus();
  });
  setInterval(() => { if (T.isOpen(current, Date.now())) $('#remain').textContent = remainText(); else if (!playing) render(); }, 30000);
  window.mountSheet($('#sheet'), applyGame);
})();
