// 가챠 규칙 엔진. 화면과 분리되어 있어 브라우저와 Node 에서 같은 코드를 쓴다.
(function (root) {
  'use strict';
  const TOTAL = 10000;
  const GEM_PER_TICKET = 100;

  // P5 는 천장 대상인 5성, N5 는 천장과 무관한 5성
  const KEYS = ['P5', 'N5', 'C4', 'E4', 'C3', 'E3'];
  const keyOf = g => g.rows[0].grade === 5 ? (g.IsPityTarget ? 'P5' : 'N5') : (g.rows[0].RewardType === 'Character' ? 'C' : 'E') + g.rows[0].grade;
  const TYPE_NAME = { Character: '캐릭터', Equipment: '장비' };
  // 배너에 넣은 보상 묶음(대상이 1개 이상)을 추첨 구분(KEYS)별로 모은다. rows 의 Weight 는 묶음 확률을 대상 수로 나눈 개별 확률이다
  function makeBanner(groups) {
    const b = { groups: {}, rows: [], pool: {}, base: {} };
    for (const g of groups) for (const r of g.rows) b.rows.push({ ...r, IsPickUp: g.IsPickUp, Weight: g.Weight / g.rows.length });
    for (const k of KEYS) {
      b.groups[k] = groups.filter(g => keyOf(g) === k).map(g => ({ ...g, rows: b.rows.filter(r => r.RewardGroupID === g.RewardGroupID) }));
      b.pool[k] = b.groups[k].flatMap(g => g.rows);
      b.base[k] = b.groups[k].reduce((s, g) => s + g.Weight, 0);
    }
    b.pickup = b.rows.filter(r => r.IsPickUp);
    b.pityTypes = Object.keys(TYPE_NAME).filter(t => b.pool.P5.some(r => r.RewardType === t));
    b.pityName = '5성 ' + b.pityTypes.map(t => TYPE_NAME[t]).join('·');
    return b;
  }

  // n 번째 뽑기의 묶음별 제비. 늘어난 만큼 나머지를 비율대로 줄이고 잔차는 3성 장비가 받는다 (11p)
  function weightsAt(banner, cfg, n) {
    const base = banner.base;
    let p5 = base.P5;
    if (n >= cfg.HardPityCount) p5 = TOTAL;
    else if (n >= cfg.SoftPityStart) p5 = Math.min(TOTAL, base.P5 + cfg.SoftPityWeightAdd * (n - cfg.SoftPityStart + 1));
    const remain = TOTAL - p5, rest = TOTAL - base.P5;
    const w = { P5: p5 };
    let sum = p5;
    for (const k of KEYS.slice(1)) { w[k] = Math.floor(base[k] * remain / rest); sum += w[k]; }
    w.E3 += TOTAL - sum;
    return w;
  }

  const GACHA_TYPES = ['PickUp', 'EquipPickUp', 'Normal'];
  const newCounter = () => ({ PityCount: 0, PickUpGuarantee: false, GuaranteeCount: 0 });
  const newState = () => ({
    counters: Object.fromEntries(GACHA_TYPES.map(t => [t, newCounter()])),
    wallet: { ticket: 10, gem: 8000, high: 0, normal: 0 },
    owned: {}, history: [], serial: 0
  });

  // 묶음이 여럿이면 Weight 로 하나를 고르고, 묶음 안에서는 균등하게 1개를 고른다
  function pick(groups, rng) {
    let group = groups[0];
    if (groups.length > 1) {
      let r = rng() * groups.reduce((s, g) => s + g.Weight, 0);
      group = groups.find(g => (r -= g.Weight) < 0) || group;
    }
    return group.rows[Math.floor(rng() * group.rows.length)];
  }

  // 한 번 뽑기. 9p 판정 순서 1~5 를 그대로 따르고 카운터를 갱신한다
  function drawOne(counter, banner, cfg, rng) {
    const n = counter.PityCount + 1, g = counter.GuaranteeCount + 1;
    const hard = n >= cfg.HardPityCount;
    const w = weightsAt(banner, cfg, n);
    let key = 'P5';
    if (!hard) {
      let r = rng() * TOTAL;
      for (const k of KEYS) { if (r < w[k]) { key = k; break; } r -= w[k]; }
    }
    let row, half = null, rerolled = false;
    if (key === 'P5') {
      if (banner.pickup.length) {
        half = counter.PickUpGuarantee ? 'guaranteed' : (rng() * cfg.HalfPityTotal < cfg.HalfPityWeight ? 'win' : 'lose');
        row = pick(banner.groups.P5.filter(x => x.IsPickUp === (half !== 'lose')), rng);
      } else row = pick(banner.groups.P5, rng);
    } else {
      if (g >= cfg.GuaranteeCycle && Number(key[1]) < cfg.GuaranteeGrade) {
        rerolled = true;
        key = rng() * (banner.base.C4 + banner.base.E4) < banner.base.C4 ? 'C4' : 'E4';
      }
      row = pick(banner.groups[key], rng);
    }
    counter.PityCount = key === 'P5' ? 0 : n;
    counter.GuaranteeCount = row.grade >= cfg.GuaranteeGrade ? 0 : g;
    if (half) counter.PickUpGuarantee = half === 'lose';
    return { row, key, n, g, p5: w.P5, hard, soft: !hard && n >= cfg.SoftPityStart, half, rerolled };
  }

  // 13p 중복 처리
  function grant(state, row, cfg) {
    const before = state.owned[row.TargetID] || 0;
    state.owned[row.TargetID] = before + 1;
    const isNew = before === 0, dup = before;
    const isChar = row.RewardType === 'Character';
    let mileage = 0, growth = 0;
    if (!isNew) {
      mileage = cfg['Mileage_Grade' + row.grade];
      if (isChar) {
        if (dup <= cfg.Mileage_CharGrowthCount) growth = 1;
        else mileage *= cfg.Mileage_CharMaxRate;
      }
    }
    const mileageType = row.grade >= 4 ? 'high' : 'normal';
    state.wallet[mileageType] += mileage;
    return { isNew, dup, growth, mileage, mileageType };
  }

  // 모집은 모집권으로만 한다. cost 는 상품의 CostAmount, missing 은 부족한 장수, price 는 그만큼 살 때 드는 보석, short 는 모자란 보석
  function quote(wallet, cost) {
    const missing = Math.max(0, cost - wallet.ticket);
    const price = missing * GEM_PER_TICKET;
    return { cost, missing, price, short: Math.max(0, price - wallet.gem) };
  }
  function buyTickets(state, amount) {
    const price = amount * GEM_PER_TICKET;
    if (price > state.wallet.gem) return { ok: false, state };
    const wallet = { ...state.wallet, gem: state.wallet.gem - price, ticket: state.wallet.ticket + amount };
    return { ok: true, state: { ...state, wallet } };
  }

  // 모집 기록은 건수와 상관없이 최근 몇 개월만 보관한다 (28p). 지난 기록이 지워져도 천장 횟수는 카운터에 따로 남는다
  const HISTORY_MONTHS = 6;
  function recent(history, now) {
    const from = new Date(now), day = from.getDate();
    from.setMonth(from.getMonth() - HISTORY_MONTHS);
    // 8월 31일의 6개월 전처럼 없는 날짜면 그 달의 마지막 날로 맞춘다
    if (from.getDate() !== day) from.setDate(0);
    return history.filter(r => r.time >= +from);
  }
  // 차감과 지급을 복사본에서 끝낸 뒤 한꺼번에 반영한다. 실패하면 원래 상태가 그대로 남는다 (29p)
  function purchase(state, banner, product, cfg, rng, now) {
    const { DrawCount: count, CostAmount: cost } = product, q = quote(state.wallet, cost);
    if (q.missing > 0) return { ok: false, quote: q, state };
    const next = JSON.parse(JSON.stringify(state));
    const results = [];
    next.wallet.ticket -= cost;
    for (let i = 0; i < count; i++) {
      // 상품 가격을 1회씩 나누어 기록한다. 나누어떨어지지 않으면 합이 가격과 같도록 정수로 배분한다
      const ticket = Math.floor((i + 1) * cost / count) - Math.floor(i * cost / count);
      const d = drawOne(next.counters[banner.GachaType], banner, cfg, rng);
      const res = Object.assign(d, grant(next, d.row, cfg), { cost: { ticket }, time: now, bannerName: banner.name + (banner.pickup.length ? ` (${banner.pickup.map(x => x.name).join(', ')})` : ''), bannerKey: banner.key, GachaType: banner.GachaType, serial: ++next.serial });
      results.push(res);
      next.history.unshift(res);
    }
    next.history = recent(next.history, now);
    return { ok: true, quote: q, state: next, results };
  }

  // 천장까지의 분포를 확률로 직접 계산한 이론값
  function theory(banner, cfg) {
    const pmf = [0]; let alive = 1, mean = 0;
    for (let n = 1; n <= cfg.HardPityCount; n++) {
      const p = n === cfg.HardPityCount ? 1 : weightsAt(banner, cfg, n).P5 / TOTAL;
      pmf[n] = alive * p; mean += n * pmf[n];
      if (n === cfg.HardPityCount) var hardRate = alive;
      alive *= 1 - p;
    }
    const h = cfg.HalfPityWeight / cfg.HalfPityTotal;
    return { pmf, mean, hardRate, pickupMean: banner.pickup.length ? mean * (2 - h) : null };
  }

  // 묶음별 기본 확률과 종합 확률(만분율). 종합 확률은 천장·4성 보장을 포함해 오래 뽑았을 때 1회당 나오는 비율이다.
  // 천장 대상이 나오면 두 카운터가 모두 0 이 되므로, 그때까지의 한 주기를 끝까지 펼쳐 기댓값을 구한다
  function rates(banner, cfg) {
    const cycle = cfg.GuaranteeCycle, hits = Object.fromEntries(KEYS.map(k => [k, 0]));
    const c4 = banner.base.C4 / (banner.base.C4 + banner.base.E4);
    let alive = new Array(cycle).fill(0), len = 0; alive[0] = 1;
    for (let n = 1; n <= cfg.HardPityCount; n++) {
      const w = weightsAt(banner, cfg, n), next = new Array(cycle).fill(0);
      alive.forEach((p, g) => {
        len += p;
        for (const k of KEYS) {
          const q = p * w[k] / TOTAL, high = Number(k[1]) >= cfg.GuaranteeGrade;
          if (k === 'P5') hits.P5 += q;
          else if (!high && g + 1 >= cycle) { hits.C4 += q * c4; hits.E4 += q * (1 - c4); next[0] += q; }
          else { hits[k] += q; next[high ? 0 : g + 1] += q; }
        }
      });
      alive = next;
    }
    const up = 1 / (2 - cfg.HalfPityWeight / cfg.HalfPityTotal), out = [];
    for (const k of KEYS) for (const g of banner.groups[k]) {
      const half = k === 'P5' && banner.pickup.length, peers = half ? banner.groups[k].filter(x => x.IsPickUp === g.IsPickUp) : banner.groups[k];
      const sum = peers.reduce((s, x) => s + x.Weight, 0), share = sum ? g.Weight / sum : +(g === peers[0]);
      out.push({ group: g, base: g.Weight, total: hits[k] / len * TOTAL * share * (half ? (g.IsPickUp ? up : 1 - up) : 1) });
    }
    return out;
  }
  const newSim = cfg => ({
    total: 0, counter: newCounter(), hist: new Array(cfg.HardPityCount + 1).fill(0), grade: { 3: 0, 4: 0, 5: 0 },
    p5: 0, pickup: 0, sincePickup: 0, maxPickupGap: 0, since4: 0, max4Gap: 0, hard: 0, reroll: 0
  });
  function simulate(sim, banner, cfg, rng, count) {
    for (let i = 0; i < count; i++) {
      const d = drawOne(sim.counter, banner, cfg, rng);
      sim.total++; sim.grade[d.row.grade]++; sim.sincePickup++; sim.since4++;
      if (d.rerolled) sim.reroll++;
      if (d.row.grade >= 4) { sim.max4Gap = Math.max(sim.max4Gap, sim.since4); sim.since4 = 0; }
      if (d.key === 'P5') {
        sim.p5++; sim.hist[d.n]++;
        if (d.hard) sim.hard++;
        if (d.row.IsPickUp) { sim.pickup++; sim.maxPickupGap = Math.max(sim.maxPickupGap, sim.sincePickup); sim.sincePickup = 0; }
      }
    }
    return sim;
  }

  const LIMITS = {
    SoftPityStart: [1, 200], SoftPityWeightAdd: [0, 9950], HardPityCount: [2, 200],
    HalfPityWeight: [0, 10000], HalfPityTotal: [1, 10000], GuaranteeGrade: [3, 4], GuaranteeCycle: [1, 100],
    Mileage_Grade5: [0, 100000], Mileage_Grade4: [0, 100000], Mileage_Grade3: [0, 100000],
    Mileage_CharGrowthCount: [0, 1000], Mileage_CharMaxRate: [1, 1000], Skip_MinGrade: [3, 5]
  };
  function validateConfig(cfg) {
    for (const [k, [lo, hi]] of Object.entries(LIMITS))
      if (!Number.isInteger(cfg[k]) || cfg[k] < lo || cfg[k] > hi) return `${k} 는 ${lo} ~ ${hi} 사이의 정수여야 합니다`;
    if (cfg.SoftPityStart > cfg.HardPityCount) return 'SoftPityStart 는 HardPityCount 보다 클 수 없습니다';
    if (cfg.HalfPityWeight > cfg.HalfPityTotal) return 'HalfPityWeight 는 HalfPityTotal 보다 클 수 없습니다';
    return '';
  }

  // 건너뛰기를 누른 뒤에도 남길 연출인지. Skip_MinGrade 이상을 처음 얻었을 때만 남긴다.
  // 전조는 언제나 넘긴다. 공용 연출은 여러 장이 함께 쓰므로, 그중 하나라도 해당하면 남긴다
  const keepAfterSkip = (step, cfg) => step.kind !== 'omen' && (step.res ? [step.res] : step.results).some(r => r.isNew && r.row.grade >= cfg.Skip_MinGrade);
  function buildSteps(results) {
    const top = Math.max(...results.map(r => r.row.grade));
    const steps = [{ kind: 'omen', grade: top, pickup: results.some(r => r.row.IsPickUp) }];
    // 뽑은 순서대로 보여준다. 공용 연출은 첫 5성 차례에 한 번만, 전용 연출은 처음 얻는 5성 캐릭터의 카드 직전에 넣는다
    const fives = results.filter(r => r.row.grade === 5);
    results.forEach((res, i) => {
      if (res === fives[0]) steps.push({ kind: 'common', results: fives });
      if (res.row.grade === 5 && res.row.RewardType === 'Character' && res.isNew) steps.push({ kind: 'hero', res });
      steps.push({ kind: 'card', res, i });
    });
    return steps;
  }

  const api = { TOTAL, GEM_PER_TICKET, HISTORY_MONTHS, recent, LIMITS, KEYS, GACHA_TYPES, TYPE_NAME, makeBanner, weightsAt, newState, newCounter, drawOne, grant, quote, buyTickets, purchase, theory, rates, newSim, simulate, validateConfig, buildSteps, keepAfterSkip };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Gacha = api;
})(typeof window !== 'undefined' ? window : globalThis);
