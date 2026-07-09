(() => {
  'use strict';
  const EARLY = 5;
  const LATE = 10;
  const WARMUP = 5;
  const DAY = 1440;
  const $ = (id) => document.getElementById(id);

  function cleanTime(value) {
    return String(value ?? '').trim().replace(/\s+/g, '');
  }

  function parseClock(value) {
    const raw = cleanTime(value);
    if (!raw) throw new Error('Enter a CTOT time.');
    let hours;
    let minutes;
    const colon = raw.match(/^(\d{1,2}):(\d{2})$/);
    if (colon) {
      hours = Number(colon[1]);
      minutes = Number(colon[2]);
    } else if (/^\d{3,4}$/.test(raw)) {
      const padded = raw.padStart(4, '0');
      hours = Number(padded.slice(0, 2));
      minutes = Number(padded.slice(2, 4));
    } else {
      throw new Error('CTOT must be in 24-hour format, like 1430 or 14:30.');
    }
    if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
      throw new Error('CTOT must be a valid 24-hour time.');
    }
    return hours * 60 + minutes;
  }

  function parseTaxi(value) {
    const raw = String(value ?? '').trim();
    if (!raw) throw new Error('Enter taxi time in minutes.');
    const minutes = Number(raw);
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 240) {
      throw new Error('Taxi time must be a whole number from 0 to 240 minutes.');
    }
    return minutes;
  }

  function wrap(minutes) {
    return ((minutes % DAY) + DAY) % DAY;
  }

  function format(minutes) {
    const total = wrap(Math.round(minutes));
    const h = Math.floor(total / 60);
    const m = total % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  }

  function calculate(ctotValue, taxiValue) {
    const ctot = parseClock(ctotValue);
    const taxi = parseTaxi(taxiValue);
    return {
      earliestPushback: ctot - EARLY - taxi,
      latestPushback: ctot + LATE - taxi,
      latestEngineStart: ctot + LATE - WARMUP,
    };
  }

  function setStatus(text, mode = '') {
    const status = $('status');
    status.textContent = text;
    status.className = 'status' + (mode ? ' ' + mode : '');
  }

  function render() {
    try {
      const result = calculate($('ctot').value, $('taxi').value);
      $('earliestPushback').textContent = format(result.earliestPushback);
      $('latestPushback').textContent = format(result.latestPushback);
      $('latestEngineStart').textContent = format(result.latestEngineStart);
      $('engineCard').classList.toggle('hidden', !$('singleEngine').checked);
      setStatus('Calculated successfully.', 'ok');
      return true;
    } catch (error) {
      setStatus(error.message || 'Check the inputs.', 'error');
      return false;
    }
  }

  function setNowAsCtot() {
    const now = new Date();
    $('ctot').value = String(now.getHours()).padStart(2, '0') + String(now.getMinutes()).padStart(2, '0');
    if ($('taxi').value) render();
  }

  function updateClock() {
    const now = new Date();
    $('clock').textContent = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  }

  function persist() {
    localStorage.setItem('ctot-pushback:taxi', $('taxi').value);
    localStorage.setItem('ctot-pushback:singleEngine', $('singleEngine').checked ? '1' : '0');
  }

  function restore() {
    $('taxi').value = localStorage.getItem('ctot-pushback:taxi') || '';
    $('singleEngine').checked = localStorage.getItem('ctot-pushback:singleEngine') === '1';
    $('engineCard').classList.toggle('hidden', !$('singleEngine').checked);
  }

  function runTests() {
    const cases = [
      ['1430', 18, '14:07', '14:22', '14:35'],
      ['14:30', 18, '14:07', '14:22', '14:35'],
      ['0003', 10, '23:48', '00:03', '00:08'],
      ['930', 5, '09:20', '09:35', '09:35'],
      ['23:58', 20, '23:33', '23:48', '00:03'],
    ];
    for (const [ctot, taxi, ep, lp, es] of cases) {
      const r = calculate(ctot, taxi);
      const actual = [format(r.earliestPushback), format(r.latestPushback), format(r.latestEngineStart)].join('|');
      const expected = [ep, lp, es].join('|');
      if (actual !== expected) throw new Error(`Test failed ${ctot}/${taxi}: ${actual} expected ${expected}`);
    }
    return true;
  }

  function init() {
    restore();
    updateClock();
    setInterval(updateClock, 1000 * 15);
    $('calculateBtn').addEventListener('click', () => { render(); persist(); });
    $('nowBtn').addEventListener('click', () => { setNowAsCtot(); persist(); });
    $('ctot').addEventListener('input', () => { if ($('taxi').value) render(); });
    $('taxi').addEventListener('input', () => { persist(); if ($('ctot').value) render(); });
    $('singleEngine').addEventListener('change', () => { persist(); $('engineCard').classList.toggle('hidden', !$('singleEngine').checked); if ($('ctot').value && $('taxi').value) render(); });
    try {
      runTests();
      setStatus('App ready. Built-in tests passed.', 'ok');
    } catch (error) {
      setStatus('Internal test failed: ' + error.message, 'error');
    }
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./service-worker.js').catch(() => {});
    }
    window.CTOTPushbackApp = { parseClock, parseTaxi, format, calculate, runTests, render };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
