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
      status,
      reconciliationStatus
    };
  }

  function normalizeShifts(value) {
    if (!Array.isArray(value)) return [];
    return value.map(normalizeShift).filter(Boolean);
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
        note: typeof item.note === 'string' ? item.note : ''
      }));
  }

  function emptyData() {
    return {
      version: VERSION,
      trips: [],
      returnHighways: [],
      breaks: [],
      shifts: [],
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

    const legacyShifts = Array.isArray(data.shifts)
      ? data.shifts
      : Array.isArray(data.shiftLogs)
        ? data.shiftLogs
        : [];
    const shifts = normalizeShifts(legacyShifts);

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
      cockpitStates: normalizeCockpitStates(data.cockpitStates)
    };
  }

  function save(data) {
    const shifts = normalizeShifts(data?.shifts);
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
