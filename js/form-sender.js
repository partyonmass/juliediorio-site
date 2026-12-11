/* =====================================================================
   FORM RESPONSES — PASTE YOUR WEB APP URL HERE (ONCE, FOR EVERY FORM)

   Paste the Google Apps Script web app URL between the quotes below.
   It starts with https://script.google.com/macros/s/ and ends in /exec

   While it is empty, the forms work exactly as before: families see the
   "copy your details and email them to me" box.
   ===================================================================== */
var FORM_RESPONSES_URL = 'https://script.google.com/macros/s/AKfycbzEqZSfn8-p2IhoXLd9StyRxI1EG_1s3ORk3Wtwh6y0RSM39xgRhvZOI6LDQeRD7RCtaw/exec';
/* ===================================================================== */


/*
 * Sends one form submission to the Google Sheet.
 *   formName – the tab it goes into, e.g. "Holiday Zoom Lessons"
 *   fields   – { "Column heading": value, ... }
 * Resolves true if the sheet confirmed it was saved, false otherwise.
 */
function sendToSheet(formName, fields) {
  if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(FORM_RESPONSES_URL)) {
    return notSent();
  }
  var body = { formName: formName };
  Object.keys(fields).forEach(function (k) { body[k] = fields[k]; });
  var trap = document.getElementById('website');
  if (trap && trap.value) body.website = trap.value;

  var controller = typeof AbortController === 'function' ? new AbortController() : null;
  var timer = controller ? setTimeout(function () { controller.abort(); }, 20000) : null;

  // text/plain keeps this a "simple" request, so it works from a static
  // site and from inside an iframe without any extra server setup.
  return fetch(FORM_RESPONSES_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(body),
    signal: controller ? controller.signal : undefined
  })
    .then(function (r) { return r.json(); })
    .then(function (res) { return !!(res && res.ok === true); })
    .catch(function () { return false; })
    .then(function (ok) {
      if (timer) clearTimeout(timer);
      tellPage(ok ? 'sent' : 'failed');
      return ok;
    });
}

function notSent() {
  tellPage('failed');
  return Promise.resolve(false);
}

/* "7:00–9:15 AM", or "11:30 AM–12:15 PM" when it crosses noon. */
function formRangeText(startMins, endMins) {
  function f(m) {
    var h = Math.floor(m / 60), mm = m % 60, h12 = h % 12 || 12;
    return { t: h12 + ':' + String(mm).padStart(2, '0'), p: h >= 12 ? 'PM' : 'AM' };
  }
  var a = f(startMins), b = f(endMins);
  return a.p === b.p ? a.t + '–' + b.t + ' ' + b.p : a.t + ' ' + a.p + '–' + b.t + ' ' + b.p;
}

/* Lets the page around an embedded form know how sending went, so it can
   show the "email Julie" envelope only when the automatic send failed. */
function tellPage(status) {
  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ jdmForm: status }, window.location.origin);
    }
  } catch (e) {}
  // The form swaps in its thank-you or copy box right after this.
  setTimeout(function () { if (window.jdmFormResize) window.jdmFormResize(); }, 50);
}

/* Inside an embedded form: keep reporting the form's height, so the page
   around it can size the frame to fit with no inner scrollbar. */
(function () {
  if (window.parent === window || typeof ResizeObserver !== 'function') return;
  var last = 0, observer = null;
  function report() {
    // Measure the form's own content: the page itself is stretched to the
    // frame, so its height alone would never shrink.
    var el = document.querySelector('.wrap') || document.body;
    var h = Math.ceil(el.getBoundingClientRect().bottom + window.scrollY + 8);
    if (h !== last) {
      last = h;
      try { window.parent.postMessage({ jdmFormHeight: h }, window.location.origin); } catch (e) {}
    }
  }
  function soon() { setTimeout(report, 60); setTimeout(report, 600); }
  window.jdmFormResize = soon;
  document.addEventListener('DOMContentLoaded', function () {
    observer = new ResizeObserver(report);
    observer.observe(document.querySelector('.wrap') || document.body);
    report();
  });
  // Belt and braces: re-measure after anything the family taps or types.
  document.addEventListener('click', soon, true);
  document.addEventListener('input', soon, true);
  window.addEventListener('load', report);
  // The page around the form may finish loading after the form does, so it
  // asks for the height again once it is ready.
  window.addEventListener('message', function (e) {
    if (e.origin === window.location.origin && e.data && e.data.jdmFormPing) { last = 0; report(); }
  });
})();

/* On the page that holds the form: size the frame, and reveal the email
   envelope only when the automatic send failed. */
window.addEventListener('message', function (e) {
  if (e.origin !== window.location.origin || !e.data) return;
  if (e.data.jdmFormHeight) {
    Array.prototype.forEach.call(document.querySelectorAll('iframe.embed-form'), function (f) {
      if (f.contentWindow === e.source) f.style.height = e.data.jdmFormHeight + 'px';
    });
  }
  if (e.data.jdmForm) {
    var env = document.querySelector('.email-button');
    if (env) env.hidden = e.data.jdmForm !== 'failed';
  }
});

(function () {
  function ping(f) {
    try { f.contentWindow.postMessage({ jdmFormPing: 1 }, window.location.origin); } catch (e) {}
  }
  Array.prototype.forEach.call(document.querySelectorAll('iframe.embed-form'), function (f) {
    ping(f);
    f.addEventListener('load', function () { ping(f); });
  });
})();
