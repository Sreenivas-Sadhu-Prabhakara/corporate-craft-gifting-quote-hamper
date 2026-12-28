/* Corporate Craft Gifting Quote & Hamper Builder: pure logic. No DOM, no network.
 * Money is integer minor units (paise / centavos). Rates and discounts are integer basis points (18% = 1800).
 * Every rounding is half-up to the minor unit, done once per invoice line.
 * The quote, order sheet and invoice LAYOUTS are built here and nowhere else (buildQuote / buildOrderSheet / buildInvoice).
 * Loaded by the page as window.Hamper and by node tests via require(). */
(function (root) {
  "use strict";
  var RULES = (typeof module === "object" && module.exports) ? require("./rules.js") : root.HamperRules;

  /* ---------- numbers ---------- */

  // A comma is accepted only as a well-formed thousands separator: Indian (1,00,000) or international (100,000).
  var PLAIN = /^\d+(\.\d+)?$/;
  var INTL = /^\d{1,3}(,\d{3})+(\.\d+)?$/;
  var INDIAN = /^\d{1,2}(,\d{2})*,\d{3}(\.\d+)?$/;

  function said(s) { return "“" + String(s == null ? "" : s).trim() + "”"; }

  function cleanNumber(s) {
    var t = String(s == null ? "" : s).trim();
    if (t === "") return { ok: false, err: "blank" };
    if (/^-/.test(t)) return { ok: false, err: said(s) + " is negative" };
    if (!(PLAIN.test(t) || INTL.test(t) || INDIAN.test(t))) {
      return { ok: false, err: said(s) + " is not a number this tool can read (a comma is allowed only as a thousands separator, e.g. 1,00,000 or 100,000; use a dot for decimals)" };
    }
    return { ok: true, v: t.replace(/,/g, "") };
  }

  // "₹1,234.50", "Rs 45", "P 12.25", "₱99" -> minor units. More than 2 decimals is refused, never rounded away.
  function parseMoney(s) {
    var t = String(s == null ? "" : s).trim().replace(/^(₹|rs\.?|inr|₱|php|p)\s*/i, "");
    var c = cleanNumber(t);
    if (!c.ok) return c.err === "blank" ? c : { ok: false, err: c.err.replace(said(t), said(s)) };
    var parts = c.v.split(".");
    if (parts[1] && parts[1].length > 2) return { ok: false, err: said(s) + " has more than 2 decimal places" };
    var v = Number(parts[0]) * 100 + Number(((parts[1] || "") + "00").slice(0, 2));
    if (!Number.isSafeInteger(v) || v > 1e13) return { ok: false, err: said(s) + " is too large" };
    return { ok: true, v: v };
  }

  function parseWhole(s, min) {
    var c = cleanNumber(s);
    if (!c.ok) return c;
    if (/\./.test(c.v)) return { ok: false, err: said(s) + " is not a whole number" };
    var v = Number(c.v);
    if (!Number.isSafeInteger(v) || v > 1e7) return { ok: false, err: said(s) + " is too large" };
    if (min !== undefined && v < min) return { ok: false, err: said(s) + " must be at least " + min };
    return { ok: true, v: v };
  }

  // "18", "2.5", "18%" -> basis points. At most 2 decimals; below `below` (exclusive) when given.
  function parsePercent(s, below) {
    var t = String(s == null ? "" : s).trim().replace(/\s*%$/, "");
    var c = cleanNumber(t);
    if (!c.ok) return c.err === "blank" ? c : { ok: false, err: c.err.replace(said(t), said(s)) };
    var parts = c.v.split(".");
    if (parts[1] && parts[1].length > 2) return { ok: false, err: said(s) + " has more than 2 decimal places" };
    var bp = Number(parts[0]) * 100 + Number(((parts[1] || "") + "00").slice(0, 2));
    if (bp > 10000) return { ok: false, err: said(s) + " is more than 100%" };
    if (below !== undefined && bp >= below) return { ok: false, err: said(s) + " must be below " + below / 100 + "%" };
    return { ok: true, v: bp };
  }

  // round(a * b / d), half-up, exact for any size (BigInt). a, b, d are non-negative integers.
  function mulDivHalfUp(a, b, d) {
    var n = BigInt(a) * BigInt(b), D = BigInt(d);
    return Number((n * 2n + D) / (2n * D));
  }

  var SYM = { INR: "₹", PHP: "₱" };
  var GROUP = { INR: new Intl.NumberFormat("en-IN"), PHP: new Intl.NumberFormat("en-PH") };
  // Built from integers, so the printed paise are exactly the stored paise.
  function money(v, cur) {
    if (v == null || !Number.isFinite(v)) return "—";
    var neg = v < 0, a = Math.abs(v);
    return (neg ? "−" : "") + SYM[cur] + GROUP[cur].format(Math.floor(a / 100)) + "." + String(a % 100).padStart(2, "0");
  }
  function pct(bp) { return (bp / 100).toFixed(2).replace(/\.?0+$/, "") + "%"; }

  /* ---------- text ---------- */

  // "Asha Rao", "asha  rao.", "ASHA-RAO" all match: case, spaces and punctuation removed (trap 20).
  function norm(s) { return String(s == null ? "" : s).toLowerCase().replace(/[^a-z0-9\u0900-\u097f]/g, ""); }

  var B36 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  // GSTIN: 2-digit state code, PAN (5 letters, 4 digits, 1 letter), entity number, Z, check character.
  function gstin(s) {
    var t = String(s == null ? "" : s).trim().toUpperCase();
    if (t === "") return { ok: false, err: "blank" };
    if (!/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(t)) return { ok: false, err: said(s) + " is not in GSTIN form (15 characters: state code, PAN, entity number, Z, check character)" };
    var sum = 0;
    for (var i = 0; i < 14; i++) {
      var p = B36.indexOf(t[i]) * (i % 2 ? 2 : 1);
      sum += Math.floor(p / 36) + (p % 36);
    }
    if (B36[(36 - (sum % 36)) % 36] !== t[14]) return { ok: false, err: said(s) + ": the last (check) character does not match the other 14, so one character is probably mistyped" };
    return { ok: true, v: t, state: t.slice(0, 2) };
  }

  function isoOk(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
    if (!m) return false;
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
  }
  function addDays(iso, n) { var d = new Date(iso + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function todayIso(now) { var d = now || new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }

  /* ---------- catalog ---------- */

  var KINDS = { product: "Product", packaging: "Packaging", branding: "Branding", card: "Greeting card" };

  // Raw catalog row (strings, as typed) -> parsed values. rate is null when left blank.
  function parseItem(it) {
    var errs = [], v = { code: String(it.code || "").trim(), name: String(it.name || "").trim(), kind: it.kind, hsn: String(it.hsn || "").trim() };
    if (!v.code) errs.push("code is blank");
    if (!v.name) errs.push("name is blank");
    if (!KINDS[v.kind]) errs.push("type is not chosen");
    if (v.hsn && !/^\d{4}(\d{2})?(\d{2})?$/.test(v.hsn)) errs.push("HSN " + said(v.hsn) + " should be 4, 6 or 8 digits");
    var p = parseMoney(it.price);
    if (p.ok) v.price = p.v; else errs.push("price " + (p.err === "blank" ? "is blank" : p.err));
    var c = parseMoney(it.cost);
    if (c.ok) v.cost = c.v; else if (c.err === "blank") v.cost = null; else errs.push("cost " + c.err);
    var r = parsePercent(it.rate);
    if (r.ok) v.rate = r.v; else if (r.err === "blank") v.rate = null; else errs.push("GST rate " + r.err);
    return errs.length ? { ok: false, errs: errs } : { ok: true, v: v };
  }

  function checkCatalog(catalog) {
    var out = [], seen = {};
    (catalog || []).forEach(function (it) {
      var p = parseItem(it), k = norm(it.code);
      if (k && seen[k]) { p = { ok: false, errs: (p.errs || []).concat(["code " + said(it.code) + " is already used by " + said(seen[k]) + " (codes are compared without case, spaces or punctuation)"]) }; }
      if (k && !seen[k]) seen[k] = it.code;
      out.push({ id: it.id, ok: p.ok, v: p.v, errs: p.errs || [] });
    });
    return out;
  }

  // The values a hamper line keeps from the catalog when it is added: later catalog edits do not reach it silently.
  function snapOf(it) { var p = parseItem(it); return p.ok ? p.v : null; }

  var SNAP_FIELDS = ["code", "name", "kind", "hsn", "price", "cost", "rate"];
  function sameSnap(a, b) { return SNAP_FIELDS.every(function (f) { return a[f] === b[f]; }); }

  /* ---------- delivery addresses ---------- */

  // One recipient per line, columns separated by TAB (a spreadsheet paste) or "|":
  //   recipient | address | state or province | hampers | delivery charge
  function parseAddresses(text) {
    var rows = [], errors = [], lines = String(text || "").split(/\r?\n/), headerDone = false;
    lines.forEach(function (raw, i) {
      var n = i + 1, line = raw.replace(/[ \r]+$/, ""); // keep trailing TABs: a blank last cell is still a column
      if (!line.trim() || /^\s*#/.test(line)) return;
      var sep = line.indexOf("\t") >= 0 ? "\t" : (line.indexOf("|") >= 0 ? "|" : null);
      if (!sep) { errors.push("Row " + n + ": no TAB or | between columns. Paste from a spreadsheet, or separate the 5 columns with |"); return; }
      var c = line.split(sep).map(function (x) { return x.trim(); });
      while (c.length > 5 && c[c.length - 1] === "") c.pop();
      if (!headerDone) {
        headerDone = true;
        if (c.length >= 4 && /hamper|qty|quantity|pcs/i.test(c[3]) && !parseWhole(c[3]).ok) return; // header row
      }
      if (c.length !== 5) { errors.push("Row " + n + ": " + c.length + " column(s), expected 5 (recipient, address, state/province, hampers, delivery charge)"); return; }
      var e = [], q = parseWhole(c[3], 1), ch = parseMoney(c[4]);
      if (!c[0]) e.push("recipient is blank");
      if (!c[1]) e.push("address is blank");
      if (!c[2]) e.push("state / province is blank");
      if (!q.ok) e.push("hampers " + (q.err === "blank" ? "is blank" : q.err));
      if (!ch.ok) e.push("delivery charge " + (ch.err === "blank" ? "is blank (write 0 if delivery is free)" : ch.err));
      if (e.length) { errors.push("Row " + n + ": " + e.join("; ")); return; }
      rows.push({ row: n, recipient: c[0], address: c[1], region: c[2], qty: q.v, charge: ch.v });
    });
    var byPerson = {}, byPlace = {}, dupes = [], shared = [];
    rows.forEach(function (r) {
      var kp = norm(r.recipient) + "|" + norm(r.address) + "|" + norm(r.region), ka = norm(r.address) + "|" + norm(r.region);
      if (byPerson[kp]) dupes.push("Rows " + byPerson[kp].row + " and " + r.row + " are the same recipient at the same address (" + byPerson[kp].recipient + " / " + r.recipient + "). Merge them into one row, or make them differ, so no one gets sent twice.");
      else byPerson[kp] = r;
      (byPlace[ka] = byPlace[ka] || []).push(r);
    });
    Object.keys(byPlace).forEach(function (k) {
      var g = byPlace[k];
      if (g.length > 1) shared.push("Rows " + g.map(function (r) { return r.row; }).join(", ") + " go to the same address (" + g[0].address + "), " + g.length + " separate parcels. Check that is intended.");
    });
    var qty = 0, charge = 0;
    rows.forEach(function (r) { qty += r.qty; charge += r.charge; });
    return { rows: rows, errors: errors, dupes: dupes, shared: shared, qty: qty, charge: charge };
  }

  /* ---------- tiers ---------- */

  // Tier = { min hampers, discount % } on the per-hamper price. The tier with the highest min <= order qty applies.
  function parseTiers(tiers) {
    var out = [], errors = [], seen = {};
    (tiers || []).forEach(function (t, i) {
      var m = parseWhole(t.min, 1), d = parsePercent(t.pct, 10000), n = "Tier " + (i + 1) + ": ";
      if (!m.ok) errors.push(n + "from-quantity " + (m.err === "blank" ? "is blank" : m.err));
      if (!d.ok) errors.push(n + "discount " + (d.err === "blank" ? "is blank (write 0 for none)" : d.err));
      if (m.ok && seen[m.v]) errors.push(n + "two tiers both start at " + m.v + " hampers");
      if (m.ok && d.ok && !seen[m.v]) { seen[m.v] = 1; out.push({ min: m.v, bp: d.v }); }
    });
    out.sort(function (a, b) { return a.min - b.min; });
    var warnings = [];
    for (var i = 1; i < out.length; i++) if (out[i].bp < out[i - 1].bp) warnings.push("The tier from " + out[i].min + " hampers gives less discount (" + pct(out[i].bp) + ") than the tier from " + out[i - 1].min + " (" + pct(out[i - 1].bp) + "). A bigger order would pay more per hamper.");
    return { tiers: out, errors: errors, warnings: warnings };
  }

  function tierFor(tiers, qty) {
    var t = null;
    tiers.forEach(function (x) { if (x.min <= qty) t = x; });
    return t;
  }


  /* ---------- the whole quote ---------- */

  var MODES = { IN: { regular: "GST-registered (regular scheme): GST is added", none: "Not adding GST (not registered, or composition scheme): bill of supply" },
                PH: { vat: "VAT-registered: 12% VAT is added (rate set on this tab)", nonvat: "Not VAT-registered: no VAT is added" } };

  function compute(state) {
    var q = state.quote || {}, seller = state.seller || {}, market = state.market === "PH" ? "PH" : "IN";
    var R = { market: market, cur: market === "IN" ? "INR" : "PHP", mode: MODES[market][seller.regMode] ? seller.regMode : null,
      errors: [], warnings: [], info: [], stale: [], lines: [], doc: [] };
    function err(tab, text) { R.errors.push({ tab: tab, text: text }); }
    if (!R.mode) err("settings", "Choose on the Your business tab whether you add " + (market === "IN" ? "GST" : "VAT") + ".");
    R.taxed = R.mode === "regular" || R.mode === "vat";

    // hamper contents: each line carries a snapshot of the catalog item taken when it was added (trap 24)
    var cat = {};
    checkCatalog(state.catalog).forEach(function (c) { cat[c.id] = c; });
    var unit = 0, cost = 0, costMissing = [];
    (q.lines || []).forEach(function (l) {
      var s = l.snap, n = parseWhole(l.qty, 1);
      if (!s) { err("hamper", "A hamper line has lost its saved item. Remove it and add the item again."); return; }
      if (!n.ok) { err("hamper", "Quantity of " + s.name + " per hamper " + (n.err === "blank" ? "is blank" : n.err) + "."); return; }
      var c = cat[l.sku];
      if (!c) R.info.push({ tab: "hamper", text: s.name + " is no longer in the catalog. This quote keeps the values saved when it was added." });
      else if (c.ok && !sameSnap(c.v, s)) R.stale.push({ id: l.id, name: s.name, diffs: SNAP_FIELDS.filter(function (f) { return c.v[f] !== s[f]; }).map(function (f) { return { field: f, quote: s[f], catalog: c.v[f] }; }) });
      R.lines.push({ id: l.id, snap: s, qty: n.v });
      unit += n.v * s.price;
      if (s.cost == null) costMissing.push(s.name); else cost += n.v * s.cost;
    });
    if (!(q.lines || []).length) err("hamper", "The hamper has no items yet. Add items from the catalog on the Hamper tab.");
    R.unit = unit;

    var Q = parseWhole(q.qty, 1);
    if (!Q.ok) err("hamper", "Number of hampers " + (Q.err === "blank" ? "is blank" : Q.err) + ".");
    R.qty = Q.ok ? Q.v : null;

    var T = parseTiers(q.tiers);
    T.errors.forEach(function (e) { err("hamper", e + "."); });
    T.warnings.forEach(function (w) { R.warnings.push({ tab: "hamper", text: w }); });
    R.tiers = T.tiers;
    // the price table a buyer sees: one row per quantity band, list price below the lowest tier
    R.bands = [];
    var starts = T.tiers.length && T.tiers[0].min === 1 ? T.tiers : [{ min: 1, bp: 0 }].concat(T.tiers);
    starts.forEach(function (t, i) {
      var next = starts[i + 1];
      R.bands.push({ from: t.min, to: next ? next.min - 1 : null, bp: t.bp, net: unit - mulDivHalfUp(unit, t.bp, 10000) });
    });

    if (R.qty && R.lines.length) {
      var t = tierFor(T.tiers, R.qty);
      R.tier = t; R.bp = t ? t.bp : 0;
      R.discount = mulDivHalfUp(unit, R.bp, 10000);
      R.net = unit - R.discount;
      R.hampersTotal = R.net * R.qty;
      if (R.bp > 0 && R.discount === 0) R.warnings.push({ tab: "hamper", text: "The " + pct(R.bp) + " tier discount rounds to " + money(0, R.cur) + " on a hamper of " + money(unit, R.cur) + ", so no discount is given." });
      for (var i = 0; i < T.tiers.length; i++) {
        var x = T.tiers[i];
        if (x.min <= R.qty) continue;
        var at = (unit - mulDivHalfUp(unit, x.bp, 10000)) * x.min;
        if (at <= R.hampersTotal) { R.cliff = { min: x.min, total: at }; break; }
      }
      if (!costMissing.length) {
        R.costPer = cost; R.marginPer = R.net - cost;
        if (R.marginPer <= 0) R.warnings.push({ tab: "hamper", text: "Below cost: after the " + pct(R.bp) + " tier discount a hamper sells at " + money(R.net, R.cur) + " but its items cost " + money(cost, R.cur) + " (margin " + money(R.marginPer, R.cur) + " per hamper)." });
      } else R.costMissing = costMissing;
    }

    // one-time charges (logo setup, die, artwork): never discounted by tier
    R.charges = [];
    (q.charges || []).forEach(function (c, i) {
      var d = String(c.desc || "").trim(), a = parseMoney(c.amount);
      if (!d) err("hamper", "One-time charge " + (i + 1) + ": description is blank.");
      if (!a.ok) err("hamper", "One-time charge " + (i + 1) + ": amount " + (a.err === "blank" ? "is blank" : a.err) + ".");
      if (d && a.ok) R.charges.push({ desc: d, amount: a.v });
    });

    // delivery split: either every hamper has an address, or delivery is left out of the quote (never half-counted)
    R.delivery = { given: false };
    if (String(q.addresses || "").trim()) {
      var A = parseAddresses(q.addresses);
      A.errors.forEach(function (e) { err("delivery", e); });
      A.dupes.forEach(function (e) { err("delivery", e); });
      A.shared.forEach(function (e) { R.info.push({ tab: "delivery", text: e }); });
      if (!A.errors.length && R.qty && A.qty !== R.qty) err("delivery", "The address list holds " + A.qty + " hampers but the order is for " + R.qty + " (" + Math.abs(A.qty - R.qty) + (A.qty < R.qty ? " without an address" : " too many") + "). Fix the list, or change the number of hampers.");
      R.delivery = { given: true, rows: A.rows, qty: A.qty, total: A.charge };
    }

    // tax rate: one rate for the whole hamper supply (mixed supply, highest rate)
    R.rate = 0;
    if (R.mode === "regular") {
      var missing = R.lines.filter(function (l) { return l.snap.rate == null; }).map(function (l) { return l.snap.name; });
      if (missing.length) err("hamper", "GST rate missing for " + missing.join(", ") + ". Add it in the catalog, then press “Use catalog values” on the Hamper tab.");
      else if (R.lines.length) {
        R.rate = Math.max.apply(null, R.lines.map(function (l) { return l.snap.rate; }));
        R.rateFrom = R.lines.filter(function (l) { return l.snap.rate === R.rate; }).map(function (l) { return l.snap; });
        var rates = {};
        R.lines.forEach(function (l) { rates[l.snap.rate] = 1; });
        R.mixed = Object.keys(rates).length > 1;
      }
      var sg = gstin(seller.taxId), pos = String(q.posCode || "").trim();
      R.sellerState = sg.ok ? sg.state : null;
      R.pos = /^\d{2}$/.test(pos) ? pos : null;
      R.split = R.sellerState && R.pos ? (R.sellerState === R.pos ? "intra" : "inter") : null;
      var cg = gstin(q.client && q.client.taxId);
      if (cg.ok && R.pos && cg.state !== R.pos) R.warnings.push({ tab: "quote", text: "Place of supply " + R.pos + " is not the state of the buyer's GSTIN (" + cg.state + "). For goods sent to many people on the buyer's direction it is normally the buyer's principal place of business (IGST Act s.10(1)(b))." });
    } else if (R.mode === "vat") {
      var v = parsePercent(state.vatPercent);
      if (!v.ok) err("settings", "VAT rate " + (v.err === "blank" ? "is blank" : v.err) + ".");
      else R.rate = v.v;
    }

    // Past 2^53 paise a Number drops digits silently; doubled so tax up to 100% stays exact too.
    var most = (R.hampersTotal || 0) + (R.delivery.total || 0) + R.charges.reduce(function (a, c) { return a + c.amount; }, 0);
    if (!Number.isSafeInteger(unit) || !Number.isSafeInteger(cost) || !Number.isSafeInteger(most * 2)) {
      err("hamper", "These amounts are too large to work out exactly. Check the prices, pieces per hamper and number of hampers.");
      R.net = null; // so no inexact total is shown beside the error
    }

    R.ok = R.errors.length === 0;
    if (R.ok) buildLines(R, state);
    R.fingerprint = [market, R.mode, R.lines.map(function (l) { return l.snap.code + "=" + l.snap.rate; }).join(","), R.rate].join("|");
    R.confirmed = !R.taxed || (state.invoice && state.invoice.confirmed) === R.fingerprint;
    return R;
  }

  // invoice/quote lines and their tax, each line rounded half-up once
  function buildLines(R, state) {
    var q = state.quote || {}, inv = state.invoice || {};
    var hsn = String(inv.hsn || "").trim() || ((R.rateFrom || []).filter(function (s) { return s.hsn; })[0] || {}).hsn || "";
    var contents = R.lines.map(function (l) { return l.qty + " × " + l.snap.name; }).join(", ");
    var hname = String(q.hamperName || "").trim() || "Gift hamper";
    var d = [{ desc: hname + " (" + contents + ")" + (R.bp ? "; list " + money(R.unit, R.cur) + " per hamper less " + pct(R.bp) + " tier discount " + money(R.discount, R.cur) : ""), hsn: hsn, qty: R.qty, uom: "hampers", unit: R.net, value: R.hampersTotal }];
    R.charges.forEach(function (c) { d.push({ desc: c.desc + " (one-time, not discounted)", hsn: hsn, qty: 1, unit: c.amount, value: c.amount }); });
    if (R.delivery.given && R.delivery.total > 0) d.push({ desc: "Delivery to " + R.delivery.rows.length + " address(es), see delivery list", hsn: hsn, qty: 1, unit: R.delivery.total, value: R.delivery.total });
    var T = { taxable: 0, cgst: 0, sgst: 0, igst: 0, gst: 0, vat: 0 };
    d.forEach(function (l) {
      T.taxable += l.value;
      if (R.mode === "regular") {
        if (R.split === "intra") { l.cgst = l.sgst = mulDivHalfUp(l.value, R.rate, 20000); T.cgst += l.cgst; T.sgst += l.sgst; l.tax = l.cgst + l.sgst; }
        else if (R.split === "inter") { l.igst = mulDivHalfUp(l.value, R.rate, 10000); T.igst += l.igst; l.tax = l.igst; }
        else { l.tax = mulDivHalfUp(l.value, R.rate, 10000); }
        T.gst += l.tax;
      } else if (R.mode === "vat") { l.tax = mulDivHalfUp(l.value, R.rate, 10000); T.vat += l.tax; }
      else l.tax = 0;
    });
    T.tax = T.gst + T.vat;
    T.total = T.taxable + T.tax;
    R.doc = d; R.totals = T;
  }

  /* ---------- documents: the only place their layout is defined ---------- */

  function qtyText(l) { return String(l.qty) + (l.uom ? " " + l.uom : ""); } // rule 46(i): quantity with its unit

  /* A saved quote (this browser's copy or an opened file) must have the shape the page reads, all the way down,
   * or it is refused before it replaces anything. Returns null when usable, else what is wrong. */
  function stateProblem(s) {
    var obj = function (x) { return !!x && typeof x === "object" && !Array.isArray(x); };
    var amt = function (x) { return Number.isSafeInteger(x) && x >= 0; };
    if (!obj(s) || s.v !== 1) return "not a saved hamper quote";
    if (s.market !== "IN" && s.market !== "PH") return "the market is not India or the Philippines";
    var q = s.quote;
    if (!Array.isArray(s.catalog) || !s.catalog.every(obj)) return "the catalog is damaged";
    if (!obj(q) || !Array.isArray(q.lines) || !Array.isArray(q.tiers) || !Array.isArray(q.charges)) return "the quote is damaged";
    if (!q.tiers.every(obj) || !q.charges.every(obj)) return "a tier or one-time charge is damaged";
    if (q.addresses != null && typeof q.addresses !== "string") return "the address list is not text";
    if ([s.seller, q.client, s.invoice].some(function (x) { return x != null && !obj(x); })) return "the business, buyer or invoice details are damaged";
    var bad = q.lines.findIndex(function (l) {
      if (!obj(l)) return true;
      var n = l.snap;
      if (n == null) return false; // a lost snapshot is reported by compute()
      return !(obj(n) && typeof n.code === "string" && typeof n.name === "string" && KINDS[n.kind] && amt(n.price) &&
        (n.cost == null || amt(n.cost)) && (n.rate == null || amt(n.rate)));
    });
    return bad >= 0 ? "hamper line " + (bad + 1) + " is damaged" : null;
  }

  function party(heading, p, market, extra) {
    var lines = [String(p.name || "").trim(), String(p.address || "").trim()].filter(Boolean);
    var id = String(p.taxId || "").trim().toUpperCase();
    if (id) lines.push((market === "IN" ? "GSTIN " : "TIN ") + id);
    (extra || []).forEach(function (x) { if (x) lines.push(x); });
    if (p.contact && String(p.contact).trim()) lines.push(String(p.contact).trim());
    return { h: heading, lines: lines.length ? lines : ["(not filled in)"] };
  }

  function taxRows(R, strong) {
    var T = R.totals, c = R.cur, rows = [["Taxable value", money(T.taxable, c)]];
    if (R.mode === "regular") {
      if (R.split === "intra") { rows.push(["CGST @ " + pct(R.rate / 2), money(T.cgst, c)], ["SGST / UTGST @ " + pct(R.rate / 2), money(T.sgst, c)]); }
      else if (R.split === "inter") rows.push(["IGST @ " + pct(R.rate), money(T.igst, c)]);
      else rows.push(["GST @ " + pct(R.rate) + " (CGST + SGST or IGST: decided once your GSTIN and the place of supply are filled in)", money(T.gst, c)]);
    } else if (R.mode === "vat") rows.push(["VAT @ " + pct(R.rate), money(T.vat, c)]);
    rows.push([strong, money(T.total, c), true]);
    return rows;
  }

  function taxNotes(R) {
    var n = [];
    if (R.mode === "regular") {
      n.push("Prices are before GST. The hamper and every charge on it are taxed at " + pct(R.rate) + ", the highest rate of any item in it (" + R.rateFrom.map(function (s) { return s.name + " " + pct(s.rate); }).join(", ") + "): a hamper sold for one price is a mixed supply (CGST Act s.2(74), s.8(b)). Setup and delivery charges are part of the value of the supply (s.15(2)(c)).");
    } else if (R.mode === "none") n.push("No GST is added: the seller is not charging GST on this supply (not registered, or composition scheme).");
    else if (R.mode === "vat") n.push("Prices are before VAT. VAT at " + pct(R.rate) + " is added to the hamper and every charge on it.");
    else if (R.mode === "nonvat") n.push("No VAT is added: the seller is not VAT-registered.");
    return n;
  }

  function buildQuote(state, R) {
    var q = state.quote || {}, c = R.cur, date = isoOk(q.date) ? q.date : null, vd = parseWhole(q.validDays, 1);
    var doc = { kind: "quote", title: "Quotation", logo: state.seller && state.seller.logo,
      meta: [["Quote no.", String(q.number || "").trim() || "(no number)"], ["Date", date || "(no date)"], ["Valid until", date && vd.ok ? addDays(date, vd.v) : "(set a date and validity)"]],
      parties: [party("From", state.seller || {}, R.market), party("To", q.client || {}, R.market)], tables: [], totals: [], notes: [] };
    doc.tables.push({ caption: (String(q.hamperName || "").trim() || "Gift hamper") + ": what each hamper holds", cols: [{ label: "Item" }, { label: "Type" }, { label: "Per hamper", num: true }],
      rows: R.lines.map(function (l) { return [l.snap.name, KINDS[l.snap.kind], String(l.qty)]; }) });
    doc.tables.push({ caption: "Price per hamper by order size (before " + (R.market === "IN" ? "GST" : "VAT") + ")", cols: [{ label: "Hampers" }, { label: "Discount", num: true }, { label: "Price per hamper", num: true }],
      rows: R.bands.map(function (b) { return [b.from + (b.to ? "–" + b.to : "+") + (R.tier === undefined ? "" : (b.from <= R.qty && (!b.to || R.qty <= b.to) ? "  (this order)" : "")), b.bp ? pct(b.bp) : "—", money(b.net, c)]; }) });
    doc.tables.push({ caption: "This order", cols: [{ label: "Description" }, { label: "Qty", num: true }, { label: "Rate", num: true }, { label: "Amount", num: true }],
      rows: R.doc.map(function (l) { return [l.desc, qtyText(l), money(l.unit, c), money(l.value, c)]; }) });
    doc.totals = taxRows(R, R.taxed ? "Total including tax" : "Total");
    doc.notes = taxNotes(R);
    doc.notes.push(R.delivery.given ? "Delivery to " + R.delivery.rows.length + " address(es) is included, " + R.qty + " hampers in all." : "Delivery is NOT included: no address list has been given yet.");
    if (R.charges.length) doc.notes.push("One-time charges are not reduced by the quantity discount.");
    if (q.card && String(q.card).trim()) doc.notes.push("Greeting card message: “" + String(q.card).trim() + "”");
    if (R.cliff) doc.notes.push("Ordering " + R.cliff.min + " hampers would cost " + money(R.cliff.total, c) + " before tax, no more than these " + R.qty + " hampers (" + money(R.hampersTotal, c) + ").");
    if (R.taxed) doc.notes.push("Tax shown is worked out from the rates entered; the invoice is final.");
    return doc;
  }

  function buildOrderSheet(state, R) {
    var q = state.quote || {}, doc = { kind: "order", title: "Order sheet", logo: state.seller && state.seller.logo,
      meta: [["Quote no.", String(q.number || "").trim() || "(no number)"], ["Buyer", String((q.client || {}).name || "").trim() || "(not filled in)"], ["Hampers", String(R.qty)]],
      parties: [], tables: [], totals: [], notes: [] };
    doc.tables.push({ caption: "Pack list: totals to make or buy for " + R.qty + " hampers", cols: [{ label: "Code" }, { label: "Item" }, { label: "Type" }, { label: "Per hamper", num: true }, { label: "Total", num: true }],
      rows: R.lines.map(function (l) { return [l.snap.code, l.snap.name, KINDS[l.snap.kind], String(l.qty), String(l.qty * R.qty)]; }) });
    if (R.delivery.given) {
      doc.tables.push({ caption: "Deliveries (" + R.delivery.rows.length + " addresses, " + R.delivery.qty + " hampers)", cols: [{ label: "Row" }, { label: "Recipient" }, { label: "Address" }, { label: "State / province" }, { label: "Hampers", num: true }, { label: "Charge", num: true }],
        rows: R.delivery.rows.map(function (r) { return [String(r.row), r.recipient, r.address, r.region, String(r.qty), money(r.charge, R.cur)]; }) });
    } else doc.notes.push("No address list yet: deliveries are not planned.");
    if (q.card && String(q.card).trim()) doc.notes.push("Greeting card message: “" + String(q.card).trim() + "”");
    return doc;
  }

  // Readiness of the invoice: every reason it is still a draft, in words.
  function invoiceBlocks(state, R) {
    var b = [], q = state.quote || {}, inv = state.invoice || {}, s = state.seller || {}, cl = q.client || {}, IN = R.market === "IN";
    R.errors.forEach(function (e) { b.push(e.text); });
    if (!String(s.name || "").trim() || !String(s.address || "").trim()) b.push("Your business name and address are needed (Your business tab).");
    if (!String(cl.name || "").trim() || !String(cl.address || "").trim()) b.push("The buyer's name and address are needed (Quote tab).");
    if (!R.delivery.given) b.push("Add the delivery address list (Delivery tab): the invoice lists where the goods go" + (IN ? " (rule 46(o))." : "."));
    if (IN) {
      var no = String(inv.number || "").trim();
      if (!no) b.push("Invoice number is blank.");
      else if (!/^[A-Za-z0-9\/-]{1,16}$/.test(no)) b.push("Invoice number " + said(no) + " must be at most 16 letters, digits, - or / (rule 46(b)).");
      var noHsn = R.doc.filter(function (l) { return !/^\d{4}(\d{2})?(\d{2})?$/.test(l.hsn); });
      if (R.ok && noHsn.length) b.push("HSN code is missing or not 4, 6 or 8 digits on " + noHsn.length + " line(s) (rule 46(g)). Add it to the catalog item that sets the rate, or type it above.");
      if (R.mode === "regular") {
        var sg = gstin(s.taxId);
        if (!sg.ok) b.push("Your GSTIN: " + (sg.err === "blank" ? "blank (Your business tab)." : sg.err + "."));
        if (!R.pos) b.push("Place of supply: enter the 2-digit state code (Quote tab).");
        if (!String(q.posName || "").trim()) b.push("Place of supply: enter the state name (Quote tab).");
        var cg = gstin(cl.taxId);
        if (!cg.ok && cg.err !== "blank") b.push("Buyer's GSTIN: " + cg.err + ".");
      }
    } else {
      if (!String(inv.number || "").trim()) b.push("Enter the serial number printed on the BIR-authorised invoice you will write this on.");
      if (!String(s.taxId || "").trim()) b.push("Your TIN is blank (Your business tab).");
    }
    if (!isoOk(inv.date)) b.push("Invoice date is not set.");
    if (R.taxed && !R.confirmed) b.push("Confirm the tax rate below. Any change to a rate, the market or the tax mode asks for this again.");
    return b;
  }

  function buildInvoice(state, R) {
    var q = state.quote || {}, inv = state.invoice || {}, IN = R.market === "IN", c = R.cur;
    var title = IN ? (R.mode === "regular" ? "Tax invoice" : "Bill of supply") : (R.mode === "vat" ? "VAT sales invoice: details to copy" : "Non-VAT sales invoice: details to copy");
    var blocks = invoiceBlocks(state, R);
    var doc = { kind: "invoice", title: title, logo: state.seller && state.seller.logo, blocks: blocks,
      stamp: blocks.length ? "DRAFT: not for issue (" + blocks.length + " point(s) open)" : null,
      layoutNote: IN ? "This is this tool's own working layout. It carries the particulars of CGST Rules rule 46 as read on " + RULES.checked + "; check it against the current rules before you issue it."
        : "This page is NOT a BIR invoice. Copy these figures onto your BIR-authorised sales invoice (ATP-printed booklet, or a BIR-registered system); RR 7-2024 lists what it must show.",
      meta: [[IN ? "Invoice no." : "Invoice serial no.", String(inv.number || "").trim() || "(blank)"], ["Date", isoOk(inv.date) ? inv.date : "(not set)"], ["Quote ref.", String(q.number || "").trim() || "(none)"]],
      parties: [], tables: [], totals: [], notes: [] };
    if (IN) {
      doc.meta.push(["Place of supply", (String(q.posName || "").trim() || "(state name)") + " (" + (R.pos || "code") + ")"]);
      if (R.mode === "regular") doc.meta.push(["Tax payable on reverse charge", "No"]);
    }
    var cg = gstin((q.client || {}).taxId);
    doc.parties = [party("Supplier", state.seller || {}, R.market, IN && R.sellerState ? ["State code " + R.sellerState] : []),
      party(IN ? "Recipient (bill to)" : "Buyer", q.client || {}, R.market, IN && R.mode === "regular" && cg.err === "blank" ? ["Unregistered"] : [])];
    var cols = [{ label: "#" }, { label: "Description" }, { label: IN ? "HSN" : "" }, { label: "Qty", num: true }, { label: "Unit price", num: true }, { label: IN ? "Taxable value" : "Amount", num: true }];
    if (R.taxed) cols.push({ label: (IN ? "GST " : "VAT ") + pct(R.rate), num: true });
    if (!IN) cols.splice(2, 1);
    doc.tables.push({ caption: "Goods supplied", cols: cols, rows: R.doc.map(function (l, i) {
      var row = [String(i + 1), l.desc].concat(IN ? [l.hsn || "(HSN)"] : []).concat([qtyText(l), money(l.unit, c), money(l.value, c)]);
      if (R.taxed) row.push(money(l.tax, c));
      return row;
    }) });
    doc.totals = taxRows(R, R.taxed ? "Invoice total" : "Total");
    doc.annex = [];
    if (R.delivery.given) doc.annex.push({ caption: "Delivery addresses" + (IN ? " (rule 46(o))" : ""), cols: [{ label: "Recipient" }, { label: "Address" }, { label: "State / province" }, { label: "Hampers", num: true }],
      rows: R.delivery.rows.map(function (r) { return [r.recipient, r.address, r.region, String(r.qty)]; }) });
    doc.notes = taxNotes(R);
    if (IN && R.mode === "regular") doc.notes.push("Place of supply is the buyer's state, not each delivery address (IGST Act s.10(1)(b), (ca)). CGST + SGST/UTGST when it matches your GSTIN's state, IGST when it does not.");
    if (IN) doc.notes.push("Not done by this tool: e-invoice (IRN and QR code) where your turnover requires it, and e-way bills. Check the current thresholds.");
    doc.sign = IN ? "Signature of the supplier or authorised representative" : null;
    return doc;
  }

  var API = { RULES: RULES, MODES: MODES, KINDS: KINDS, cleanNumber: cleanNumber, parseMoney: parseMoney, parseWhole: parseWhole, parsePercent: parsePercent,
    mulDivHalfUp: mulDivHalfUp, money: money, pct: pct, norm: norm, gstin: gstin, isoOk: isoOk, addDays: addDays, todayIso: todayIso,
    parseItem: parseItem, snapOf: snapOf, checkCatalog: checkCatalog, sameSnap: sameSnap, parseAddresses: parseAddresses, parseTiers: parseTiers, tierFor: tierFor,
    compute: compute, stateProblem: stateProblem, buildQuote: buildQuote, buildOrderSheet: buildOrderSheet, buildInvoice: buildInvoice, invoiceBlocks: invoiceBlocks };
  if (typeof module === "object" && module.exports) module.exports = API; else root.Hamper = API;
})(this);
