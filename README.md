# Corporate craft gifting quote & hamper builder

A free, single-page tool for craft makers who quote corporate gift orders (Diwali or Christmas hampers, event giveaways, onboarding kits). Build a hamper from your own items, price it by order size, add branding and one-time charges, split delivery across many addresses, and print a **quote**, an **order sheet** and an **invoice draft**: a GST tax invoice or bill of supply in India, or the figures to copy onto your BIR invoice in the Philippines. Part of **Open MSME**, open-source tools for micro and small businesses in India and the Philippines.

## What it does

- **Catalog**: your products, packaging, branding pieces (logo sleeve, printed tag) and greeting cards, each with a price before tax, an optional cost, and (India) a GST rate and HSN code.
- **Hamper**: choose items and pieces per hamper. Each line keeps the values it had when you added it. If you later change the catalog, the hamper names the difference and offers "Use catalog values". It never changes silently.
- **Quantity tiers**: a discount per hamper from N hampers up. The tool warns about a price cliff (for example 99 hampers costing more in total than 100), about a bigger tier giving less discount, about a discount that rounds to nothing, and about a hamper that sells below its cost.
- **One-time charges** (logo setup, die, artwork): never discounted.
- **Delivery split**: paste the buyer's address sheet (recipient, address, state or province, hampers, delivery charge). The hampers across the addresses must equal the order. The same recipient typed twice is refused, with case, spaces and punctuation ignored. Shared office addresses are pointed out.
- **Quote** with your logo, a price-by-quantity table and the tax. **Order sheet** with total pieces to make or buy and the delivery list. **Invoice** stamped DRAFT until every point is in: invoice number, date, HSN, GSTIN, place of supply, address list and a confirmation of the tax rate. Changing any rate asks for that confirmation again.

## Who it's for

Artisans, craft studios and D2C craft brands answering bulk gifting enquiries from companies.

## The rules it implements

| Rule | What the tool does | Source (checked 29 Dec 2026) |
|---|---|---|
| CGST Act 2017 s.2(74), s.8(b): mixed supply | A hamper sold for one price is taxed at the **highest** GST rate of any item in it, never item by item. The tool names the items that set the rate. | [CBIC: s.8](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter3/section8_v1.00.html) |
| CGST Act 2017 s.15(2)(c): value of supply | One-time charges and delivery charged on the invoice are in the taxable value, at the hamper's rate. | [CBIC: s.15](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_CGST_act/active/chapter4/section15_v1.00.html) |
| IGST Act 2017 s.10(1)(b) and (ca): place of supply | One place of supply per invoice: the buyer's state, not each delivery address. CGST + SGST/UTGST when it matches the seller's GSTIN state, IGST when it does not. | [CBIC: IGST s.10](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/acts/2017_IGST_Act/active/chapterv/section10_v1.00.html) |
| CGST Rules 2017 rule 46 (a) to (q): tax invoice particulars | The invoice carries them. Clause (b): the invoice number is checked as at most 16 letters, digits, `-` or `/`. Clause (g): HSN required. Clause (i): the hamper quantity is printed with its unit. Clause (o): delivery addresses listed. Not checked: for an unregistered buyer, clause (e) also wants the state code of each delivery address; type it in the state column (e.g. `Delhi (07)`). | [CBIC: rule 46](https://taxinformation.cbic.gov.in/content/html/tax_repository/gst/rules/cgst_rules/active/chapter6/rule46_v1.00.html) |
| GSTIN form and check character | Checks the 15-character form and the mod-36 check character, to catch typos. | **Not from a rule text I checked.** It is the widely published algorithm, tested against public GSTINs. If it ever rejects a real GSTIN, that is a bug in this tool. |
| NIRC s.106(A) as amended by RA 10963: 12% VAT | Default VAT rate for VAT-registered PH sellers. Editable on the Your business tab, and confirmed before an invoice is final. | [RA 10963 (lawphil)](https://lawphil.net/statutes/repacts/ra2017/ra_10963_2017.html) |
| RR 7-2024 as amended by RR 11-2024 (EOPT invoicing) | A PH sales invoice must come from BIR-authorised booklets or a BIR-registered system. So this tool prints **details to copy**, never a BIR invoice. | [PwC PH summary](https://www.pwc.com/ph/en/tax/tax-publications/taxwise-or-otherwise/2024/compliance-change-on-invoicing-under-eopt.html) (a firm's summary; I could not open the BIR full text) |

Every rule and citation the page prints lives in `assets/rules.js`. The quote, order sheet and invoice layouts are all defined in `assets/hamper.js` (`buildQuote`, `buildOrderSheet`, `buildInvoice`) and nowhere else. **The invoice layout is this tool's own working layout.** It lists the rule 46 particulars as read on 29 December 2026; check it against the current rules before you issue it.

GST rates and HSN codes are yours to enter: the tool ships none. The made-up example uses invented rates and leaves HSN blank.

### Money and rounding

All amounts are integers in paise or centavos. Discount per hamper is rounded half-up to the paisa, and the line value is the net price × quantity. Tax is worked out per invoice line and rounded half-up once per line. CGST and SGST are each rounded separately, so CGST + SGST can differ by one paisa from IGST on the same value. Typed numbers accept a comma only as a thousands separator, Indian (1,00,000) or international (100,000). `1,5`, `80,50` and `1,00,00` are refused, with a message that quotes what was typed.

## Install and run

A static page: no build, no dependencies, no network calls.

```sh
python3 -m http.server 8137      # then open http://localhost:8137/
node --test                      # core logic tests (Node 20+)
```

## Your data

Everything stays in this browser on this device (localStorage), under one key. Anyone who can use this browser profile can read it: your prices and costs, the buyer's details and every recipient's name and address. It does not sync to other devices. "Save to a file" downloads `hamper-quote.json`; the name carries no identifiers. If the saved data cannot be read, it is not overwritten: the page offers to download it first.

## Scope and accuracy: what it does not do

- It does not keep an invoice series or register. The number comes from your own books.
- No e-invoice (IRN/QR) reporting and no e-way bills. Check whether your turnover or consignment value needs them.
- Philippines: the page is not a BIR invoice, and it does not work out creditable withholding tax that a corporate buyer may deduct (BIR Form 2307).
- One hamper design per quote. Prices are entered before tax: no tax-inclusive pricing, cess, reverse charge, exempt or zero-rated items, or items invoiced separately at their own rates.
- The GST place of supply defaults to the buyer's state as the rule above reads. Bill-to-ship-to and branch cases can differ, so check with your tax adviser.
- No stock or capacity check, and no currency conversion: switching market re-reads the same numbers in the other currency, after a warning.

It works out figures from what you enter; it does not make an invoice compliant.

MIT licensed.
