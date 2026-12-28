/* The one worked example. EVERY figure is made up: names, prices, costs, GST rates, GSTINs (dummy PAN ABCDE1234F) and addresses.
 * HSN codes are left blank on purpose: look up your own. Loaded only when the user presses "Load the made-up example". */
(function (root) {
  "use strict";
  var EX = {
    v: 1, market: "IN", example: true, vatPercent: "12", nextId: 6,
    seller: { name: "Example Craft Studio (made up)", address: "12 Example Lane, Bengaluru, Karnataka", taxId: "29ABCDE1234F1ZW", regMode: "regular", contact: "orders@example.invalid", logo: "" },
    catalog: [
      { id: "i1", code: "DIYA", name: "Brass diya pair", kind: "product", hsn: "", price: "450", cost: "260", rate: "5" },
      { id: "i2", code: "CAND", name: "Soy candle", kind: "product", hsn: "", price: "320", cost: "150", rate: "18" },
      { id: "i3", code: "BOX", name: "Handloom gift box", kind: "packaging", hsn: "", price: "180", cost: "90", rate: "5" },
      { id: "i4", code: "SLV", name: "Logo sleeve", kind: "branding", hsn: "", price: "40", cost: "15", rate: "18" },
      { id: "i5", code: "CARD", name: "Greeting card", kind: "card", hsn: "", price: "25", cost: "8", rate: "18" }
    ],
    quote: {
      number: "Q-EX-001", date: "2026-12-29", validDays: "15",
      client: { name: "Example Buyer Pvt Ltd (made up)", address: "4 Sample Road, Mumbai, Maharashtra", taxId: "27ABCDE1234F2ZZ" },
      posName: "Maharashtra", posCode: "27", hamperName: "Diwali hamper", card: "Wishing you a bright Diwali", qty: "120",
      lines: [
        { id: "l1", sku: "i1", qty: "1" }, { id: "l2", sku: "i2", qty: "2" }, { id: "l3", sku: "i3", qty: "1" },
        { id: "l4", sku: "i4", qty: "1" }, { id: "l5", sku: "i5", qty: "1" }
      ],
      tiers: [{ min: "50", pct: "5" }, { min: "100", pct: "8" }, { min: "250", pct: "12" }],
      charges: [{ desc: "Logo printing setup", amount: "1,500" }],
      addresses: "Recipient\tAddress\tState\tHampers\tDelivery charge\n" +
        "Example Buyer, Bengaluru office\t1 Sample Park, Bengaluru 560001\tKarnataka\t50\t1,200\n" +
        "Example Buyer, Mumbai office\t4 Sample Road, Mumbai 400001\tMaharashtra\t40\t2,000\n" +
        "Example Buyer, Delhi office\t9 Sample Marg, New Delhi 110001\tDelhi\t30\t1,800"
    },
    invoice: { number: "", date: "", hsn: "", confirmed: "" }
  };
  if (typeof module === "object" && module.exports) module.exports = EX; else root.HamperExample = EX;
})(this);
