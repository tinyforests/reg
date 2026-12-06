/* Public lookup snapshots: calendar dates and vegetation classes only. */
(function (root) {
  'use strict';

  function validDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    var date = new Date(value + 'T12:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }

  function dateLabel(value) {
    return validDate(value) ? new Date(value + 'T12:00:00Z').toLocaleDateString('en-AU', {
      timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric'
    }) : 'Unknown date';
  }

  function escapeHTML(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) {
      return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c];
    });
  }

  function summarise(rows) {
    var evcs = new Map(), months = new Map(), dates = [];
    rows.forEach(function (row) {
      var key = JSON.stringify([String(row.evc_code), row.evc_name]);
      if (!evcs.has(key)) evcs.set(key, {evc_code: row.evc_code, evc_name: row.evc_name, count: 0});
      evcs.get(key).count++;
      var month = row.date.slice(0, 7);
      months.set(month, (months.get(month) || 0) + 1);
      dates.push(row.date);
    });
    dates.sort();
    return {
      total: rows.length,
      date_from: dates[0] || '',
      date_to: dates[dates.length - 1] || '',
      by_evc: Array.from(evcs.values()).sort(function (a, b) {
        return b.count - a.count || String(a.evc_code).localeCompare(String(b.evc_code)) || a.evc_name.localeCompare(b.evc_name);
      }),
      by_month: Array.from(months, function (pair) { return {month: pair[0], count: pair[1]}; })
        .sort(function (a, b) { return a.month.localeCompare(b.month); })
    };
  }

  function normalise(data) {
    if (!data || !Array.isArray(data.lookups)) throw new Error('The lookup snapshot is not available.');
    var rows = data.lookups.map(function (row) {
      if (!row || !validDate(row.date) ||
          !['number', 'string'].includes(typeof row.evc_code) ||
          (typeof row.evc_code === 'number' && !Number.isFinite(row.evc_code)) ||
          typeof row.evc_name !== 'string') throw new Error('The lookup snapshot could not be read.');
      // Do not pass through additional fields, even if an export accidentally contains them.
      return {date: row.date, evc_code: row.evc_code, evc_name: row.evc_name};
    });
    rows.sort(function (a, b) { return a.date.localeCompare(b.date); });
    return Object.assign({generated: validDate(data.generated) ? data.generated : '', lookups: rows}, summarise(rows));
  }

  async function load(options) {
    var controller = new AbortController();
    var signal = options && options.signal || controller.signal;
    var timer = setTimeout(function () { controller.abort(); }, 20000);
    try {
      var response = await fetch('/data/evc-demand.json', {cache: 'no-store', signal: signal});
      if (!response.ok) throw new Error('The lookup snapshot is unavailable.');
      return normalise(await response.json());
    } finally { clearTimeout(timer); }
  }

  var api = {load: load, normalise: normalise, summarise: summarise, dateLabel: dateLabel, escapeHTML: escapeHTML};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EVCDemand = api;
})(typeof window !== 'undefined' ? window : globalThis);
