"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const H = require("../assets/hamper.js");
const EX = require("../assets/example.js");

// a fresh copy of the made-up example with snapshots filled in, as the page does on load
function ex(patch) {
  const s = JSON.parse(JSON.stringify(EX));
  const byId = Object.fromEntries(s.catalog.map((c) => [c.id, c]));
  s.quote.lines.forEach((l) => { l.snap = H.snapOf(byId[l.sku]); });
  if (patch) patch(s);
  return s;
}
const texts = (list, tab) => list.filter((e) => !tab || e.tab === tab).map((e) => e.text).join("\n");

/* ---- worked example, every figure by hand ---- */
test("worked example: hamper price, tier, IGST and total match the hand calculation", () => {
  const R = H.compute(ex());
  assert.equal(R.ok, true, texts(R.errors));
  // 450 + 2 x 320 + 180 + 40 + 25 = 1,335.00 per hamper
  assert.equal(R.unit, 133500);
  // 120 hampers -> tier from 100 at 8%: 1,335.00 x 8% = 106.80; net 1,228.20; x 120 = 1,47,384.00
  assert.equal(R.bp, 800); assert.equal(R.discount, 10680); assert.equal(R.net, 122820); assert.equal(R.hampersTotal, 14738400);
  // taxable = 1,47,384 + 1,500 setup + 5,000 delivery (1,200 + 2,000 + 1,800) = 1,53,884.00
  assert.equal(R.totals.taxable, 15388400);
  // seller state 29, place of supply 27 -> IGST at 18% (highest item rate): 26,529.12 + 270.00 + 900.00 = 27,699.12
  assert.equal(R.split, "inter"); assert.equal(R.rate, 1800);
  assert.deepEqual(R.doc.map((l) => l.igst), [2652912, 27000, 90000]);
  assert.equal(R.totals.igst, 2769912); assert.equal(R.totals.total, 18158312);
  assert.equal(H.money(R.totals.total, "INR"), "₹1,81,583.12");
  // cost per hamper 260 + 300 + 90 + 15 + 8 = 673.00; margin 1,228.20 - 673.00 = 555.20
  assert.equal(R.costPer, 67300); assert.equal(R.marginPer, 55520);
});

/* ---- 1. a mixed hamper taxed too low ---- */
test("mixed supply: whole hamper and its charges at the highest item rate, never item by item", () => {
  const R = H.compute(ex());
  // a per-item sum would tax the diya and box at 5%; the hamper is a mixed supply at 18%
  assert.equal(R.mixed, true);
  assert.deepEqual(R.rateFrom.map((s) => s.code), ["CAND", "SLV", "CARD"]);
  R.doc.forEach((l) => assert.equal(l.tax, H.mulDivHalfUp(l.value, 1800, 10000)));
  // setup and delivery charges are taxed too (s.15(2)(c)), not left out of the taxable value
  assert.ok(R.doc.some((l) => /setup/.test(l.desc) && l.tax === 27000));
  assert.ok(R.doc.some((l) => /^Delivery/.test(l.desc) && l.tax === 90000));
  const q = H.buildQuote(ex(), R);
  assert.match(q.notes.join(" "), /mixed supply.*s\.8\(b\)/);
});

test("a hamper item without a GST rate blocks the quote instead of being taxed at 0%", () => {
  const R = H.compute(ex((s) => { s.quote.lines[1].snap.rate = null; }));
  assert.equal(R.ok, false);
  assert.match(texts(R.errors, "hamper"), /GST rate missing for Soy candle/);
  assert.equal(R.totals, undefined);
});

/* ---- 2. wrong tax type or an invoice that is not one ---- */
test("CGST + SGST when place of supply is the seller's state; split rounding is per half, per line", () => {
  const R = H.compute(ex((s) => { s.quote.posCode = "29"; s.quote.posName = "Karnataka"; }));
  assert.equal(R.split, "intra");
  // 1,47,384.00 x 9% = 13,264.56 each half
  assert.equal(R.doc[0].cgst, 1326456); assert.equal(R.doc[0].sgst, 1326456);
  assert.equal(R.totals.cgst + R.totals.sgst, 2769912);
  // 3.33 at 5%: halves 8.325 -> 8 paise each = 16, IGST 16.65 -> 17 (stated rounding: half-up per tax per line)
  assert.equal(H.mulDivHalfUp(333, 500, 20000) * 2, 16); assert.equal(H.mulDivHalfUp(333, 500, 10000), 17);
});

