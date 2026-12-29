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

  function emptyData() {
    return {
      version: VERSION,
      trips: [],
      returnHighways: [],
      breaks: [],
      shifts: []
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

    return {
      version: VERSION,
      trips: Array.isArray(data.trips) ? data.trips : [],
      returnHighways: Array.isArray(data.returnHighways) ? data.returnHighways : [],
      breaks: Array.isArray(data.breaks)
        ? data.breaks
        : Array.isArray(data.rests)
          ? data.rests
          : [],
      shifts: normalizeShifts(legacyShifts)
    };
  }

  function save(data) {
    const value = {
      version: VERSION,
      trips: Array.isArray(data?.trips) ? data.trips : [],
      returnHighways: Array.isArray(data?.returnHighways) ? data.returnHighways : [],
      breaks: Array.isArray(data?.breaks)
        ? data.breaks
        : Array.isArray(data?.rests)
          ? data.rests
          : [],
      shifts: normalizeShifts(data?.shifts)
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

  window.CockpitStorage = Object.freeze({
    load,
    save,
    loadShifts,
    saveShifts
  });
})();
