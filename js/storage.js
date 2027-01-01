(() => {
  'use strict';

  const STORAGE_KEY = 'taxi-cockpit';
  const VERSION = 1;
  const SHIFT_STATUSES = ['active', 'closed', 'needs_review'];
  const RECONCILIATION_STATUSES = ['unchecked', 'matched', 'mismatch'];

  function normalizeShift(shift) {
    if (!shift || typeof shift !== 'object' || Array.isArray(shift)) return null;

    const startedAt = shift.startedAt ?? shift.startAt ?? null;
    const endedAt = shift.endedAt ?? shift.endAt ?? null;
    const shiftDate = shift.shiftDate ?? shift.date ?? null;
    const status = SHIFT_STATUSES.includes(shift.status)
      ? shift.status
      : endedAt === null
        ? 'active'
        : 'closed';
    const reconciliationStatus = RECONCILIATION_STATUSES.includes(shift.reconciliationStatus)
      ? shift.reconciliationStatus
      : 'unchecked';

    return {
      id: Object.prototype.hasOwnProperty.call(shift, 'id') ? shift.id : null,
      startedAt,
      endedAt,
      endAt: endedAt,
      status,
      reconciliationStatus,
      shiftDate,
      date: shiftDate
    };
  }

  function normalizeShifts(value) {
    if (!Array.isArray(value)) return [];
    return value.map(normalizeShift).filter(Boolean);
  }

  function normalizeShiftLogs(value) {
    if (!Array.isArray(value)) return [];
    return value
      .filter(item => item && typeof item === 'object' && !Array.isArray(item))
      .map(item => {
        const shift = normalizeShift(item);
        if (!shift) return null;
        return {
          ...item,
          id: shift.id,
          startedAt: shift.startedAt,
          endedAt: shift.endedAt,
          status: shift.status,
          reconciliationStatus: shift.reconciliationStatus,
          startAt: shift.startedAt,
          endAt: shift.endedAt,
          trips: Array.isArray(item.trips) ? item.trips : [],
          returnHighways: Array.isArray(item.returnHighways) ? item.returnHighways : [],
          breaks: Array.isArray(item.breaks) ? item.breaks : []
        };
      })
      .filter(Boolean);
  }

  function normalizeTrip(trip, defaultShiftId) {
    if (!trip || typeof trip !== 'object' || Array.isArray(trip)) return null;

    const recordedAt = trip.recordedAt ?? trip.at ?? null;
    const fare = trip.fare ?? trip.amount ?? 0;
    const dispatchType = trip.dispatchType ?? trip.kind ?? null;
    const isRain = trip.isRain ?? trip.rain ?? false;

    return {
      shiftId: trip.shiftId ?? defaultShiftId ?? null,
      id: Object.prototype.hasOwnProperty.call(trip, 'id') ? trip.id : null,
      type: 'fare',
      recordedAt,
      fare,
      dispatchType,
      isRain,
      isAirport: trip.isAirport ?? false,
      pickup: null,
      dropoff: null,
      at: recordedAt,
      amount: fare,
      kind: dispatchType,
      rain: isRain
    };
  }

  function normalizeTrips(value, shifts) {
    if (!Array.isArray(value)) return [];
    const activeShiftId = shifts.find(shift => shift.status === 'active')?.id ?? null;
    return value.map(trip => normalizeTrip(trip, activeShiftId)).filter(Boolean);
  }

  function normalizeBreaks(value, shifts) {
    if (!Array.isArray(value)) return [];
    const activeShiftId = shifts.find(shift => shift.status === 'active')?.id
      ?? shifts[0]?.id
      ?? null;

    return value
      .filter(item => item && typeof item === 'object' && !Array.isArray(item))
      .map((item, index) => {
        const parsedMinutes = Number(item.minutes ?? item.mins ?? 0);
        const minutes = Number.isFinite(parsedMinutes) ? parsedMinutes : 0;
        const endedAt = item.endedAt ?? item.endAt ?? item.at ?? null;
        const shiftId = item.shiftId ?? activeShiftId;

        return {
          shiftId,
          id: item.id ?? `${shiftId ?? 'unassigned'}-${index}`,
          startedAt: item.startedAt ?? item.startAt ?? null,
          endedAt,
          minutes,
          isTarget: minutes >= 11,
          at: item.at ?? endedAt,
          mins: minutes
        };
      });
  }

  function normalizeCockpitStates(value) {
    if (!Array.isArray(value)) return [];
    return value
      .filter(item => item && typeof item === 'object' && !Array.isArray(item))
      .map(item => ({
        shiftId: item.shiftId ?? null,
        currentMode: item.currentMode ?? null,
        lastUpdatedAt: item.lastUpdatedAt ?? null,
        note: typeof item.note === 'string' ? item.note : '',
        screenState: item.screenState && typeof item.screenState === 'object'
          && !Array.isArray(item.screenState)
          ? item.screenState
          : null
      }));
  }

  function normalizeDraftText(value) {
    return typeof value === 'string' ? value : '';
  }

  function emptyData() {
    return {
      version: VERSION,
      trips: [],
      returnHighways: [],
      breaks: [],
      shifts: [],
      shiftLogs: [],
      shiftActive: false,
      shiftStartAt: null,
      shiftEndAt: null,
      shiftDate: null,
      draftDate: null,
      draftInitializedAt: null,
      exportPending: false,
      lastExportAt: null,
      lastDataAt: null,
      rideMemo: '',
      bizMemo: '',
      restStart: null,
      cockpitStates: []
    };
  }

  function load() {
    let data = null;
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored !== null) data = JSON.parse(stored);
    } catch (_) {
      data = null;
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) return emptyData();

    const existingShiftLogs = normalizeShiftLogs(data.shiftLogs);
    const derivedShiftLogs = normalizeShiftLogs(
      normalizeShifts(Array.isArray(data.shifts) ? data.shifts : [])
        .filter(shift => shift.status === 'closed')
    );
    const shiftLogs = [
      ...existingShiftLogs,
      ...derivedShiftLogs.filter(derived =>
        !existingShiftLogs.some(existing => existing.id === derived.id))
    ];
    const closedLogShifts = shiftLogs
      .filter(shift => shift.status === 'closed')
      .map(shift => normalizeShift(shift))
      .filter(Boolean);
    const shifts = normalizeShifts([
      ...(Array.isArray(data.shifts) ? data.shifts : []),
      ...closedLogShifts
    ].filter((shift, index, all) => {
      if (!shift || typeof shift !== 'object') return false;
      const id = shift.id;
      if (id === null || id === undefined) return true;
      return all.findIndex(item => item && item.id === id) === index;
    }));
    const activeShift = shifts.find(shift => shift.status === 'active') ?? null;
    const latestClosedShift = shifts.find(shift => shift.status === 'closed')
      ?? closedLogShifts[0]
      ?? null;
    const shiftActive = typeof data.shiftActive === 'boolean'
      ? data.shiftActive
      : activeShift !== null;

    return {
      version: VERSION,
      trips: normalizeTrips(data.trips, shifts),
      returnHighways: Array.isArray(data.returnHighways) ? data.returnHighways : [],
      breaks: normalizeBreaks(Array.isArray(data.breaks)
        ? data.breaks
        : Array.isArray(data.rests)
          ? data.rests
          : [], shifts),
      shifts,
      shiftLogs,
      shiftActive,
      shiftStartAt: data.shiftStartAt ?? activeShift?.startedAt ?? null,
      shiftEndAt: data.shiftEndAt ?? latestClosedShift?.endedAt ?? null,
      shiftDate: typeof data.shiftDate === 'string'
        ? data.shiftDate
        : activeShift?.shiftDate ?? null,
      draftDate: typeof data.draftDate === 'string' ? data.draftDate : null,
      draftInitializedAt: typeof data.draftInitializedAt === 'string'
        ? data.draftInitializedAt
        : null,
      exportPending: data.exportPending === true,
      lastExportAt: typeof data.lastExportAt === 'string' ? data.lastExportAt : null,
      lastDataAt: typeof data.lastDataAt === 'string' ? data.lastDataAt : null,
      rideMemo: normalizeDraftText(data.rideMemo),
      bizMemo: normalizeDraftText(data.bizMemo),
      restStart: Number.isFinite(data.restStart) ? data.restStart : null,
      cockpitStates: normalizeCockpitStates(data.cockpitStates)
    };
  }

  function save(data) {
    const shifts = normalizeShifts(data?.shifts);
    const shiftLogs = normalizeShiftLogs(data?.shiftLogs);
    const cockpitStates = Object.prototype.hasOwnProperty.call(data ?? {}, 'cockpitStates')
      ? normalizeCockpitStates(data.cockpitStates)
      : load().cockpitStates;
    const value = {
      version: VERSION,
      trips: normalizeTrips(data?.trips, shifts),
      returnHighways: Array.isArray(data?.returnHighways) ? data.returnHighways : [],
      breaks: normalizeBreaks(Array.isArray(data?.breaks)
        ? data.breaks
        : Array.isArray(data?.rests)
          ? data.rests
          : [], shifts),
      shifts,
      shiftLogs,
      shiftActive: data?.shiftActive === true,
      shiftStartAt: data?.shiftStartAt ?? null,
      shiftEndAt: data?.shiftEndAt ?? null,
      shiftDate: typeof data?.shiftDate === 'string' ? data.shiftDate : null,
      draftDate: typeof data?.draftDate === 'string' ? data.draftDate : null,
      draftInitializedAt: typeof data?.draftInitializedAt === 'string'
        ? data.draftInitializedAt
        : null,
      exportPending: data?.exportPending === true,
      lastExportAt: typeof data?.lastExportAt === 'string' ? data.lastExportAt : null,
      lastDataAt: typeof data?.lastDataAt === 'string' ? data.lastDataAt : null,
      rideMemo: normalizeDraftText(data?.rideMemo),
      bizMemo: normalizeDraftText(data?.bizMemo),
      restStart: Number.isFinite(data?.restStart) ? data.restStart : null,
      cockpitStates
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  }

  function loadShifts() {
    return load().shifts;
  }

  function saveShifts(shifts) {
    const data = load();
    data.shifts = normalizeShifts(shifts);
    save(data);
  }

  function loadCockpitStates() {
    return load().cockpitStates;
  }

  function saveCockpitStates(states) {
    const data = load();
    data.cockpitStates = normalizeCockpitStates(states);
    save(data);
  }

  window.CockpitStorage = Object.freeze({
    load,
    save,
    loadShifts,
    saveShifts,
    loadCockpitStates,
    saveCockpitStates
  });
})();
