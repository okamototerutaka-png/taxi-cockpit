(() => {
  'use strict';

  const KINDS = ['アプリ', '無線', '手上げ', '乗り場'];
  const PADS = {
    calc: [['7','8','9'],['4','5','6'],['1','2','3'],['00','0','BS']],
    tel: [['1','2','3'],['4','5','6'],['7','8','9'],['00','0','BS']]
  };
  const stored = window.CockpitStorage.load();
  const state = window.state = {
    tab: 'home', kind: '手上げ', onTrip: false,
    trunk: false, note: false, stealth: false, rain: false, isAirport: false,
    pad: 'calc', mode: 'trip', amt: '', bizMemo: '',
    trips: stored.trips, returnHighways: stored.returnHighways, breaks: stored.breaks,
    shifts: stored.shifts,
    shiftActive: stored.shiftActive,
    shiftStartAt: stored.shiftStartAt,
    shiftEndAt: stored.shiftEndAt,
    shiftLogs: stored.shiftLogs,
    restStart: stored.restStart,
    shiftDate: stored.shiftDate,
    draftDate: stored.draftDate,
    draftInitializedAt: stored.draftInitializedAt,
    exportPending: stored.exportPending,
    lastExportAt: stored.lastExportAt,
    lastDataAt: stored.lastDataAt,
    rideMemo: stored.rideMemo,
    bizMemo: stored.bizMemo,
    cockpitStates: stored.cockpitStates,

  };
  const $ = id => document.getElementById(id);
  const yen = n => '¥' + Number(n || 0).toLocaleString('ja-JP');
  const saveData = (markPending = true) => {
    if (markPending) {
      state.exportPending = true;
      state.lastDataAt = new Date().toISOString();
    }
    saveCockpitState();
    window.CockpitStorage.save(state);
  };

  function getActiveCockpitShiftId() {
    const activeShift = state.shifts.find(shift => shift.status === 'active');
    if (activeShift) return activeShift.id;
    const closedShift = state.shifts.find(shift =>
      shift.status === 'closed'
      && shift.shiftDate === state.shiftDate
      && (shift.endedAt === state.shiftEndAt || shift.endAt === state.shiftEndAt)
    );
    return closedShift?.id ?? null;
  }

  function saveCockpitState() {
    const shiftId = getActiveCockpitShiftId();
    const record = {
      shiftId,
      currentMode: state.tab,
      lastUpdatedAt: new Date().toISOString(),
      note: state.rideMemo,
      screenState: {
        tab: state.tab,
        kind: state.kind,
        onTrip: state.onTrip,
        trunk: state.trunk,
        noteFlag: state.note,
        stealth: state.stealth,
        rain: state.rain,
        isAirport: state.isAirport,
        pad: state.pad,
        mode: state.mode,
        sheetLocked: state.sheetLocked === true,
        amt: state.amt,
        rideMemo: state.rideMemo,
        bizMemo: state.bizMemo,
        restStart: state.restStart
      }
    };
    const existingStates = Array.isArray(state.cockpitStates)
      ? state.cockpitStates
      : [];
    state.cockpitStates = [
      record,
      ...existingStates.filter(item =>
        item.shiftId !== shiftId
      )
    ];
  }

  function restoreCockpitState() {
    const states = Array.isArray(state.cockpitStates) ? state.cockpitStates : [];
    if (states.length === 0) return;
    const shiftId = getActiveCockpitShiftId();
    const record = states.find(item => item.shiftId !== null
      && item.shiftId === shiftId)
      ?? states.find(item => item.shiftId === null)
      ?? states[0];
    if (!record) return;

    const screen = record.screenState;
    if (screen && typeof screen === 'object') {
      if (['home', 'rest', 'hist', 'ana'].includes(screen.tab)) state.tab = screen.tab;
      if (KINDS.includes(screen.kind)) state.kind = screen.kind;
      if (typeof screen.onTrip === 'boolean') state.onTrip = screen.onTrip;
      if (typeof screen.trunk === 'boolean') state.trunk = screen.trunk;
      if (typeof screen.noteFlag === 'boolean') state.note = screen.noteFlag;
      if (typeof screen.stealth === 'boolean') state.stealth = screen.stealth;
      if (typeof screen.rain === 'boolean') state.rain = screen.rain;
      if (typeof screen.isAirport === 'boolean') state.isAirport = screen.isAirport;
      if (['calc', 'tel'].includes(screen.pad)) state.pad = screen.pad;
      if (['trip', 'return_highway'].includes(screen.mode)) state.mode = screen.mode;
      if (typeof screen.amt === 'string') state.amt = screen.amt;
      if (typeof screen.sheetLocked === 'boolean') state.sheetLocked = screen.sheetLocked;
      if (typeof screen.rideMemo === 'string') state.rideMemo = screen.rideMemo;
      if (typeof screen.bizMemo === 'string') state.bizMemo = screen.bizMemo;
      if (typeof screen.restStart === 'number' || screen.restStart === null) {
        state.restStart = screen.restStart;
      }
    } else {
      if (['home', 'rest', 'hist', 'ana'].includes(record.currentMode)) {
        state.tab = record.currentMode;
      }
    }
    if (typeof record.note === 'string' && record.note !== '') {
      state.rideMemo = record.note;
    }
  }

  function dismissKbd(){ if (document.activeElement?.blur) document.activeElement.blur(); }
    let stealthTimer = null;
  let restTimer = null;

  function updateStealthOverlay() {
    const clockEl = $('stealthClock');
    const badgeEl = $('stealthTripBadge');
    if (!clockEl || !badgeEl) return;

    clockEl.textContent = new Date().toTimeString().slice(0, 5);
    badgeEl.hidden = !state.onTrip;
  }

  function toggleStealth(force) {
    state.stealth = typeof force === 'boolean' ? force : !state.stealth;
    const overlay = $('stealthOverlay');
    const btn = $('b-stealth');

    if (btn) btn.classList.toggle('on', state.stealth);
    if (overlay) overlay.hidden = !state.stealth;

    if (state.stealth) {
      updateStealthOverlay();
      stealthTimer = setInterval(updateStealthOverlay, 1000);
    } else if (stealthTimer) {
      clearInterval(stealthTimer);
      stealthTimer = null;
    }
    saveData(false);
  }

  function toggleFlag(k){ state[k] = !state[k]; syncFlags(); saveData(false); }
  function toggleAirport(){ state.isAirport = !state.isAirport; syncFlags(); saveData(false); }
  function syncFlags(){
    for (const id of ['trunk','note','rain']) $(`b-${id}`)?.classList.toggle('on', state[id]);
    for (const id of ['b-airport-home','b-airport-sheet']) $(id)?.classList.toggle('on', state.isAirport);
  }
  function setTab(v){
    state.tab = v;
    document.querySelectorAll('.view').forEach(el => el.classList.toggle('active', el.id === 'v-' + v));
    document.querySelectorAll('.rail button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    if (v === 'hist') renderHist();
    if (v === 'ana') renderAna();
    if (v === 'rest') renderRest();
    syncShift();
    saveData(false);
  }
  function renderKinds(){
    $('kindRow').innerHTML = KINDS.map(k =>
      `<button class="${state.kind===k?'on':''}" onclick="state.kind='${k}';renderKinds();syncTripBtn();saveData(false)">${k}</button>`
    ).join('');
  }
  function toggleTrip(){
    if (!state.shiftActive) return;
    if (!state.onTrip){ state.onTrip = true; syncTripBtn(); saveData(false); return; }
    openSheet('trip');
  }
  function syncTripBtn(){
    const b = $('b-trip');
    b.textContent = state.onTrip ? `降車（${state.kind}）` : `実車（${state.kind}）`;
    b.classList.toggle('ok', state.onTrip);
  }
  function openSheet(mode, preserveAmt = false){
    state.mode = mode;
    if (!preserveAmt) state.amt = '';
    state.sheetLocked = true;
    $('sheetTitle').textContent = mode === 'return_highway' ? '🛣️ 復路高速・料金' : `降車運賃（${state.kind}）`;
    $('sheetFlags').style.display = mode === 'return_highway' ? 'none' : 'flex';
    renderPad(); syncAmt(); syncFlags();
    $('sheetBg').classList.add('open');
    saveData(false);
  }
  function closeSheet(force = false) {
  if (!force && state.sheetLocked) return;
  state.sheetLocked = false;
  $('sheetBg').classList.remove('open');
  saveData(false);
}

  function togglePad(){ state.pad = state.pad === 'calc' ? 'tel' : 'calc'; renderPad(); saveData(false); }
  function renderPad(){
    $('keys').innerHTML = PADS[state.pad].flat().map(k =>
      `<button onclick="pressKey('${k}')">${k === 'BS' ? '⌫' : k}</button>`
    ).join('');
  }
  function pressKey(k){
    if (k === 'BS') state.amt = state.amt.slice(0, -1);
    else if (state.amt.length < 7) state.amt = (state.amt + k).replace(/^0+(?=\d)/, '');
    syncAmt();
    saveData(false);
  }
  function syncAmt(){ $('amt').textContent = yen(state.amt || 0); }
  function commitSheet(){
    if (state.mode !== 'return_highway' && !state.shiftActive) return;
    const amount = Number(state.amt || 0);
    const item = { id: Date.now(), at: new Date().toTimeString().slice(0,5), amount };
    if (state.mode === 'return_highway') state.returnHighways.unshift(item);
    else {
      state.trips.unshift({ ...item, kind: state.kind, rain: state.rain, isAirport: state.isAirport });
      state.onTrip = false; state.rain = false; state.isAirport = false;
state.kind = '手上げ';
renderKinds();
      syncTripBtn();
    }
    saveData();
    closeSheet(true);
  }
  function openBiz(){ $('bizText').value = state.bizMemo; $('bizBg').classList.add('open'); }
  function closeBiz(){ $('bizBg').classList.remove('open'); }
  function addOfficeLine(){
    const t = $('bizText');
    t.value = (t.value ? t.value + '\n' : '') + '営業所有線';
  }
  function saveBiz(){
    state.bizMemo = $('bizText').value.trim();
    $('bizPreview').textContent = state.bizMemo.split('\n')[0] || 'タップして入力';
    saveData();
    closeBiz();
  }
  function updateRestElapsed(){
    const elapsed = $('restElapsed');
    if (!elapsed || state.restStart === null) return;
    const totalSeconds = Math.floor(Math.max(0, Date.now() - state.restStart) / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = String(totalSeconds % 60).padStart(2, '0');
    elapsed.textContent = `${minutes}分${seconds}秒`;
  }
  function toggleRest(){
    if (state.restStart === null){
      state.restStart = Date.now();
      $('b-rest').textContent = '休憩終了';
      $('b-rest').classList.add('on');
      renderRest();
      restTimer = setInterval(updateRestElapsed, 1000);
      saveData();
      return;
    }
    const mins = Math.floor(Math.max(0, Date.now() - state.restStart) / 60000);
    state.breaks.unshift({ at: new Date().toTimeString().slice(0,5), mins });
    state.restStart = null; $('b-rest').textContent = '休憩開始'; $('b-rest').classList.remove('on');
    clearInterval(restTimer);
    restTimer = null;
    saveData();
    renderRest();
  }
  function renderRest(){
    const total = state.breaks.reduce((sum, r) => sum + (r.mins >= 11 ? r.mins : 0), 0);
    const activeBreak = state.restStart !== null
      ? `<div class="row"><span>休憩中（開始 ${new Date(state.restStart).toTimeString().slice(0,5)}）</span><strong id="restElapsed"></strong></div>`
      : '';
    const logs = state.breaks.map(r =>
      `<div class="row"><span>${r.at} 休憩</span><strong>${r.mins}分${r.mins>=11?' (対象)':''}</strong></div>`
    ).join('') || '<div class="row">記録なし</div>';
    $('restList').innerHTML = `${activeBreak}<div class="row"><span>11分以上の休憩累計</span><strong>${total}分</strong></div>${logs}`;
    updateRestElapsed();
  }
  function renderHist(){
    const rows = [
      ...state.trips.map(t => ({ ...t, type: 'trip' })),
      ...state.returnHighways.map(h => ({ ...h, type: 'return_highway' }))
    ].sort((a, b) => Number(b.id || 0) - Number(a.id || 0)).map(item =>
      item.type === 'trip'
        ? `<div class="row"><span>${item.at} ${item.kind}${item.isAirport?' ✈️':''}${item.rain?' ☔':''}</span><strong>${yen(item.amount)}</strong></div>`
        : `<div class="row"><span>${item.at} 🛣️ 復路高速</span><strong>${yen(item.amount)}</strong></div>`
    );
    $('histList').innerHTML = rows.join('') || '<div class="row">記録なし</div>';
  }
  function renderAna(){
    const sales = state.trips.reduce((s,t)=>s+t.amount, 0);
    const hw = state.returnHighways.reduce((s,h)=>s+h.amount, 0);
    const airports = state.trips.filter(t=>t.isAirport).length;
    const counts = KINDS.map(k => `${k}:${state.trips.filter(t=>t.kind===k).length}`).join(' / ');
    $('anaBox').innerHTML = `
      <div class="row"><span>売上（${state.trips.length}件）</span><strong>${yen(sales)}</strong></div>
      <div class="row"><span>復路高速（${state.returnHighways.length}件・別枠）</span><strong>${yen(hw)}</strong></div>
      <div class="row"><span>空港利用</span><strong>${airports}件</strong></div>
      <div class="row"><span>乗車区分バランス</span><span>${counts}</span></div>
    `;
  }

  async function exportLocalData() {
    const data = localStorage.getItem('taxi-cockpit');
    const status = $('exportStatus');
    const text = $('exportText');
    text.hidden = true;
    text.value = '';

    if (data === null) {
      status.textContent = '保存データはありません（0件）。';
      return;
    }

    let stored;
    try {
      stored = JSON.parse(data);
    } catch {
      text.value = data;
      text.hidden = false;
      text.select();
      status.textContent = '保存データをJSONとして読み込めません。表示した内容を確認してください。';
      return;
    }

    const recordCount = ['shifts', 'trips', 'breaks', 'rests', 'shiftLogs', 'returnHighways']
      .reduce((count, key) => count + (Array.isArray(stored?.[key]) ? stored[key].length : 0), 0);
    text.value = data;
    text.hidden = false;
    text.select();

    let clipboardAttempt;
    try {
      clipboardAttempt = navigator.clipboard.writeText(data);
    } catch (error) {
      clipboardAttempt = Promise.reject(error);
    }

    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `taxi-cockpit-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    const emptyMessage = recordCount === 0 ? '保存データは0件です。' : '';
    try {
      await clipboardAttempt;
      state.lastExportAt = new Date().toISOString();
      state.exportPending = false;
      saveData(false);
      status.textContent = `${emptyMessage}JSONをクリップボードにコピーしました。下の欄から手動でもコピーできます。`;
    } catch {
      state.lastExportAt = new Date().toISOString();
      state.exportPending = false;
      saveData(false);
      status.textContent = `${emptyMessage}クリップボードにコピーできませんでした。下の欄を選択して手動でコピーしてください。`;
    }
  }

  function exportDayData() {
    const raw = localStorage.getItem('taxi-cockpit');
    const status = $('exportStatus');
    if (raw === null) {
      status.textContent = '保存データはありません（0件）。';
      return;
    }

    let stored;
    try {
      stored = JSON.parse(raw);
    } catch {
      status.textContent = '保存データを読み込めないため、日別JSONを書き出せません。';
      return;
    }
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) {
      status.textContent = '保存データの形式を確認できないため、日別JSONを書き出せません。';
      return;
    }

    const shifts = Array.isArray(stored.shifts) ? stored.shifts : [];
    const shiftLogs = Array.isArray(stored.shiftLogs) ? stored.shiftLogs : [];
    const getShiftDate = shift => shift.shiftDate ?? shift.date;
    const candidates = [...shifts, ...shiftLogs]
      .filter(shift => shift && typeof shift === 'object' && !Array.isArray(shift)
        && shift.id !== null && shift.id !== undefined
        && typeof getShiftDate(shift) === 'string' && getShiftDate(shift) !== '')
      .map(shift => ({ shift, date: getShiftDate(shift) }));
    const activeShift = candidates.find(({ shift }) => shift.status === 'active');
    const selected = activeShift ?? candidates.sort((a, b) =>
      b.date.localeCompare(a.date)
      || String(b.shift.startedAt ?? b.shift.startAt ?? '')
        .localeCompare(String(a.shift.startedAt ?? a.shift.startAt ?? ''))
    )[0];

    if (!selected) {
      status.textContent = '対象シフトを特定できないため、日別JSONを書き出せません。';
      return;
    }

    const matchesSelectedShift = shift =>
      shift?.id === selected.shift.id && getShiftDate(shift) === selected.date;
    const dayData = {
      ...stored,
      shifts: shifts.filter(matchesSelectedShift),
      shiftLogs: shiftLogs.filter(matchesSelectedShift),
      trips: Array.isArray(stored.trips)
        ? stored.trips.filter(trip => trip?.shiftId === selected.shift.id)
        : [],
      breaks: Array.isArray(stored.breaks)
        ? stored.breaks.filter(item => item?.shiftId === selected.shift.id)
        : [],
      returnHighways: Array.isArray(stored.returnHighways) ? stored.returnHighways : [],
      shiftActive: selected.shift.status === 'active',
      shiftStartAt: selected.shift.startedAt ?? selected.shift.startAt ?? null,
      shiftEndAt: selected.shift.endedAt ?? selected.shift.endAt ?? null,
      shiftDate: selected.date
    };
    const json = JSON.stringify(dayData, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `taxi-cockpit-day-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = `日別JSONを書き出しました（${selected.date}）。`;
  }
  window.exportDayData = exportDayData;

  Object.assign(window, {
    dismissKbd, toggleStealth, toggleFlag, toggleAirport, setTab, renderKinds,
    toggleTrip, openSheet, closeSheet, togglePad, pressKey, commitSheet,
    openBiz, closeBiz, addOfficeLine, saveBiz, toggleRest, renderRest, renderHist, renderAna,
    exportLocalData, startShift, endShift
  });

  function localDateKey(date = new Date()) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  function ensureDayBoundary() {
    const today = localDateKey();
    const previousDate = state.shiftDate ?? state.draftDate;

    if (!previousDate) {
      state.shiftDate = today;
      state.draftDate = today;
      state.draftInitializedAt = new Date().toISOString();
      saveData(false);
      return false;
    }

    if (previousDate === today) {
      if (!state.draftDate) state.draftDate = today;
      if (!state.draftInitializedAt) state.draftInitializedAt = new Date().toISOString();
      return false;
    }

    if (previousDate && previousDate !== today) {
      if (state.shiftActive) {
        const activeShift = state.shifts.find(shift => shift.status === 'active') ?? null;
        const shiftId = activeShift?.id ?? (state.shiftStartAt ? Date.now() : null);
        const closedShift = {
          id: shiftId,
          startedAt: state.shiftStartAt,
          endedAt: '23:59',
          status: 'closed',
          reconciliationStatus: 'unchecked',
          startAt: state.shiftStartAt,
          endAt: '23:59',
          shiftDate: previousDate,
          date: previousDate,
          trips: [...state.trips],
          returnHighways: [...state.returnHighways],
          breaks: [...state.breaks]
        };
        state.shiftLogs = [
          closedShift,
          ...state.shiftLogs.filter(log => log.id !== shiftId)
        ];
        state.shifts = state.shifts.map(shift =>
          shift.status === 'active'
            ? { ...shift, endedAt: '23:59', endAt: '23:59', status: 'closed' }
            : shift
        );
        state.shiftEndAt = '23:59';
      }

      const hadDraftData = state.trips.length > 0
        || state.returnHighways.length > 0
        || state.breaks.length > 0
        || state.restStart !== null
        || state.rideMemo.trim() !== ''
        || state.bizMemo.trim() !== '';
      state.exportPending = state.exportPending || hadDraftData || state.shiftActive;
    }

    state.trips = [];
    state.returnHighways = [];
    state.breaks = [];
    state.restStart = null;
    state.onTrip = false;
    state.rain = false;
    state.isAirport = false;
    state.kind = '手上げ';
    state.rideMemo = '';
    state.bizMemo = '';
    state.shiftActive = false;
    state.shiftStartAt = null;
    state.shiftEndAt = null;
    state.shiftDate = today;
    state.draftDate = today;
    state.draftInitializedAt = new Date().toISOString();
    if (restTimer) {
      clearInterval(restTimer);
      restTimer = null;
    }
    saveData(false);
    return true;
  }

function getPreviousShiftEndAt() {
  const previousShift = [
    ...state.shifts,
    ...state.shiftLogs
  ].find(shift => shift.status === 'closed' && (shift.endedAt ?? shift.endAt));
  return state.shiftEndAt ?? previousShift?.endedAt ?? previousShift?.endAt ?? null;
}

function syncShift() {
  const screen = $('startScreen');
  const info = $('shiftInfo');
  const caution = $('startCaution');
  const lastEnd = $('startLastEnd');
    const status = $('startStatus');
    const hasUnexported = state.exportPending
      || (state.shiftLogs.length > 0 && state.lastExportAt === null);
  if (screen) screen.hidden = state.shiftActive || state.tab !== 'home';
    if (caution) caution.hidden = !hasUnexported;
  if (lastEnd) {
    const endedAt = getPreviousShiftEndAt();
    lastEnd.textContent = endedAt
      ? `前回の業務終了：${endedAt}`
      : '前回の業務終了：記録なし';
  }
    if (status) {
      status.textContent = hasUnexported
        ? '前回分の記録は端末内に保存されています'
        : '業務を開始して1日の記録を始めます';
    }
  if (info) {
    info.textContent = state.shiftActive && state.shiftStartAt
      ? `業務中（開始 ${state.shiftStartAt}）`
      : '未開始';
  }
}

function startShift() {
  ensureDayBoundary();
  const shiftId = Date.now();
  const now = new Date();
  const startedAt = now.toTimeString().slice(0, 5);
  const today = localDateKey(now);
  state.shiftActive = true;
  state.shiftStartAt = startedAt;
  state.shiftEndAt = null;
  state.shiftDate = today;
  state.draftDate = today;
  state.draftInitializedAt = now.toISOString();
  state.shifts = [
    {
      id: shiftId,
      startedAt,
      endedAt: null,
      endAt: null,
      status: 'active',
      reconciliationStatus: 'unchecked',
      shiftDate: today,
      date: today
    },
    ...state.shifts
  ];
  state.trips = [];
  state.returnHighways = [];
  state.breaks = [];
  state.restStart = null;
  state.onTrip = false;
  state.rain = false;
  state.isAirport = false;
  state.kind = '手上げ';
  state.rideMemo = '';
  state.bizMemo = '';
  if ($('rideMemo')) $('rideMemo').value = '';
  if ($('bizPreview')) $('bizPreview').textContent = 'タップして入力';
  if (restTimer) {
    clearInterval(restTimer);
    restTimer = null;
  }
  $('b-rest').textContent = '休憩開始';
  $('b-rest').classList.remove('on');
  syncShift();
  syncTripBtn();
  if (typeof renderHist === 'function') renderHist();
  if (typeof renderAna === 'function') renderAna();
  if (typeof renderRest === 'function') renderRest();
  saveData();
}

function endShift() {
  if (!state.shiftActive) return;
  if (state.restStart !== null) {
    const mins = Math.floor(Math.max(0, Date.now() - state.restStart) / 60000);
    state.breaks.unshift({ at: new Date().toTimeString().slice(0, 5), mins });
    state.restStart = null;
    if (restTimer) clearInterval(restTimer);
    restTimer = null;
    $('b-rest').textContent = '休憩開始';
    $('b-rest').classList.remove('on');
    renderRest();
  }
  const endAt = new Date().toTimeString().slice(0, 5);
  const activeShift = state.shifts.find(shift => shift.status === 'active') ?? null;
  const shiftId = activeShift?.id ?? Date.now();
  const closedShift = {
    id: shiftId,
    startedAt: state.shiftStartAt,
    endedAt: endAt,
    status: 'closed',
    reconciliationStatus: 'unchecked',
    startAt: state.shiftStartAt,
    endAt,
    shiftDate: state.shiftDate,
    date: state.shiftDate,
    trips: [...state.trips],
    returnHighways: [...state.returnHighways],
    breaks: [...state.breaks]
  };
  state.shiftLogs = [
    closedShift,
    ...state.shiftLogs.filter(log => log.id !== shiftId)
  ];
  state.shifts = state.shifts.map(shift =>
    shift.status === 'active'
      ? { ...shift, endedAt: endAt, endAt, status: 'closed' }
      : shift
  );
  state.shiftActive = false;
  state.shiftEndAt = endAt;
  state.onTrip = false;
  state.sheetLocked = false;
  $('sheetBg').classList.remove('open');
  saveData();
  syncShift();
  syncTripBtn();
}

restoreCockpitState();
ensureDayBoundary();
syncShift();
setTab(state.tab);
renderKinds(); syncTripBtn(); syncFlags();
toggleStealth(state.stealth);
if (state.sheetLocked && ['trip', 'return_highway'].includes(state.mode)) {
  openSheet(state.mode, true);
}
const rideMemo = $('rideMemo');
if (rideMemo) {
  rideMemo.value = state.rideMemo;
  rideMemo.addEventListener('input', () => {
    state.rideMemo = rideMemo.value;
    saveData();
  });
}
if ($('bizPreview')) {
  $('bizPreview').textContent = state.bizMemo.split('\n')[0] || 'タップして入力';
}
if (state.restStart !== null) {
  $('b-rest').textContent = '休憩終了';
  $('b-rest').classList.add('on');
  restTimer = setInterval(updateRestElapsed, 1000);
}
renderRest();
setInterval(() => {
  ensureDayBoundary();
  syncShift();
  renderKinds();
  syncTripBtn();
  syncFlags();
  renderRest();
  renderHist();
  renderAna();
}, 60000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    ensureDayBoundary();
    syncShift();
  } else {
    saveCockpitState();
    window.CockpitStorage.save(state);
  }
});
window.addEventListener('pagehide', () => {
  saveCockpitState();
  window.CockpitStorage.save(state);
});
})();
