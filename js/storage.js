(() => {
  'use strict';

  const STORAGE_KEY = 'taxi-cockpit';
  const VERSION = 1;

  function emptyData() {
    return {
      version: VERSION,
      trips: [],
      returnHighways: [],
      breaks: []
    };
  }

  function load() {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === null) return emptyData();

    const data = JSON.parse(stored);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return emptyData();
    }

    return {
      version: VERSION,
      trips: Array.isArray(data.trips) ? data.trips : [],
      returnHighways: Array.isArray(data.returnHighways) ? data.returnHighways : [],
      breaks: Array.isArray(data.breaks)
        ? data.breaks
        : Array.isArray(data.rests)
          ? data.rests
          : []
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
          : []
    };

    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  }

  window.CockpitStorage = Object.freeze({ load, save });
})();
