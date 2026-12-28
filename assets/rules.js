/* Every rule, rate and citation this tool prints lives in this one file. Checked 29 December 2026.
 * A rate here is only a starting value: the operator confirms it on the Invoice tab before anything is final. */
(function (root) {
  "use strict";
  var RULES = {
    checked: "2026-12-29",
    // Philippines VAT on sale of goods. User-editable on the Your business tab; this is the default only.
    phVat: { percent: "12", cite: "NIRC s.106(A) as amended by RA 10963 (TRAIN Law): VAT of twelve percent (12%) of gross selling price",
      url: "https://lawphil.net/statutes/repacts/ra2017/ra_10963_2017.html" },
    cites: {
      mixed: { text: "CGST Act 2017 s.2(74) and s.8(b): goods sold together for a single price are a mixed supply, taxed at the rate of the item that attracts the highest rate. The Act's own illustration is a package of canned foods, sweets, chocolates, cakes, dry fruits, aerated drinks and fruit juices supplied for a single price.",
        url: "https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter3/section8_v1.00.html" },
      value: { text: "CGST Act 2017 s.15(2)(c): the value of a supply includes packing and any amount the supplier charges for anything done in respect of the supply before delivery, so setup and delivery charges on this invoice are taxed with the hamper.",
        url: "https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter4/section15_v1.00.html" },
      pos: { text: "IGST Act 2017 s.10(1)(b): goods delivered to other people on the buyer's direction are deemed received by the buyer, so the place of supply is the buyer's principal place of business, not each delivery address. s.10(1)(ca): for an unregistered buyer, the address recorded on the invoice.",
        url: "https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_IGST_Act/active/chapterv/section10_v1.00.html" },
      rule46: { text: "CGST Rules 2017 rule 46, clauses (a) to (q): particulars of a tax invoice. Clause (b): a consecutive serial number of at most 16 characters (letters, digits, - and /), unique for the financial year. Clause (o): the address of delivery where it differs from the place of supply.",
        url: "https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter6/rule46_v1.00.html" },
      phInvoice: { text: "RR 7-2024 (as amended by RR 11-2024) implementing the EOPT Act: the sales invoice is the evidence of sale, and it must come from BIR-authorised booklets (Authority to Print) or a system registered with the BIR (loose-leaf permit, CAS acknowledgement). A page printed from this tool is not that invoice.",
        url: "https://www.pwc.com/ph/en/tax/tax-publications/taxwise-or-otherwise/2024/compliance-change-on-invoicing-under-eopt.html" }
    }
  };
  if (typeof module === "object" && module.exports) module.exports = RULES; else root.HamperRules = RULES;
})(this);
