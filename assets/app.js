/* Corporate gift hamper quote builder: page wiring. All arithmetic and every document layout is in hamper.js;
 * this file reads inputs, saves to localStorage and draws. */
(function () {
  "use strict";
  var H = window.Hamper, RULES = window.HamperRules, EX = window.HamperExample, KEY = "omsme-corporate-craft-gifting-quote-hamper-v1";
  var $ = function (id) { return document.getElementById(id); };
  var TABS = { settings: "Your business", catalog: "Catalog", hamper: "Hamper & pricing", delivery: "Delivery", quote: "Quote", invoice: "Invoice" };

  function newQuote() {
    return { number: "", date: H.todayIso(), validDays: "", client: { name: "", address: "", taxId: "" }, posName: "", posCode: "",
      hamperName: "", card: "", qty: "", lines: [], tiers: [], charges: [], addresses: "" };
  }
  function newInvoice() { return { number: "", date: "", hsn: "", confirmed: "" }; }
  function blank() {
    return { v: 1, market: "IN", vatPercent: RULES.phVat.percent, nextId: 1, example: false,
      seller: { name: "", address: "", taxId: "", regMode: "", contact: "", logo: "" }, catalog: [], quote: newQuote(), invoice: newInvoice() };
  }
  // A loaded object must have the full shape; anything else is refused, never half-used.
  function normalise(s) {
    if (!s || typeof s !== "object" || s.v !== 1 || !Array.isArray(s.catalog) || !s.quote || typeof s.quote !== "object" ||
        !Array.isArray(s.quote.lines) || !Array.isArray(s.quote.tiers) || !Array.isArray(s.quote.charges)) throw new Error("not a saved hamper quote");
    var b = blank();
    var out = Object.assign(b, s);
    out.seller = Object.assign(blank().seller, s.seller || {});
    out.quote = Object.assign(newQuote(), s.quote);
    out.quote.client = Object.assign({ name: "", address: "", taxId: "" }, s.quote.client || {});
    out.invoice = Object.assign(newInvoice(), s.invoice || {});
    return out;
  }

  var state = blank(), broken = null, tab = "business", editingId = null, saveErr = "", R = null;

  /* ---------- storage: an unreadable save is never overwritten silently ---------- */
  function load() {
    var raw;
    try { raw = localStorage.getItem(KEY); } catch (e) { return; }
    if (raw === null) return;
    try { state = normalise(JSON.parse(raw)); } catch (e) { broken = raw; }
  }
  function save() {
    if (broken !== null) return;
    try { localStorage.setItem(KEY, JSON.stringify(state)); saveErr = ""; }
    catch (e) { saveErr = "Could not save in this browser (" + e.name + "). A reload brings back the last data that did save, not this. Save to a file before closing" + (state.seller.logo ? "; a smaller logo may help." : "."); }
  }

  /* ---------- tiny DOM helpers ---------- */
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else if (v !== false && v !== null && v !== undefined) el.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c !== null && c !== undefined && c !== false) el.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return el;
  }
  function fill(el, kids) { el.textContent = ""; (kids || []).forEach(function (k) { if (k) el.appendChild(k); }); }
  function getPath(o, p) { return p.split(".").reduce(function (a, k) { return a == null ? "" : a[k]; }, o); }
  function setPath(o, p, v) { var ks = p.split("."), last = ks.pop(); ks.reduce(function (a, k) { return a[k]; }, o)[last] = v; }
  var m = function (v) { return H.money(v, R ? R.cur : (state.market === "PH" ? "PHP" : "INR")); };
  function list(items, cls) { return items.length ? h("ul", { class: cls || "" }, items.map(function (t) { return h("li", { text: t }); })) : null; }
  function note(cls, head, items) { return items.length ? h("div", { class: "note " + cls }, [head ? h("strong", { text: head }) : null, list(items)]) : null; }
  function errLines(tabs) { return R.errors.filter(function (e) { return !tabs || tabs.indexOf(e.tab) >= 0; }).map(function (e) { return (tabs && tabs.length === 1 ? "" : "[" + TABS[e.tab] + "] ") + e.text; }); }
  function msgs(arr, t) { return arr.filter(function (e) { return !t || e.tab === t; }).map(function (e) { return e.text; }); }

  function table(cols, rows, cls) {
    return h("div", { class: "tablewrap", tabindex: "0", role: "region", "aria-label": "Table" }, [h("table", { class: "breakdown stack " + (cls || "") }, [
      h("thead", {}, [h("tr", {}, cols.map(function (c) { return h("th", { class: c.num ? "num" : "", scope: "col", text: c.label }); }))]),
      h("tbody", {}, rows.map(function (r) {
        return h("tr", { class: r.cls || "" }, (r.cells || r).map(function (v, i) {
          return h("td", { class: cols[i].num ? "num" : "", "data-label": cols[i].label }, [v]);
        }));
      }))])]);
  }

  /* ---------- documents (layout comes from hamper.js; this only paints it) ---------- */
  function renderDoc(doc) {
    var kids = [h("div", { class: "dhead" }, [h("div", {}, [h("h2", { text: doc.title }), doc.stamp ? h("div", { class: "stamp", text: doc.stamp }) : null]),
      doc.logo ? h("img", { class: "logo", src: doc.logo, alt: "Logo of " + (state.seller.name || "the seller") }) : null])];
    if (doc.layoutNote) kids.push(h("p", { class: "layout", text: doc.layoutNote }));
    kids.push(h("dl", { class: "meta" }, doc.meta.map(function (kv) { return h("div", {}, [h("dt", { text: kv[0] }), h("dd", { text: kv[1] })]); })));
    if (doc.parties.length) kids.push(h("div", { class: "parties" }, doc.parties.map(function (p) {
      return h("div", {}, [h("h3", { text: p.h })].concat(p.lines.map(function (l) { return h("p", { text: l }); })));
    })));
    function tables(ts) {
      (ts || []).forEach(function (t) {
        kids.push(h("h3", { class: "cap", text: t.caption }));
        kids.push(t.rows.length ? table(t.cols, t.rows) : h("p", { class: "empty", text: "Nothing here yet." }));
      });
    }
    tables(doc.tables);
    if (doc.totals.length) kids.push(h("table", { class: "totals" }, [h("tbody", {}, doc.totals.map(function (r) {
      return h("tr", { class: r[2] ? "total" : "" }, [h("td", { text: r[0] }), h("td", { class: "num", text: r[1] })]);
    }))]));
    tables(doc.annex);
    if (doc.notes.length) kids.push(list(doc.notes, "dnotes"));
    if (doc.sign) kids.push(h("div", { class: "sign" }, [h("span", { text: doc.sign })]));
    kids.push(h("div", { class: "btnrow noprint" }, [h("button", { class: "btn primary", type: "button", text: "Print / Save PDF", onclick: function () { update(); window.print(); } })]));
    return h("article", { class: "doc" }, kids);
  }

  /* ---------- drawing ---------- */
  var drawnMarket = null;
  function drawBusiness() {
    var IN = state.market === "IN";
    document.querySelectorAll("[data-market]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-market") === state.market ? "true" : "false"); });
    if (drawnMarket !== state.market) {
      drawnMarket = state.market;
      var modes = H.MODES[state.market];
      fill($("regMode"), [h("option", { value: "", text: "Choose…" })].concat(Object.keys(modes).map(function (k) { return h("option", { value: k, text: modes[k] }); })));
    }
    $("regMode").value = H.MODES[state.market][state.seller.regMode] ? state.seller.regMode : "";
    $("vat-field").hidden = !(state.market === "PH" && state.seller.regMode === "vat");
    $("vat-cite").textContent = "Default " + RULES.phVat.percent + "%: " + RULES.phVat.cite + ". Checked " + RULES.checked + ".";
    $("s-tax-lbl").textContent = IN ? "GSTIN" : "TIN (with branch code)";
    $("c-tax-lbl").firstChild.textContent = IN ? "Buyer's GSTIN " : "Buyer's TIN ";
    document.querySelectorAll(".gst-only").forEach(function (e) { e.hidden = !IN; });
    document.querySelectorAll(".gst-reg").forEach(function (e) { e.hidden = !(IN && state.seller.regMode === "regular"); });
    document.querySelectorAll(".cursym-h").forEach(function (e) { e.textContent = IN ? "₹" : "₱"; });
    var g = H.gstin(state.seller.taxId);
    $("s-tax-err").textContent = IN && !g.ok && g.err !== "blank" ? g.err : "";
    $("logo-status").textContent = state.seller.logo ? "A logo is set." : "No logo.";
    $("pos-cite").textContent = RULES.cites.pos.text;
    $("inv-series-note").textContent = IN ? "Take the number from your own invoice series: this tool does not keep one. " + RULES.cites.rule46.text.split(". ").slice(1, 2).join("") + "."
      : "Write the serial number of the BIR-authorised invoice you will copy these figures onto.";
    $("i-number-lbl").textContent = IN ? "Invoice number" : "Serial no. of your BIR invoice";
  }

  function drawCatalog() {
    var checked = H.checkCatalog(state.catalog), bad = [];
    checked.forEach(function (c, i) { if (!c.ok) bad.push((state.catalog[i].code || "Item " + (i + 1)) + ": " + c.errs.join("; ")); });
    fill($("cat-errors"), bad.length ? [h("strong", { text: "These items cannot be added to a hamper until fixed (Edit):" }), list(bad)] : []);
    if (!state.catalog.length) { fill($("cat-list"), [h("p", { class: "empty", text: "No items yet. Add your products, packaging, branding and cards above." })]); return; }
    var IN = state.market === "IN";
    var cols = [{ label: "Code" }, { label: "Name" }, { label: "Type" }, { label: "Price", num: true }, { label: "Cost", num: true }].concat(IN ? [{ label: "GST", num: true }, { label: "HSN" }] : []).concat([{ label: "Actions" }]);
    fill($("cat-list"), [table(cols, state.catalog.map(function (it, i) {
      var c = checked[i], v = c.v || {};
      return [it.code, it.name, H.KINDS[it.kind] || "?", c.ok ? m(v.price) : it.price, c.ok && v.cost != null ? m(v.cost) : (it.cost || "—")]
        .concat(IN ? [c.ok && v.rate != null ? H.pct(v.rate) : (it.rate || "not set"), it.hsn || "—"] : [])
        .concat([h("span", {}, [h("button", { class: "btn ghost small", type: "button", text: "Edit", "aria-label": "Edit " + it.name, onclick: function () { editItem(it.id); } }), " ",
          h("button", { class: "btn ghost small danger", type: "button", text: "Delete", "aria-label": "Delete " + it.name, onclick: function () { deleteItem(it.id); } })])]);
    }))]);
  }

  function drawHamper() {
    var checked = H.checkCatalog(state.catalog);
    var cur = $("h-add").value;
    fill($("h-add"), [h("option", { value: "", text: state.catalog.length ? "Choose an item…" : "Add items on the Catalog tab first" })].concat(
      checked.filter(function (c) { return c.ok; }).map(function (c) { return h("option", { value: c.id, text: c.v.code + " · " + c.v.name + " · " + m(c.v.price) }); })));
    $("h-add").value = cur;
    var staleBy = {};
    R.stale.forEach(function (s) { staleBy[s.id] = s; });
    var IN = state.market === "IN";
    if (!state.quote.lines.length) fill($("h-lines"), [h("p", { class: "empty", text: "The hamper is empty." })]);
    else {
      var cols = [{ label: "Item" }, { label: "Pieces per hamper" }, { label: "Price", num: true }].concat(IN ? [{ label: "GST", num: true }] : []).concat([{ label: "Remove" }]);
      fill($("h-lines"), [table(cols, state.quote.lines.map(function (l) {
        var s = l.snap || {}, st = staleBy[l.id];
        var name = h("span", {}, [s.code + " · " + s.name, st ? h("span", { class: "stale" }, ["Catalog changed since added: " + st.diffs.map(function (d) { return d.field + " " + show(d.field, d.quote) + " here, " + show(d.field, d.catalog) + " in catalog"; }).join("; ") + ". ",
          h("button", { class: "btn ghost small", type: "button", text: "Use catalog values", onclick: function () { useCatalog(l.id); } })]) : null]);
        return [name, h("input", { type: "text", class: "small", id: "line-qty-" + l.id, value: l.qty, inputmode: "numeric", "aria-label": "Pieces of " + s.name + " per hamper",
          oninput: function (e) { l.qty = e.target.value; changed(); } }), m(s.price)].concat(IN ? [s.rate == null ? "not set" : H.pct(s.rate)] : [])
          .concat([h("button", { class: "btn ghost small danger", type: "button", text: "Remove", "aria-label": "Remove " + s.name, onclick: function () { removeFrom(state.quote.lines, l); } })]);
      }))]);
    }
    fill($("h-tiers"), state.quote.tiers.length ? state.quote.tiers.map(function (t, i) {
      return h("div", { class: "rowedit" }, [
        h("div", { class: "field" }, [h("label", { for: "tier-min-" + i, text: "From (hampers)" }), h("input", { type: "text", id: "tier-min-" + i, value: t.min, inputmode: "numeric", oninput: function (e) { t.min = e.target.value; changed(); } })]),
        h("div", { class: "field" }, [h("label", { for: "tier-pct-" + i, text: "Discount %" }), h("input", { type: "text", id: "tier-pct-" + i, value: t.pct, inputmode: "decimal", oninput: function (e) { t.pct = e.target.value; changed(); } })]),
        h("button", { class: "btn ghost small danger", type: "button", text: "Remove", "aria-label": "Remove tier " + (i + 1), onclick: function () { removeFrom(state.quote.tiers, t); } })]);
    }) : [h("p", { class: "empty", text: "No tiers: every order pays the list price per hamper." })]);
    fill($("h-charges"), state.quote.charges.length ? state.quote.charges.map(function (c, i) {
      return h("div", { class: "rowedit wide" }, [
        h("div", { class: "field" }, [h("label", { for: "ch-desc-" + i, text: "Description" }), h("input", { type: "text", id: "ch-desc-" + i, value: c.desc, oninput: function (e) { c.desc = e.target.value; changed(); } })]),
        h("div", { class: "field" }, [h("label", { for: "ch-amt-" + i, text: "Amount" }), h("input", { type: "text", id: "ch-amt-" + i, value: c.amount, inputmode: "decimal", oninput: function (e) { c.amount = e.target.value; changed(); } })]),
        h("button", { class: "btn ghost small danger", type: "button", text: "Remove", "aria-label": "Remove charge " + (i + 1), onclick: function () { removeFrom(state.quote.charges, c); } })]);
    }) : [h("p", { class: "empty", text: "No one-time charges." })]);

    var out = [];
    var herr = errLines(["hamper", "settings"]);
    if (R.lines.length) out.push(h("dl", { class: "kv" }, [h("dt", { text: "List price per hamper" }), h("dd", { text: m(R.unit) })]));
    if (R.net != null) {
      out.push(h("div", { class: "k fine", text: "Price per hamper for " + R.qty + (R.bp ? " (" + H.pct(R.bp) + " tier from " + R.tier.min + ")" : " (no tier reached)") }));
      out.push(h("div", { class: "big", text: m(R.net) }));
      out.push(h("dl", { class: "kv" }, [h("dt", { text: "Tier discount per hamper" }), h("dd", { text: m(R.discount) }),
        h("dt", { text: R.qty + " hampers" }), h("dd", { class: "tot", text: m(R.hampersTotal) }),
        R.marginPer != null ? h("dt", { text: "Your margin per hamper (items only)" }) : null, R.marginPer != null ? h("dd", { text: m(R.marginPer) }) : null]));
      if (R.costMissing) out.push(h("p", { class: "fine", text: "Margin not shown: no cost entered for " + R.costMissing.join(", ") + "." }));
      if (R.cliff) out.push(note("warn", "Price cliff", ["Ordering " + R.cliff.min + " hampers costs " + m(R.cliff.total) + ", no more than these " + R.qty + " (" + m(R.hampersTotal) + "). The buyer may notice; you may want to say so."]));
    }
    out.push(note("bad", herr.length + " problem(s) to fix before anything is quoted:", herr));
    out.push(note("warn", "", msgs(R.warnings, "hamper")));
    out.push(note("info", "", msgs(R.info, "hamper")));
    if (R.ok) out.push(h("p", { class: "status good", text: "Ready. See the Quote tab for the full order with delivery and tax." }));
    fill($("h-result"), out);
  }
  function show(f, v) { return v == null ? "none" : (f === "price" || f === "cost") ? m(v) : f === "rate" ? H.pct(v) : "“" + v + "”"; }

  function drawDelivery() {
    var A = H.parseAddresses(state.quote.addresses), given = !!state.quote.addresses.trim();
    var st = [];
    if (!given) st.push(h("p", { class: "status", text: "No addresses yet. Without them the quote says delivery is not included, and the invoice stays a draft." }));
    else {
      var qty = R.qty;
      st.push(h("p", { class: "status" + (qty === A.qty && !A.errors.length && !A.dupes.length ? " good" : ""), text: "Read " + A.rows.length + " row(s): " + A.qty + " hampers" + (qty ? " of " + qty + " ordered" : "") + ", delivery charges " + m(A.charge) + "." }));
    }
    st.push(note("bad", "", errLines(["delivery"])));
    st.push(note("info", "", msgs(R.info, "delivery")));
    fill($("d-status"), st);
    fill($("d-list"), A.rows.length ? [table([{ label: "Row" }, { label: "Recipient" }, { label: "Address" }, { label: "State / province" }, { label: "Hampers", num: true }, { label: "Charge", num: true }],
      A.rows.map(function (r) { return [String(r.row), r.recipient, r.address, r.region, String(r.qty), m(r.charge)]; }))] : [h("p", { class: "empty", text: "Nothing read yet." })]);
  }

  function blocked(el, what) {
    fill(el, [h("section", { class: "card" }, [h("h2", { text: "Fix these first" }),
      h("p", { class: "fine", text: "No " + what + " is shown until every problem is fixed, so a half-worked figure never looks final." }), list(errLines(), "errors")])]);
  }
  function drawQuote() {
    if (!R.ok) return blocked($("q-out"), "quote");
    var w = msgs(R.warnings);
    fill($("q-out"), [w.length ? h("div", { class: "noprint" }, [note("warn", "Check before sending:", w)]) : null, renderDoc(H.buildQuote(state, R))]);
  }
  function drawOrder() {
    if (!R.ok) return blocked($("o-out"), "order sheet");
    fill($("o-out"), [renderDoc(H.buildOrderSheet(state, R))]);
  }
  function drawInvoice() {
    var c = [];
    if (R.taxed && R.ok) {
      var rates = R.lines.map(function (l) { return l.snap.name + " " + H.pct(l.snap.rate); }).join(", ");
      c.push(h("div", { class: "field" }, [h("label", {}, [h("input", { type: "checkbox", id: "i-confirmed", checked: R.confirmed, onchange: function (e) { state.invoice.confirmed = e.target.checked ? R.fingerprint : ""; changed(); } }),
        R.market === "IN" ? " I have checked each item's GST rate against the current rate notification (" + rates + "), and the hamper is taxed at " + H.pct(R.rate) + "."
          : " I have checked that " + H.pct(R.rate) + " is the current VAT rate for these goods."])]));
    }
    fill($("i-confirm"), c);
    if (!R.ok) { $("i-blocks").hidden = true; return blocked($("i-out"), "invoice"); }
    var doc = H.buildInvoice(state, R);
    $("i-blocks").hidden = !doc.blocks.length;
    fill($("i-blocks"), [h("strong", { text: "Still a draft: " + doc.blocks.length + " point(s) open" }), list(doc.blocks)]);
    fill($("i-out"), [renderDoc(doc)]);
  }
  function drawHow() {
    var c = RULES.cites;
    fill($("how-rules"), ["mixed", "value", "pos", "rule46", "phInvoice"].map(function (k) {
      return h("li", {}, [c[k].text + " ", h("a", { href: c[k].url, rel: "noopener", text: "Source" })]);
    }).concat([h("li", {}, [RULES.phVat.cite + ". ", h("a", { href: RULES.phVat.url, rel: "noopener", text: "Source" }), " Checked " + RULES.checked + "."])]));
  }

  function update() {
    R = H.compute(state);
    var a = document.activeElement, aid = a && a.id, s0 = null, s1 = null;
    try { s0 = a.selectionStart; s1 = a.selectionEnd; } catch (e) { /* not a text field */ }
    $("broken").hidden = broken === null;
    $("example-banner").hidden = !state.example;
    $("save-error").hidden = !saveErr; $("save-error").textContent = saveErr;
    drawBusiness(); drawCatalog(); drawHamper(); drawDelivery(); drawQuote(); drawOrder(); drawInvoice();
    if (aid && document.activeElement !== $(aid) && $(aid)) { var el = $(aid); el.focus(); try { if (s0 != null) el.setSelectionRange(s0, s1); } catch (e) { /* not a text field */ } }
  }
  function changed() { save(); update(); }
  function fillBound() { document.querySelectorAll("[data-bind]").forEach(function (el) { el.value = getPath(state, el.getAttribute("data-bind")) || ""; }); }
  function renderAll() { fillBound(); update(); }

  /* ---------- actions ---------- */
  function removeFrom(arr, x) { var i = arr.indexOf(x); if (i >= 0) arr.splice(i, 1); changed(); }
  function useCatalog(lineId) {
    var l = state.quote.lines.filter(function (x) { return x.id === lineId; })[0];
    var it = state.catalog.filter(function (x) { return l && x.id === l.sku; })[0];
    if (l && it && H.snapOf(it)) { l.snap = H.snapOf(it); changed(); }
  }
  var F = ["code", "name", "kind", "price", "cost", "rate", "hsn"];
  function formItem() { var o = {}; F.forEach(function (f) { o[f] = $("f-" + f).value; }); if (state.market !== "IN") { o.rate = ""; o.hsn = ""; } return o; }
  function clearForm() { F.forEach(function (f) { $("f-" + f).value = ""; }); editingId = null; $("f-save").textContent = "Add item"; $("item-form-title").textContent = "Add an item"; $("f-cancel").hidden = true; fill($("f-errors"), []); }
  function editItem(id) {
    var it = state.catalog.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    F.forEach(function (f) { $("f-" + f).value = it[f] || ""; });
    editingId = id; $("f-save").textContent = "Save changes"; $("item-form-title").textContent = "Edit " + it.code; $("f-cancel").hidden = false;
    $("f-code").focus();
  }
  function deleteItem(id) {
    var it = state.catalog.filter(function (x) { return x.id === id; })[0];
    var used = state.quote.lines.some(function (l) { return l.sku === id; });
    if (!it || !window.confirm("Delete " + it.code + " from the catalog?" + (used ? " The hamper keeps its saved values for it." : ""))) return;
    removeFrom(state.catalog, it);
    if (editingId === id) clearForm();
  }
  $("f-save").addEventListener("click", function () {
    var it = formItem(), p = H.parseItem(it);
    var others = state.catalog.filter(function (x) { return x.id !== editingId; });
    var dup = others.filter(function (x) { return H.norm(x.code) === H.norm(it.code) && H.norm(it.code); })[0];
    var errs = (p.errs || []).concat(dup ? ["code “" + it.code + "” is already used by “" + dup.code + "” (compared without case, spaces or punctuation)"] : []);
    if (errs.length) { fill($("f-errors"), [h("strong", { text: "Not saved:" }), list(errs)]); return; }
    if (editingId) { var cur = state.catalog.filter(function (x) { return x.id === editingId; })[0]; Object.assign(cur, it); }
    else { it.id = "i" + state.nextId++; state.catalog.push(it); }
    clearForm(); changed();
  });
  $("f-cancel").addEventListener("click", clearForm);

  $("h-add-btn").addEventListener("click", function () {
    var id = $("h-add").value, q = H.parseWhole($("h-add-qty").value, 1);
    var it = state.catalog.filter(function (x) { return x.id === id; })[0], e = "";
    if (!it) e = "Choose an item first.";
    else if (!q.ok) e = "Pieces per hamper " + (q.err === "blank" ? "is blank" : q.err) + ".";
    else if (state.quote.lines.some(function (l) { return l.sku === id; })) e = it.code + " is already in the hamper: change its pieces in the list.";
    else if (!H.snapOf(it)) e = it.code + " has problems in the catalog: fix it there first.";
    $("h-add-err").textContent = e;
    if (e) return;
    state.quote.lines.push({ id: "l" + state.nextId++, sku: id, qty: String(q.v), snap: H.snapOf(it) });
    $("h-add").value = ""; $("h-add-qty").value = "1";
    changed();
  });
  $("tier-add").addEventListener("click", function () { state.quote.tiers.push({ min: "", pct: "" }); changed(); $("tier-min-" + (state.quote.tiers.length - 1)).focus(); });
  $("charge-add").addEventListener("click", function () { state.quote.charges.push({ desc: "", amount: "" }); changed(); $("ch-desc-" + (state.quote.charges.length - 1)).focus(); });

  document.querySelectorAll("[data-bind]").forEach(function (el) {
    el.addEventListener("input", function () { setPath(state, el.getAttribute("data-bind"), el.value); changed(); });
  });
  $("regMode").addEventListener("change", function () { state.seller.regMode = $("regMode").value; changed(); });
  document.querySelectorAll("[data-market]").forEach(function (b) {
    b.addEventListener("click", function () {
      var to = b.getAttribute("data-market");
      if (to === state.market) return;
      var hasPrices = state.catalog.length || state.quote.charges.length || state.quote.addresses.trim();
      if (hasPrices && !window.confirm("Prices are NOT converted. Every amount you typed will be read as " + (to === "IN" ? "rupees" : "pesos") + ". Tax mode, tax numbers, place of supply and the invoice number are cleared. Switch?")) return;
      state.market = to; state.seller.regMode = ""; state.seller.taxId = ""; state.quote.client.taxId = "";
      state.quote.posCode = ""; state.quote.posName = ""; state.invoice = newInvoice();
      save(); renderAll();
    });
  });
  $("pos-from-buyer").addEventListener("click", function () {
    var g = H.gstin(state.quote.client.taxId);
    $("pos-err").textContent = g.ok ? "" : "Buyer's GSTIN: " + (g.err === "blank" ? "blank. Type the state code instead." : g.err);
    if (g.ok) { state.quote.posCode = g.state; $("q-poscode").value = g.state; changed(); }
  });
  $("i-today").addEventListener("click", function () { state.invoice.date = H.todayIso(); $("i-date").value = state.invoice.date; changed(); });

  $("logo-file").addEventListener("change", function (e) {
    var f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { $("logo-status").textContent = "Not used: " + (f.type || "unknown type") + ". Choose a PNG, JPG or WebP."; return; }
    if (f.size > 200 * 1024) { $("logo-status").textContent = "Not used: the file is " + Math.round(f.size / 1024) + " KB; the limit is 200 KB."; return; }
    var rd = new FileReader();
    rd.onload = function () { state.seller.logo = String(rd.result); changed(); };
    rd.onerror = function () { $("logo-status").textContent = "Could not read that file."; };
    rd.readAsDataURL(f);
  });
  $("logo-clear").addEventListener("click", function () { state.seller.logo = ""; changed(); });

  function download(text, name) {
    var url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    var a = h("a", { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }
  $("save-file").addEventListener("click", function () { download(JSON.stringify(state, null, 1), "hamper-quote.json"); $("data-status").textContent = "Saved as hamper-quote.json in your downloads."; });
  $("open-file").addEventListener("change", function (e) {
    var f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    var rd = new FileReader();
    rd.onload = function () {
      var next;
      try { if (!String(rd.result).trim()) throw new Error("the file is empty"); next = normalise(JSON.parse(rd.result)); }
      catch (x) { $("data-status").textContent = "Not opened: " + f.name + " is not a readable saved quote (" + x.message + "). Nothing was changed."; return; }
      if (!window.confirm("Replace everything in this browser with " + f.name + "?")) return;
      state = next; editingId = null; clearForm(); save(); renderAll();
      $("data-status").textContent = "Opened " + f.name + ".";
    };
    rd.onerror = function () { $("data-status").textContent = "Could not read that file. Nothing was changed."; };
    rd.readAsText(f);
  });
  $("new-quote").addEventListener("click", function () {
    if (!window.confirm("Start a new quote? The hamper, tiers, charges, addresses, buyer and invoice details are cleared; the catalog and your business stay. Save to a file first to keep this one.")) return;
    state.quote = newQuote(); state.invoice = newInvoice(); save(); renderAll();
  });
  $("load-example").addEventListener("click", function () {
    if ((state.catalog.length || state.seller.name) && !window.confirm("Replace everything in this browser with the made-up example?")) return;
    var s = JSON.parse(JSON.stringify(EX)), byId = {};
    s.catalog.forEach(function (c) { byId[c.id] = c; });
    s.quote.lines.forEach(function (l) { l.snap = H.snapOf(byId[l.sku]); });
    s.quote.date = H.todayIso();
    state = normalise(s); clearForm(); save(); renderAll();
  });
  $("clear-all").addEventListener("click", function () {
    if (!window.confirm("Delete everything in this browser: catalog, business details, the quote? This cannot be undone.")) return;
    state = blank(); clearForm(); save(); renderAll();
  });
  $("broken-dl").addEventListener("click", function () { download(broken, "hamper-quote-unreadable.json"); });
  $("broken-clear").addEventListener("click", function () {
    if (!window.confirm("Discard the unreadable data? Download it first if you may need it.")) return;
    broken = null; state = blank(); save(); renderAll();
  });

  document.querySelectorAll("[data-tab]").forEach(function (b) {
    b.addEventListener("click", function () {
      tab = b.getAttribute("data-tab");
      document.querySelectorAll("[data-tab]").forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      document.querySelectorAll(".panel").forEach(function (p) { p.hidden = p.id !== "panel-" + tab; });
      update();
    });
  });

  load(); drawHow(); renderAll();
})();
