// 데이터 테이블 (기획서 14 ~ 18p). GachaInfo 는 묶음별 확률만 적고, 묶음에 들어갈 대상은 GachaRewardGroup 으로 나눴다. 정의·기본값·검사·엔진용 변환을 맡는다. 셀 값은 엑셀처럼 모두 문자열로 둔다.
(function (root) {
  'use strict';
  const G = typeof require === 'function' ? require('./engine.js') : root.Gacha;

  /* 칼럼 정의: [칼럼명, 데이터 타입, 설명, 옵션] */
  const col = ([name, type, desc, opt]) => ({ name, type, desc, ...opt });
  const SCHEMA = {
    GachaShop: {
      page: 15, desc: '판매할 가챠 상품을 정의한다. 상품 1종 = 1행', pk: 'GachaShopID',
      cols: [
        ['GachaShopID', 'int', '가챠 상품의 고유 ID'],
        ['GachaGroupID', 'int', '이 상품이 사용할 확률 그룹을 지정', { ref: 'GachaInfo.GachaGroupID' }],
        ['GachaType', 'string', '배너 종류. PickUp (캐릭터 픽업), EquipPickUp (장비 픽업), Normal (상시). 같은 값끼리 천장 카운터와 반천장 플래그를 공유한다', { options: G.GACHA_TYPES }],
        ['GachaNameID', 'int', '배너 이름. 상점 탭에 노출된다', { ref: 'StringTable.StringID' }],
        ['ShopNameID', 'int', '상점에 노출될 상품 명칭', { ref: 'StringTable.StringID' }],
        ['CategoryImage', 'string', '배너 탭에 쓰는 카테고리 이미지 경로', { idle: true }],
        ['BannerImage', 'string', '탭을 눌렀을 때 화면에 깔리는 큰 배너 이미지 경로', { idle: true }],
        ['DrawCount', 'int', '1회 구매 시 수행할 추첨 횟수. 1연차는 1, 10연차는 10 기입'],
        ['CostItemID', 'int', '구매에 소모할 재화', { ref: 'ItemTable.ItemID' }],
        ['CostAmount', 'int', '소모할 재화 수량'],
        ['OpenDateTime', 'datetime', '배너가 열리는 일시. 이 시각 전에는 상점에 보이지 않는다'],
        ['CloseDateTime', 'datetime', '배너가 닫히는 일시. 비워 두면 기간 제한 없이 열린다', { blank: true }],
        ['DisplayOrder', 'int', '상점 내 노출 순서. 값이 작을수록 먼저 노출'],
        ['IsActive', 'bool', '상점 노출 여부. FALSE 인 경우 기간과 무관하게 목록에서 제외']
      ].map(col)
    },
    GachaInfo: {
      page: 16, changed: true, desc: '배너에 넣을 보상 묶음과 묶음의 확률을 정의한다. 묶음 하나 = 1행', pk: 'Index',
      cols: [
        ['Index', 'int', '행 고유 번호'],
        ['GachaGroupID', 'int', '확률 그룹 ID. GachaShop 에서 참조한다'],
        ['RewardGroupID', 'int', '이 배너에 넣을 보상 묶음', { ref: 'GachaRewardGroup.RewardGroupID' }],
        ['Weight', 'int', '묶음 전체의 확률을 만분율로 기입한다. 10,000 이 100 %. 묶음 안의 대상끼리는 똑같이 나눠 가지므로 대상을 추가해도 고치지 않는다. 같은 그룹의 합이 10,000 이 되도록 맞춘다'],
        ['IsPickUp', 'bool', '픽업 묶음인지 여부. TRUE 인 묶음이 반천장의 당첨 대상이 된다. 천장 대상인 묶음에만 쓸 수 있다'],
        ['IsPityTarget', 'bool', '천장 대상인지 여부. TRUE 인 5성 묶음만 확률이 점점 오르고, 하드 천장에서 나오며, 나왔을 때 천장 횟수가 초기화된다. FALSE 인 5성은 천장과 무관하게 나온다']
      ].map(col)
    },
    GachaRewardGroup: {
      desc: '보상 묶음에 들어갈 대상을 정의한다. 대상 하나 = 1행. 여러 배너가 같은 묶음을 함께 쓴다', pk: 'Index',
      cols: [
        ['Index', 'int', '행 고유 번호'],
        ['RewardGroupID', 'int', '보상 묶음 ID. GachaInfo 에서 참조한다. 한 묶음에는 등급과 종류가 같은 대상만 넣는다'],
        ['RewardType', 'string', 'Character 또는 Equipment. TargetID 를 어느 테이블에서 찾을지 정한다', { options: ['Character', 'Equipment'] }],
        ['TargetID', 'int', '실제로 지급할 대상의 ID. 예) 200501', { ref: 'CharacterTable · ItemTable' }]
      ].map(col)
    },
    GachaConfig: {
      page: 17, desc: '모든 배너가 공통으로 쓰는 값을 모아 둔다', pk: 'ConfigKey',
      cols: [
        ['ConfigKey', 'string', '설정 이름'],
        ['Value', 'int', '설정 값'],
        ['Desc', 'string', '운영자가 알아볼 수 있도록 적는 설명', { idle: true, blank: true }]
      ].map(col)
    }
  };

  /* 이 문서에서 정의하지 않는 참조 테이블의 값 */
  const ITEMS = { 900001: '보석', 900002: '모집권', 900101: '고급 마일리지', 900102: '일반 마일리지' };
  const TICKET = '900002';
  const STRINGS = { 10101: '픽업 가챠', 10102: '상시 가챠', 10104: '{0}연차', 10190: '장비 픽업 가챠' };
  const ELEMENTS = ['불', '바람', '물', '풀', '달', '해', '산', '얼음', '번개'];
  const TARGETS = {};
  // [종류, 등급, 시작 ID, 묶음 ID, 배너에 넣은 대상, 아직 넣지 않은 대상]
  const GROUPS = [
    ['Character', 5, 200501, 70501, ['홍길동'], []],
    ['Character', 5, 200502, 70502, ['이순신', '광개토대왕', '세종대왕', '을지문덕', '강감찬'], ['연개소문', '대조영']],
    ['Equipment', 5, 300501, 70503, ['사인검', '칠지도', '환두대도', '청룡언월도', '신기전', '천자총통'], ['칠성검', '조총']],
    ['Character', 4, 200401, 70401, ['임꺽정', '김유신', '계백', '장보고', '권율', '최영', '곽재우'], ['사명대사', '이성계']],
    ['Equipment', 4, 300401, 70402, ['쌍수도', '월도', '협도', '당파', '기창', '흑각궁', '쇠뇌', '승자총통', '편곤', '언월도'], ['낭선', '동개활']],
    ['Character', 3, 200301, 70301, ['장영실', '정약용', '허준', '김홍도', '신사임당', '허난설헌', '황진이', '김정호'], ['박지원', '김만덕']],
    ['Equipment', 3, 300301, 70302, ['목검', '단검', '장검', '죽창', '장창', '단궁', '목궁', '도끼', '철퇴', '곤봉', '철편', '표창'], ['쌍검', '석궁']]
  ];
  for (const [type, grade, base, , used, spare] of GROUPS) [...used, ...spare].forEach((name, i) => {
    TARGETS[base + i] = { type, grade, name, spare: i >= used.length, element: type === 'Character' ? ELEMENTS[(base + i) % ELEMENTS.length] : '' };
  });
  const TYPE_NAME = G.TYPE_NAME;

  /* 기본값 */
  const CONFIG_ROWS = [
    ['SoftPityStart', 66, '몇 번째부터 천장 대상의 확률을 올리기 시작할지'],
    ['SoftPityWeightAdd', 650, '천장 구간에서 1회마다 천장 대상에 더할 제비 (650 = 6.5%p)'],
    ['HardPityCount', 80, '몇 번째에 뽑지 않고 천장 대상을 그냥 줄지'],
    ['HalfPityWeight', 5000, '천장 대상이 나왔을 때 픽업이 걸릴 제비 (만분율)'],
    ['HalfPityTotal', 10000, '픽업 판정의 모수. 전체 제비와 같다'],
    ['GuaranteeGrade', 4, '천장과 별개로 확정 지급할 최소 등급'],
    ['GuaranteeCycle', 10, '이 등급 이상이 안 나온 채로 몇 번 뽑으면 확정할지'],
    ['Mileage_Grade5', 20, '5성 중복 1회마다 주는 고급 마일리지 (캐릭터는 6회까지)'],
    ['Mileage_Grade4', 5, '4성 중복 1회마다 주는 고급 마일리지 (캐릭터는 6회까지)'],
    ['Mileage_Grade3', 1, '3성 중복 1회마다 주는 일반 마일리지 (캐릭터는 6회까지)'],
    ['Mileage_CharGrowthCount', 6, '캐릭터 중복이 이 횟수까지는 개별 성장 재료에 쓰고 마일리지는 적게 준다'],
    ['Mileage_CharMaxRate', 6, '이 횟수를 넘긴 캐릭터 중복에 곱할 배수. 장비는 적용하지 않는다'],
    ['Mileage_HighItemID', 900101, '고급 마일리지로 지급할 재화 ▸ ItemTable.ItemID'],
    ['Mileage_NormalItemID', 900102, '일반 마일리지로 지급할 재화 ▸ ItemTable.ItemID'],
    ['Cutscene_Grade5_Omen', 30105, '5성 전조 연출. 3성 · 4성도 같은 형식으로 둔다 ▸ CutsceneTable.CutsceneID'],
    ['Cutscene_Grade5_Common', 30110, '5성 공용 연출. 모집 1회의 첫 5성 차례에 개별 연출 직전에 한 번 재생한다 ▸ CutsceneTable.CutsceneID'],
    ['Skip_MinGrade', 5, '건너뛰기를 눌러도 처음 얻는 경우에는 연출을 보여줄 최소 등급. 전조는 등급과 관계없이 넘긴다']
  ];
  const ID_KEYS = CONFIG_ROWS.map(r => r[0]).filter(k => /ItemID$|^Cutscene_/.test(k));

  const row = (table, values) => Object.fromEntries(SCHEMA[table].cols.map((c, i) => [c.name, String(values[i])]));
  const two = n => String(n).padStart(2, '0');
  const dateText = (now, days, time) => { const d = new Date(now); d.setDate(d.getDate() + days); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${time}`; };
  // 픽업 배너가 늘 열려 있도록 기간은 여는 날을 기준으로 20일을 잡는다
  function defaultTables(now) {
    const open = dateText(now, -1, '11:00'), close = dateText(now, 20, '10:59');
    const shop = (id, group, type, name, count, from, to, order) => row('GachaShop', [id, group, type, name, 10104,
      `UI/Gacha/Category_${type}.png`, `UI/Gacha/Banner_${group}.png`, count, TICKET, count, from, to, order, 'TRUE']);
    const info = [], reward = [];
    const add = (group, list) => list.forEach(([id, weight, pickup]) => info.push(row('GachaInfo', [info.length + 1, group, id, weight, pickup ? 'TRUE' : 'FALSE', id === 70501 || id === 70502 ? 'TRUE' : 'FALSE'])));
    const common = [[70503, 30], [70401, 350], [70402, 250], [70301, 2000], [70302, 7320]];
    add(1001, [[70501, 25, true], [70502, 25], ...common]); add(2001, [[70502, 50], ...common]);
    for (const [type, , base, id, used] of GROUPS) used.forEach((_, i) => reward.push(row('GachaRewardGroup', [reward.length + 1, id, type, base + i])));
    return {
      GachaShop: [shop(5001, 1001, 'PickUp', 10101, 1, open, close, 1), shop(5002, 1001, 'PickUp', 10101, 10, open, close, 2),
        shop(6001, 2001, 'Normal', 10102, 1, open, '', 3), shop(6002, 2001, 'Normal', 10102, 10, open, '', 4)],
      GachaInfo: info,
      GachaRewardGroup: reward,
      GachaConfig: CONFIG_ROWS.map(r => row('GachaConfig', r))
    };
  }

  /* 셀 값 */
  function parseDate(s) {
    const m = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)$/.exec(s);
    if (!m) return NaN;
    const [y, mo, d, h, mi] = m.slice(1).map(Number), t = new Date(y, mo - 1, d, h, mi);
    return t.getMonth() === mo - 1 && t.getDate() === d && t.getHours() === h && t.getMinutes() === mi ? +t : NaN;
  }
  // 엑셀에서 붙여 넣은 표기(천 단위 쉼표, 소문자 true, 초)를 테이블 표기로 맞춘다
  function normalize(c, value) {
    let v = String(value ?? '').trim();
    if (c.type === 'int' && /^-?[\d,]+$/.test(v)) v = v.replace(/,/g, '').replace(/^(-?)0+(?=\d)/, '$1');
    if (c.type === 'bool' && /^(true|false)$/i.test(v)) v = v.toUpperCase();
    if (c.type === 'datetime') v = v.replace(/^(\d{4}-\d\d-\d\d) (\d):/, '$1 0$2:').replace(/^(.{16}):\d\d$/, '$1');
    return v;
  }
  function cellError(c, v) {
    if (v === '') return c.blank ? '' : '값이 비어 있습니다';
    if (c.type === 'int' && !(/^-?\d+$/.test(v) && Number.isSafeInteger(+v))) return '정수를 적어야 합니다';
    if (c.type === 'int' && +v < 0) return '0 이상이어야 합니다';
    if (c.type === 'bool' && v !== 'TRUE' && v !== 'FALSE') return 'TRUE 또는 FALSE 여야 합니다';
    if (c.type === 'datetime' && Number.isNaN(parseDate(v))) return '2026-11-01 11:00 형식이어야 합니다';
    if (c.options && !c.options.includes(v)) return `${c.options.join(' 또는 ')} 여야 합니다`;
    return '';
  }
  // 묶음에 든 대상의 이름과 요약
  function groupInfo(tables, id) {
    const list = tables.GachaRewardGroup.filter(r => r.RewardGroupID === id).map(r => TARGETS[r.TargetID]).filter(Boolean);
    return { list, label: list.length ? `${list[0].grade}성 ${TYPE_NAME[list[0].type]} ${list.length}종` : '' };
  }
  // 셀이 가리키는 대상의 이름
  function refName(tables, table, name, r) {
    const v = r[name];
    if (name === 'TargetID') return TARGETS[v]?.name || '';
    if (table === 'GachaInfo' && name === 'RewardGroupID') return groupInfo(tables, v).label;
    if (name === 'CostItemID') return ITEMS[v] || '';
    if (name === 'GachaNameID' || name === 'ShopNameID') return STRINGS[v] || '';
    if (table === 'GachaConfig' && name === 'Value' && /ItemID$/.test(r.ConfigKey)) return ITEMS[v] || '';
    return '';
  }

  /* 검사와 변환. 오류가 하나도 없을 때만 game 을 돌려준다 */
  function build(tables, now) {
    const issues = [];
    const err = (table, r, c, msg) => issues.push({ level: 'error', table, row: r, col: c, msg });
    const warn = (table, r, c, msg) => issues.push({ level: 'warn', table, row: r, col: c, msg });
    for (const [t, s] of Object.entries(SCHEMA)) {
      const seen = new Set();
      tables[t].forEach((r, i) => {
        for (const c of s.cols) { const m = cellError(c, r[c.name]); if (m) err(t, i, c.name, m); }
        if (r[s.pk] !== '' && seen.has(r[s.pk])) err(t, i, s.pk, `${r[s.pk]} 이(가) 이미 있습니다. 다른 행과 겹칠 수 없습니다`);
        seen.add(r[s.pk]);
      });
    }
    if (issues.length) return { issues, game: null };

    /* GachaConfig */
    const cfg = {}, at = {};
    tables.GachaConfig.forEach((r, i) => {
      cfg[r.ConfigKey] = +r.Value; at[r.ConfigKey] = i;
      if (!CONFIG_ROWS.some(x => x[0] === r.ConfigKey)) warn('GachaConfig', i, 'ConfigKey', `${r.ConfigKey} 은(는) 기획서에 없는 설정이라 쓰이지 않습니다`);
      else if (/ItemID$/.test(r.ConfigKey) && !ITEMS[r.Value]) warn('GachaConfig', i, 'Value', `ItemTable 에 ${r.Value} 이(가) 없습니다`);
    });
    const lost = CONFIG_ROWS.map(x => x[0]).filter(k => !(k in cfg));
    if (lost.length) err('GachaConfig', 0, 'ConfigKey', `필요한 설정이 없습니다: ${lost.join(', ')}`);
    else { const m = G.validateConfig(cfg); if (m) err('GachaConfig', at[m.split(' ')[0]], 'Value', m); }

    /* GachaRewardGroup */
    const rewards = new Map();
    tables.GachaRewardGroup.forEach((r, i) => {
      const t = TARGETS[r.TargetID], id = r.RewardGroupID;
      if (!t) return err('GachaRewardGroup', i, 'TargetID', `CharacterTable · ItemTable 에 ${r.TargetID} 이(가) 없습니다`);
      if (t.type !== r.RewardType) return err('GachaRewardGroup', i, 'RewardType', `${r.TargetID} ${t.name} 은(는) ${t.type} 입니다`);
      if (!rewards.has(id)) rewards.set(id, []);
      const list = rewards.get(id), head = list[0];
      if (head && (head.grade !== t.grade || head.RewardType !== t.type)) return err('GachaRewardGroup', i, 'TargetID', `묶음 ${id} 은(는) ${head.grade}성 ${TYPE_NAME[head.RewardType]} 묶음인데 ${t.name} 은(는) ${t.grade}성 ${TYPE_NAME[t.type]}입니다`);
      if (list.some(x => x.TargetID === +r.TargetID)) return err('GachaRewardGroup', i, 'TargetID', `묶음 ${id} 에 ${t.name} 이(가) 이미 있습니다`);
      list.push({ RewardGroupID: +id, RewardType: t.type, TargetID: +r.TargetID, grade: t.grade, name: t.name, element: t.element });
    });

    /* GachaInfo */
    const groups = new Map();
    tables.GachaInfo.forEach((r, i) => {
      const rows = rewards.get(r.RewardGroupID), pick = r.IsPickUp === 'TRUE', pity = r.IsPityTarget === 'TRUE';
      if (!rows) return err('GachaInfo', i, 'RewardGroupID', `GachaRewardGroup 에 묶음 ${r.RewardGroupID} 의 대상이 없습니다`);
      if (pity && rows[0].grade !== 5) return err('GachaInfo', i, 'IsPityTarget', '천장 대상은 5성 묶음만 될 수 있습니다');
      if (pick && !pity) return err('GachaInfo', i, 'IsPickUp', '픽업 묶음은 천장 대상이어야 합니다. IsPityTarget 이 TRUE 인 묶음에만 쓸 수 있습니다');
      if (!groups.has(r.GachaGroupID)) groups.set(r.GachaGroupID, []);
      const list = groups.get(r.GachaGroupID);
      for (const g of list) {
        if (g.RewardGroupID === +r.RewardGroupID) return err('GachaInfo', i, 'RewardGroupID', `그룹 ${r.GachaGroupID} 에 묶음 ${r.RewardGroupID} 이(가) 이미 있습니다`);
        const same = rows.find(x => g.rows.some(y => y.TargetID === x.TargetID));
        if (same) err('GachaInfo', i, 'RewardGroupID', `${same.name} 이(가) 묶음 ${g.RewardGroupID} 에도 있습니다. 한 배너에서는 한 묶음에만 넣어야 합니다`);
      }
      list.push({ at: i, RewardGroupID: +r.RewardGroupID, Weight: +r.Weight, IsPickUp: pick, IsPityTarget: pity, rows });
    });
    for (const [id, list] of groups) {
      const first = list[0].at, of = (type, grade) => list.filter(g => g.rows[0].RewardType === type && g.rows[0].grade === grade);
      const sum = l => l.reduce((s, g) => s + g.Weight, 0), total = sum(list);
      if (total !== G.TOTAL) err('GachaInfo', first, 'Weight', `그룹 ${id} 의 Weight 합이 ${total.toLocaleString('ko-KR')} 입니다. 10,000 이어야 합니다 (${total > G.TOTAL ? '+' : '−'}${Math.abs(total - G.TOTAL).toLocaleString('ko-KR')})`);
      const target = list.filter(g => g.IsPityTarget), pick = target.filter(g => g.IsPickUp), std = target.filter(g => !g.IsPickUp);
      if (!target.length) err('GachaInfo', first, 'IsPityTarget', `그룹 ${id} 에 천장 대상인 묶음이 없어 천장에서 줄 대상이 없습니다`);
      if (pick.length && !std.length) err('GachaInfo', pick[0].at, 'IsPickUp', `그룹 ${id} 에 픽업이 아닌 천장 대상 묶음이 없어 픽업을 놓쳤을 때 줄 대상이 없습니다`);
      if (!sum([...of('Character', 4), ...of('Equipment', 4)])) err('GachaInfo', first, 'Weight', `그룹 ${id} 에 4성이 없어 4성 보장을 할 수 없습니다`);
      if (!sum(of('Equipment', 3))) err('GachaInfo', first, 'Weight', `그룹 ${id} 에 3성 장비가 없어 천장 구간의 잔차를 받을 묶음이 없습니다`);
      if (pick.length && sum(pick) * cfg.HalfPityTotal !== sum(target) * cfg.HalfPityWeight)
        warn('GachaInfo', pick[0].at, 'Weight', `그룹 ${id} 의 픽업 : 상시 Weight 가 ${sum(pick)} : ${sum(std)} 라서 HalfPityWeight 비율과 다릅니다. 확률표와 실제 확률이 어긋납니다`);
    }

    /* GachaShop */
    const banners = new Map();
    tables.GachaShop.forEach((r, i) => {
      if (!tables.GachaInfo.some(x => x.GachaGroupID === r.GachaGroupID)) return err('GachaShop', i, 'GachaGroupID', `GachaInfo 에 그룹 ${r.GachaGroupID} 이(가) 없습니다`);
      if (r.CostItemID !== TICKET) err('GachaShop', i, 'CostItemID', `모집은 모집권으로만 합니다. 모집권은 ${TICKET} 입니다`);
      if (+r.DrawCount < 1 || +r.DrawCount > 100) err('GachaShop', i, 'DrawCount', '1 ~ 100 사이여야 합니다');
      if (+r.CostAmount < 1) err('GachaShop', i, 'CostAmount', '1 이상이어야 합니다');
      const open = parseDate(r.OpenDateTime), close = r.CloseDateTime ? parseDate(r.CloseDateTime) : null;
      if (close !== null && close <= open) err('GachaShop', i, 'CloseDateTime', '닫히는 일시가 열리는 일시보다 뒤여야 합니다');
      for (const c of ['GachaNameID', 'ShopNameID']) if (!STRINGS[r[c]]) warn('GachaShop', i, c, `StringTable 에 ${r[c]} 이(가) 없어 번호로 표시합니다`);
      if (r.IsActive !== 'TRUE') return;
      const key = [r.GachaGroupID, r.GachaType, r.GachaNameID, r.OpenDateTime, r.CloseDateTime].join('|');
      if (!banners.has(key)) {
        for (const b of banners.values()) if (b.group === r.GachaGroupID && open < (b.close ?? Infinity) && b.open < (close ?? Infinity))
          err('GachaShop', i, 'GachaGroupID', `${b.at + 1}행과 그룹이 같은데 GachaType · GachaNameID · 기간이 다릅니다`);
        banners.set(key, { at: i, key, group: r.GachaGroupID, GachaType: r.GachaType, name: STRINGS[r.GachaNameID] || `이름 ${r.GachaNameID}`, open, close, products: [] });
      }
      const b = banners.get(key);
      if (b.products.some(p => p.DrawCount === +r.DrawCount)) err('GachaShop', i, 'DrawCount', `같은 배너에 ${r.DrawCount}연차가 이미 있습니다`);
      b.products.push({ DrawCount: +r.DrawCount, CostAmount: +r.CostAmount, order: +r.DisplayOrder, name: (STRINGS[r.ShopNameID] || `이름 ${r.ShopNameID}`).replace('{0}', r.DrawCount) });
    });
    // 천장 카운터를 함께 쓰는 배너끼리 대상이 다르면 한쪽에서 쌓은 천장을 다른 쪽에서 쓰게 된다
    const pityOf = id => [...new Set((groups.get(id) || []).filter(g => g.IsPityTarget).map(g => TYPE_NAME[g.rows[0].RewardType]))].sort().join('·'), shared = {};
    for (const b of banners.values()) {
      const p = pityOf(b.group), s = shared[b.GachaType] ??= { p, at: b.at };
      if (p && s.p && s.p !== p) err('GachaShop', b.at, 'GachaType', `${s.at + 1}행과 GachaType 이 같아 천장 횟수를 함께 쓰는데 천장 대상이 다릅니다 (5성 ${s.p} / 5성 ${p})`);
    }
    if (!issues.some(x => x.level === 'error') && ![...banners.values()].some(b => isOpen(b, now))) err('GachaShop', 0, 'IsActive', '지금 열려 있는 배너가 하나도 없습니다');
    if (issues.some(x => x.level === 'error')) return { issues, game: null };

    const list = [...banners.values()].map(b => {
      b.products.sort((x, y) => x.order - y.order);
      return Object.assign(G.makeBanner(groups.get(b.group)), b);
    }).sort((x, y) => x.products[0].order - y.products[0].order);
    return { issues, game: { cfg, banners: list } };
  }
  const isOpen = (b, now) => b.open <= now && (b.close === null || now < b.close);

  const api = { SCHEMA, TARGETS, ITEMS, STRINGS, ID_KEYS, defaultTables, normalize, groupInfo, refName, build, isOpen };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.GachaTables = api;
})(typeof window !== 'undefined' ? window : globalThis);
