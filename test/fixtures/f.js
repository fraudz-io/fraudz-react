/*!
 * Fraudz tag - https://fraudz.io
 * <script async src="https://fraudz.io/f.js" data-site="SITE_ID"></script>
 *
 * Optional attributes on the script tag:
 *   data-endpoint="https://..."   collector URL (default: the tag's own origin + /api/c)
 *   data-consent="required"       collect nothing until Fraudz.consent(true)
 *   data-auto-forms="off"         do not score form submissions automatically
 */
(function (window, document) {
  "use strict";

  if (window.Fraudz && window.Fraudz.loaded) return;

  var script =
    document.currentScript ||
    document.querySelector("script[data-site][src*='f.js']");
  if (!script) return;

  var SITE = script.getAttribute("data-site");
  if (!SITE) return;

  var ENDPOINT = script.getAttribute("data-endpoint") || defaultEndpoint(script.src);
  var NEEDS_CONSENT = script.getAttribute("data-consent") === "required";
  var AUTO_FORMS = script.getAttribute("data-auto-forms") !== "off";
  var SESSION_IDLE_MS = 30 * 60 * 1000;
  var BEAT_MS = 30 * 1000;

  var pageStart = now();
  var started = false;
  var consented = !NEEDS_CONSENT;
  var decision = "allow";
  var listeners = [];
  var sid, vid, deviceHash;
  var dirty = false;

  // Behaviour counters. Only counts and timings are collected, never what was typed.
  var beh = { pm: 0, clicks: 0, keys: 0, scrolls: 0, touches: 0, pasted: 0, fields: 0, t_first: null };
  var touchedFields = [];
  var pastedFields = [];
  var formStart = null;

  function now() {
    return new Date().getTime();
  }

  function defaultEndpoint(src) {
    // The API lives under /api on the same origin that serves the tag (fraudz.io in production).
    try {
      return new URL(src).origin + "/api/c";
    } catch (e) {
      return "https://fraudz.io/api/c";
    }
  }

  function randomId(prefix) {
    var bytes = new Uint8Array(12);
    (window.crypto || window.msCrypto).getRandomValues(bytes);
    var s = "";
    for (var i = 0; i < bytes.length; i++) s += ("0" + bytes[i].toString(16)).slice(-2);
    return prefix + s;
  }

  // ------------------------------------------------------------ storage

  function readCookie(name) {
    var m = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
    return m ? decodeURIComponent(m[1]) : null;
  }

  function writeCookie(name, value, days) {
    var exp = new Date(now() + days * 864e5).toUTCString();
    var secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = name + "=" + encodeURIComponent(value) + "; expires=" + exp + "; path=/; SameSite=Lax" + secure;
  }

  function store(kind) {
    try {
      var s = window[kind];
      var k = "__fz_test";
      s.setItem(k, k);
      s.removeItem(k);
      return s;
    } catch (e) {
      return null;
    }
  }

  var local = store("localStorage");
  var session = store("sessionStorage");

  function visitorId() {
    var id = readCookie("_fz_vid") || (local && local.getItem("_fz_vid"));
    if (!id || !/^[A-Za-z0-9_-]{8,40}$/.test(id)) id = randomId("v_");
    writeCookie("_fz_vid", id, 365);
    if (local) local.setItem("_fz_vid", id);
    return id;
  }

  function sessionId() {
    var raw = session && session.getItem("_fz_sid");
    var parts = raw ? raw.split("|") : [];
    var fresh = parts.length === 2 && now() - parseInt(parts[1], 10) < SESSION_IDLE_MS;
    var id = fresh ? parts[0] : randomId("s_");
    touchSession(id);
    return { id: id, isNew: !fresh };
  }

  function touchSession(id) {
    if (session) session.setItem("_fz_sid", id + "|" + now());
  }

  // ------------------------------------------------------------ signals

  function hash(str) {
    // cyrb53, two seeds -> 128-bit hex. Not cryptographic; used to group devices.
    function h(s, seed) {
      var h1 = 0xdeadbeef ^ seed, h2 = 0x41c6ce57 ^ seed;
      for (var i = 0, ch; i < s.length; i++) {
        ch = s.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
      }
      h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
      h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
      return ("00000000" + (h2 >>> 0).toString(16)).slice(-8) + ("00000000" + (h1 >>> 0).toString(16)).slice(-8);
    }
    return h(str, 1) + h(str, 7);
  }

  function webgl() {
    try {
      var c = document.createElement("canvas");
      var gl = c.getContext("webgl") || c.getContext("experimental-webgl");
      if (!gl) return "";
      var ext = gl.getExtension("WEBGL_debug_renderer_info");
      var vendor = ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
      var renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
      return String(vendor) + " | " + String(renderer);
    } catch (e) {
      return "";
    }
  }

  function canvasPrint() {
    try {
      var c = document.createElement("canvas");
      c.width = 220;
      c.height = 30;
      var ctx = c.getContext("2d");
      ctx.textBaseline = "top";
      ctx.font = "14px 'Arial'";
      ctx.fillStyle = "#f60";
      ctx.fillRect(100, 1, 62, 20);
      ctx.fillStyle = "#069";
      ctx.fillText("Fraudz,😃 tag <canvas>", 2, 15);
      ctx.fillStyle = "rgba(102, 204, 0, 0.7)";
      ctx.fillText("Fraudz,😃 tag <canvas>", 4, 17);
      return c.toDataURL();
    } catch (e) {
      return "";
    }
  }

  function clientSignals() {
    var nav = window.navigator || {};
    var tz = "";
    try {
      tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    } catch (e) {}
    var langs = nav.languages ? Array.prototype.slice.call(nav.languages, 0, 5) : nav.language ? [nav.language] : [];
    return {
      wd: nav.webdriver === true,
      langs: langs,
      tz: tz,
      scr: [screen.width || 0, screen.height || 0],
      win: [window.outerWidth || 0, window.outerHeight || 0],
      plat: nav.platform || "",
      gl: webgl(),
      chr: typeof window.chrome === "object",
      hc: nav.hardwareConcurrency || null,
      dm: nav.deviceMemory || null,
      tp: nav.maxTouchPoints || 0,
      cd: screen.colorDepth || null,
      pl: nav.plugins ? nav.plugins.length : null,
      ck: nav.cookieEnabled !== false
    };
  }

  function browserSignature(c) {
    return hash(
      [canvasPrint(), c.gl, c.scr.join("x"), c.cd, c.hc, c.dm, c.tz, c.langs.join(","), c.plat, c.tp].join("~")
    ).slice(0, 32);
  }

  // ------------------------------------------------------------ transport

  function send(kind, extra, useBeacon) {
    var body = {
      s: SITE,
      k: kind,
      sid: sid,
      vid: vid,
      dh: deviceHash,
      u: location.href,
      r: document.referrer || "",
      c: kind === "init" ? clientSignals() : {},
      b: behaviour()
    };
    if (extra) body.e = extra;
    var payload = JSON.stringify(body);
    dirty = false;
    touchSession(sid);

    if (useBeacon && navigator.sendBeacon) {
      try {
        if (navigator.sendBeacon(ENDPOINT, new Blob([payload], { type: "text/plain" }))) return;
      } catch (e) {}
    }
    if (window.fetch) {
      window
        .fetch(ENDPOINT, { method: "POST", body: payload, keepalive: true, headers: { "Content-Type": "text/plain" } })
        .then(function (r) {
          return r.ok ? r.json() : null;
        })
        .then(function (res) {
          if (res && res.action) setDecision(res.action);
        })
        ["catch"](function () {});
    }
  }

  function setDecision(action) {
    decision = action;
    for (var i = 0; i < listeners.length; i++) {
      try {
        listeners[i](action);
      } catch (e) {}
    }
    try {
      window.dispatchEvent(new CustomEvent("fraudz:decision", { detail: { action: action } }));
    } catch (e) {}
  }

  function behaviour() {
    var b = {};
    for (var k in beh) if (beh.hasOwnProperty(k)) b[k] = beh[k];
    b.fields = touchedFields.length;
    b.pasted = pastedFields.length;
    b.dwell = now() - pageStart;
    return b;
  }

  // ------------------------------------------------------------ listeners

  function onActivity(kind) {
    return function () {
      beh[kind]++;
      if (beh.t_first === null) beh.t_first = now() - pageStart;
      dirty = true;
    };
  }

  function fieldOf(target) {
    var tag = target && target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" ? target : null;
  }

  function fieldKey(el) {
    return el.name || el.id || el.type || "field";
  }

  function remember(list, el) {
    var key = fieldKey(el);
    if (list.indexOf(key) < 0) list.push(key);
  }

  function attachListeners() {
    var opts = { passive: true, capture: true };
    var pm = onActivity("pm");
    var lastMove = 0;
    document.addEventListener(
      "mousemove",
      function () {
        // Sample moves so the counter reflects movement, not event rate.
        var t = now();
        if (t - lastMove > 100) {
          lastMove = t;
          pm();
        }
      },
      opts
    );
    document.addEventListener("click", onActivity("clicks"), opts);
    document.addEventListener("keydown", onActivity("keys"), opts);
    document.addEventListener("touchstart", onActivity("touches"), opts);
    var lastScroll = 0;
    var scroll = onActivity("scrolls");
    window.addEventListener(
      "scroll",
      function () {
        var t = now();
        if (t - lastScroll > 250) {
          lastScroll = t;
          scroll();
        }
      },
      opts
    );
    document.addEventListener(
      "focusin",
      function (e) {
        var el = fieldOf(e.target);
        if (!el) return;
        if (formStart === null) formStart = now();
        remember(touchedFields, el);
      },
      opts
    );
    document.addEventListener(
      "paste",
      function (e) {
        var el = fieldOf(e.target);
        if (el) remember(pastedFields, el);
      },
      opts
    );
    if (AUTO_FORMS) document.addEventListener("submit", onSubmit, true);

    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden" && dirty) send("beat", null, true);
    });
    window.addEventListener("pagehide", function () {
      if (dirty) send("beat", null, true);
    });
    setInterval(function () {
      if (dirty && document.visibilityState !== "hidden") send("beat", null, false);
    }, BEAT_MS);
  }

  // ------------------------------------------------------------ forms

  function formContact(form) {
    var email = null, phone = null;
    var els = form.elements || [];
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (!el || !el.value || el.type === "password" || el.type === "hidden") continue;
      var hint = ((el.type || "") + " " + (el.name || "") + " " + (el.id || "") + " " + (el.autocomplete || "")).toLowerCase();
      if (!email && (el.type === "email" || /e-?mail/.test(hint)) && /@/.test(el.value)) email = el.value;
      else if (!phone && (el.type === "tel" || /phone|mobile|tel\b/.test(hint))) phone = el.value;
    }
    return { email: email, phone: phone };
  }

  function onSubmit(e) {
    var form = e.target;
    if (!form || form.getAttribute("data-fraudz") === "off") return;
    var contact = formContact(form);
    if (!contact.email && !contact.phone) return;
    var props = {};
    if (contact.email) props.email = contact.email;
    if (contact.phone) props.phone = contact.phone;
    beh.filled = filledFields(form);
    conversion(form.getAttribute("data-fraudz-event") || "lead", props, true);
  }

  function filledFields(form) {
    // Fields filled by script never receive focus, so count filled inputs too.
    var n = 0;
    var els = form.elements || [];
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el && el.value && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && !/^(hidden|submit|button|checkbox|radio)$/.test(el.type)) n++;
    }
    return n;
  }

  function conversion(type, props, useBeacon) {
    beh.t_submit = now() - (formStart || pageStart);
    send("ev", { t: type, p: props || {} }, useBeacon);
  }

  // ------------------------------------------------------------ start

  function start() {
    if (started || !consented) return;
    started = true;
    vid = visitorId();
    var s = sessionId();
    sid = s.id;
    var c = clientSignals();
    deviceHash = browserSignature(c);
    attachListeners();
    if (s.isNew) send("init", null, false);
    else send("ev", { t: "pageview", p: {} }, false);
    flushQueue();
  }

  var queued = [];

  function flushQueue() {
    while (queued.length) {
      var args = queued.shift();
      api.track.apply(api, args);
    }
  }

  var api = {
    loaded: true,
    /** Fraudz.track("lead", {email, phone}) | ("signup", {...}) | ("purchase", {order_id, amount}) | any custom name */
    track: function (type, props) {
      if (!started) {
        queued.push([type, props]);
        return;
      }
      type = String(type || "").toLowerCase();
      if (type === "lead" || type === "signup") conversion(type, props, false);
      else send("ev", { t: type, p: props || {} }, false);
    },
    /** Pass the session id to your backend and call POST /v1/check/lead with it. */
    sessionId: function () {
      return sid || null;
    },
    visitorId: function () {
      return vid || null;
    },
    decision: function () {
      return decision;
    },
    onDecision: function (cb) {
      if (typeof cb === "function") listeners.push(cb);
    },
    consent: function (granted) {
      consented = !!granted;
      if (consented) start();
    }
  };

  // Calls made before the tag loaded, via the optional stub:
  // window.Fraudz = window.Fraudz || { q: [], track: function () { this.q.push(arguments); } };
  var pre = window.Fraudz && window.Fraudz.q;
  window.Fraudz = api;
  if (pre && pre.length) for (var i = 0; i < pre.length; i++) queued.push(Array.prototype.slice.call(pre[i]));

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})(window, document);