test("place of supply follows the buyer, not the delivery addresses, and a mismatch with the buyer's GSTIN is flagged", () => {
  // deliveries go to Karnataka, Maharashtra and Delhi; the invoice still has one place of supply
  const R = H.compute(ex());
  assert.equal(R.pos, "27");
  const W = H.compute(ex((s) => { s.quote.posCode = "07"; }));
  assert.match(texts(W.warnings), /not the state of the buyer's GSTIN \(27\).*s\.10\(1\)\(b\)/);
  const N = H.compute(ex((s) => { s.quote.posCode = ""; }));
  assert.equal(N.split, null);
  assert.match(H.buildQuote(ex(), N).totals[1][0], /decided once your GSTIN and the place of supply/);
});

test("a seller who is not charging GST gets a bill of supply with no tax", () => {
  const s = ex((x) => { x.seller.regMode = "none"; });
  const R = H.compute(s);
  assert.equal(R.taxed, false); assert.equal(R.totals.tax, 0); assert.equal(R.totals.total, 15388400);
  const inv = H.buildInvoice(s, R);
  assert.equal(inv.title, "Bill of supply");
  assert.ok(!inv.tables[0].cols.some((c) => /GST/.test(c.label)));
});

test("Philippines: VAT 12% added once; the invoice page says it is not a BIR invoice", () => {
  const s = ex((x) => { x.market = "PH"; x.seller.regMode = "vat"; x.seller.taxId = "000-000-000-00000"; });
  const R = H.compute(s);
  assert.equal(R.ok, true, texts(R.errors));
  assert.equal(R.cur, "PHP"); assert.equal(R.rate, 1200);
  assert.equal(R.totals.vat, 1846608); // 1,53,884.00 x 12% = 18,466.08
  const inv = H.buildInvoice(s, R);
  assert.match(inv.title, /details to copy/);
  assert.match(inv.layoutNote, /NOT a BIR invoice/);
  const nv = H.compute(ex((x) => { x.market = "PH"; x.seller.regMode = "nonvat"; }));
  assert.equal(nv.totals.tax, 0);
});

test("a tax mode from the other market is not silently used", () => {
  const R = H.compute(ex((x) => { x.market = "PH"; })); // regMode still "regular"
  assert.equal(R.mode, null);
  assert.match(texts(R.errors, "settings"), /whether you add VAT/);
});

/* ---- 3. hampers lost or doubled across addresses ---- */
test("address list must hold exactly the ordered hampers", () => {
  const R = H.compute(ex((s) => { s.quote.qty = "130"; }));
  assert.equal(R.ok, false);
  assert.match(texts(R.errors, "delivery"), /holds 120 hampers but the order is for 130 \(10 without an address\)/);
  const O = H.compute(ex((s) => { s.quote.qty = "100"; }));
  assert.match(texts(O.errors, "delivery"), /\(20 too many\)/);
});

test("the same recipient typed two ways is a duplicate; shared office addresses are only noted", () => {
  const A = H.parseAddresses("Asha Rao\t1 MG Road\tKarnataka\t2\t100\nASHA  RAO.\t1, MG Road\tkarnataka\t2\t100\nRavi\t1 MG road\tKarnataka\t1\t0");
  assert.equal(A.dupes.length, 1); assert.match(A.dupes[0], /Rows 1 and 2/);
  assert.equal(A.shared.length, 1); assert.match(A.shared[0], /Rows 1, 2, 3/);
  const R = H.compute(ex((s) => { s.quote.addresses += "\nexample buyer, delhi office\t9 Sample Marg, New Delhi 110001\tDelhi\t30\t1,800"; s.quote.qty = "150"; }));
  assert.match(texts(R.errors, "delivery"), /same recipient at the same address/);
});

test("address rows: header skipped, blank charge refused, wrong column count named", () => {
  const A = H.parseAddresses("Name\tAddress\tState\tHampers\tCharge\nA\tB\tC\t3\t\nX | Y | Z | 2\nP | Q | R | 1 | 1,00\n\n# note\nM | N | O | 4 | 0");
  assert.equal(A.rows.length, 1); assert.equal(A.rows[0].qty, 4);
  assert.match(A.errors.join("\n"), /Row 2: delivery charge is blank \(write 0/);
  assert.match(A.errors.join("\n"), /Row 3: 4 column\(s\), expected 5/);
  assert.match(A.errors.join("\n"), /Row 4: .*“1,00” is not a number/);
  assert.match(H.parseAddresses("just text").errors[0], /no TAB or \|/);
});

/* ---- 4. tier mistakes ---- */
test("tier boundaries: 49 gets the lower tier, 50 the next; one-time charges are not discounted", () => {
  const at = (n) => H.compute(ex((s) => { s.quote.qty = String(n); s.quote.addresses = ""; }));
  assert.equal(at(49).bp, 0); assert.equal(at(50).bp, 500); assert.equal(at(99).bp, 500); assert.equal(at(100).bp, 800); assert.equal(at(250).bp, 1200);
  const R = at(49);
  assert.equal(R.doc.find((l) => /setup/.test(l.desc)).value, 150000);
  assert.equal(R.delivery.given, false);
  assert.match(H.buildQuote(ex(), R).notes.join(" "), /Delivery is NOT included/);
});

test("price cliff: a buyer of 99 is told 100 costs less in total", () => {
  // 99 x (1,335 - 66.75) = 99 x 1,268.25 = 1,25,556.75 ; 100 x 1,228.20 = 1,22,820.00
  const R = H.compute(ex((s) => { s.quote.qty = "99"; s.quote.addresses = ""; }));
  assert.equal(R.hampersTotal, 12555675);
  assert.deepEqual(R.cliff, { min: 100, total: 12282000 });
  assert.equal(H.compute(ex()).cliff, undefined);
});

test("tier table errors and warnings: duplicate start, 100% discount, shrinking discount", () => {
  const T = H.parseTiers([{ min: "50", pct: "5" }, { min: "50", pct: "6" }, { min: "200", pct: "100" }, { min: "100", pct: "3" }]);
  assert.match(T.errors.join("\n"), /both start at 50/);
  assert.match(T.errors.join("\n"), /must be below 100%/);
  assert.match(T.warnings.join("\n"), /from 100 hampers gives less discount \(3%\) than the tier from 50 \(5%\)/);
  assert.equal(H.tierFor(T.tiers, 75).bp, 500);
});

test("below cost after discount is a warning; a discount that rounds to nothing is said", () => {
  const R = H.compute(ex((s) => { s.quote.tiers = [{ min: "100", pct: "60" }]; }));
  assert.match(texts(R.warnings), /Below cost/);
  const Z = H.compute(ex((s) => {
    s.catalog = [{ id: "z", code: "Z", name: "Tiny", kind: "card", hsn: "", price: "0.10", cost: "", rate: "18" }];
    s.quote.lines = [{ id: "l", sku: "z", qty: "1", snap: H.snapOf(s.catalog[0]) }];
    s.quote.tiers = [{ min: "1", pct: "4" }];
  }));
  assert.match(texts(Z.warnings), /rounds to ₹0\.00/);
  assert.deepEqual(Z.costMissing, ["Tiny"]);
});

/* ---- 5. money parsing ---- */
test("commas only as thousands separators, Indian or international; decimals refused past 2 places", () => {
  assert.equal(H.parseMoney("1,00,000").v, 10000000);
  assert.equal(H.parseMoney("100,000").v, 10000000);
  assert.equal(H.parseMoney("₹1,234.50").v, 123450);
  assert.equal(H.parseMoney("P 12.25").v, 1225);
  for (const bad of ["1,5", "1,00,00", "80,50", "12.345", "-5", "1.2.3", "abc"]) assert.equal(H.parseMoney(bad).ok, false, bad);
  assert.match(H.parseMoney("80,50").err, /“80,50”/);
  assert.equal(H.parsePercent("2.5").v, 250);
  assert.equal(H.parsePercent("18%").v, 1800);
  assert.equal(H.parseWhole("1.5").ok, false);
  assert.equal(H.mulDivHalfUp(5, 1, 10), 1); assert.equal(H.mulDivHalfUp(4, 1, 10), 0);
  assert.equal(H.money(-150, "PHP"), "−₱1.50");
});

/* ---- 6. stale values ---- */
test("a catalog price edit after quoting is reported, and does not change the quote silently", () => {
  const R = H.compute(ex((s) => { s.catalog[1].price = "350"; }));
  assert.equal(R.unit, 133500);
  assert.equal(R.stale.length, 1);
  assert.deepEqual(R.stale[0].diffs, [{ field: "price", quote: 32000, catalog: 35000 }]);
  const D = H.compute(ex((s) => { s.catalog.splice(0, 1); }));
  assert.match(texts(D.info), /no longer in the catalog/);
});

test("rate confirmation is tied to the rates: changing one asks again; the invoice stays DRAFT until all is in", () => {
  const s = ex((x) => { x.invoice.number = "INV/26-27/001"; x.invoice.date = "2026-12-29"; x.invoice.hsn = "1234"; });
  let R = H.compute(s);
  let inv = H.buildInvoice(s, R);
  assert.equal(inv.blocks.length, 1, inv.blocks.join("\n")); assert.match(inv.stamp, /DRAFT/);
  s.invoice.confirmed = R.fingerprint;
  R = H.compute(s); inv = H.buildInvoice(s, R);
  assert.equal(inv.stamp, null, inv.blocks.join("\n"));
  s.quote.lines[0].snap.rate = 1800; // the diya's rate is corrected
  R = H.compute(s);
  assert.equal(R.confirmed, false);
  assert.match(H.buildInvoice(s, R).stamp, /DRAFT/);
});

test("a blank HSN keeps the invoice a draft (rule 46(g)) instead of printing a placeholder as final", () => {
  const s = ex((x) => { x.invoice.number = "INV/1"; x.invoice.date = "2026-12-29"; });
  s.invoice.confirmed = H.compute(s).fingerprint;
  assert.match(H.buildInvoice(s, H.compute(s)).blocks.join("\n"), /HSN code is missing .* on 3 line\(s\) \(rule 46\(g\)\)/);
  // the HSN of the item that sets the rate is used when the invoice field is blank
  s.catalog[1].hsn = "9999"; s.quote.lines[1].snap = H.snapOf(s.catalog[1]);
  const R = H.compute(s), inv = H.buildInvoice(s, R);
  assert.deepEqual(R.doc.map((l) => l.hsn), ["9999", "9999", "9999"]);
  assert.equal(inv.stamp, null, inv.blocks.join("\n"));
  assert.equal(inv.annex[0].rows.length, 3);
});

test("invoice number follows rule 46(b); GSTIN typos are caught by the check character", () => {
  const s = ex((x) => { x.invoice.number = "INV 2026 #1"; x.invoice.date = "2026-12-29"; });
  assert.match(H.buildInvoice(s, H.compute(s)).blocks.join("\n"), /at most 16 letters, digits, - or \//);
  assert.equal(H.gstin("27AAPFU0939F1ZV").ok, true);
  assert.match(H.gstin("27AAPFU0939F1ZW").err, /check\) character does not match/);
  assert.equal(H.gstin("27AAPFU0939F1Z").ok, false);
  const t = ex((x) => { x.seller.taxId = "29ABCDE1234F1ZX"; });
  assert.match(H.buildInvoice(t, H.compute(t)).blocks.join("\n"), /Your GSTIN/);
});

test("an empty hamper or order never shows as a zero-rupee quote", () => {
  const R = H.compute(ex((s) => { s.quote.lines = []; s.quote.qty = ""; }));
  assert.equal(R.ok, false);
  assert.match(texts(R.errors, "hamper"), /no items yet/);
  assert.match(texts(R.errors, "hamper"), /Number of hampers is blank/);
});

test("catalog: duplicate codes typed two ways are refused; bad HSN and price named", () => {
  const C = H.checkCatalog([
    { id: "a", code: "BD-01", name: "Diya", kind: "product", hsn: "", price: "10", cost: "", rate: "5" },
    { id: "b", code: "bd 01", name: "Diya 2", kind: "product", hsn: "74", price: "1,0", cost: "", rate: "" }
  ]);
  assert.equal(C[0].ok, true);
  assert.match(C[1].errs.join("\n"), /already used by “BD-01”/);
  assert.match(C[1].errs.join("\n"), /HSN “74” should be 4, 6 or 8 digits/);
  assert.match(C[1].errs.join("\n"), /price “1,0” is not a number/);
});

test("order sheet totals each item across all hampers", () => {
  const s = ex(), R = H.compute(s), o = H.buildOrderSheet(s, R);
  assert.deepEqual(o.tables[0].rows.map((r) => [r[0], r[4]]), [["DIYA", "120"], ["CAND", "240"], ["BOX", "120"], ["SLV", "120"], ["CARD", "120"]]);
  assert.equal(o.tables[1].rows.length, 3);
});

/* ---- found in review, 29 Dec 2026 ---- */
test("review: a saved quote damaged below the top level is refused before it replaces anything", () => {
  const good = ex();
  assert.equal(H.stateProblem(good), null);
  assert.equal(H.stateProblem(JSON.parse(JSON.stringify(EX))), null, "the example before its snapshots are filled is fine");
  const broken = {
    "a null catalog row": (s) => { s.catalog[1] = null; },
    "a null hamper line": (s) => { s.quote.lines[0] = null; },
    "a saved price that is text": (s) => { s.quote.lines[0].snap.price = "450"; },
    "a saved price with a fraction of a paisa": (s) => { s.quote.lines[0].snap.price = 100.5; },
    "an unknown item type": (s) => { s.quote.lines[0].snap.kind = "toy"; },
    "a null tier": (s) => { s.quote.tiers = [null]; },
    "an unknown market": (s) => { s.market = "XX"; },
    "an address list that is not text": (s) => { s.quote.addresses = 5; },
    "seller details that are not an object": (s) => { s.seller = "x"; },
  };
  for (const [what, damage] of Object.entries(broken)) assert.ok(H.stateProblem(ex(damage)), what);
  assert.match(H.stateProblem(ex((s) => { s.quote.lines[2].snap.cost = -5; })), /hamper line 3/);
  // a line whose snapshot is simply missing is not a crash: compute() names it
  const R = H.compute(ex((s) => { s.quote.lines[0].snap = null; }));
  assert.match(texts(R.errors), /lost its saved item/);
});

test("review: amounts too large to hold exactly are refused, never printed with wrong paise", () => {
  const R = H.compute(ex((s) => { s.quote.qty = "9,999,999"; s.quote.lines = [s.quote.lines[0]]; s.quote.lines[0].snap.price = 9999999999999; s.quote.addresses = ""; }));
  assert.equal(R.ok, false);
  assert.match(texts(R.errors, "hamper"), /too large to work out exactly/);
  assert.equal(R.net, null, "the Hamper tab shows no inexact total");
  // a big but real order still works: 10,000 hampers at ₹1,335.00 = ₹1,33,50,000.00 before discount
  const B = H.compute(ex((s) => { s.quote.qty = "10000"; s.quote.addresses = ""; }));
  assert.equal(B.ok, true, texts(B.errors));
  assert.equal(B.unit * 10000, 1335000000);
});

test("review: the invoice and quote give the hamper quantity with its unit (rule 46(i))", () => {
  const s = ex((x) => { x.invoice = { number: "INV/1", date: "2026-12-29", hsn: "9405", confirmed: "" }; });
  const R = H.compute(s);
  const inv = H.buildInvoice(s, R), quote = H.buildQuote(s, R);
  assert.equal(inv.tables[0].rows[0][3], "120 hampers");
  assert.equal(inv.tables[0].rows[1][3], "1", "a one-time charge stays a single amount");
  assert.equal(quote.tables[2].rows[0][1], "120 hampers");
});

test("review: the mixed-supply note quotes the Act's illustration, which says nothing about gifts", () => {
  assert.match(H.RULES.cites.mixed.text, /canned foods, sweets, chocolates, cakes, dry fruits, aerated drinks and fruit juices/);
  assert.doesNotMatch(H.RULES.cites.mixed.text, /gift package/);
});
