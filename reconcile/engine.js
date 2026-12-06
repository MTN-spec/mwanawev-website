/**
 * Client-side Deterministic Reconciliation Engine (1:1 port of reconcile_engine.py).
 * Zero backend, zero local ports. Runs directly in the browser or Node.js.
 */

const ABBREV_MAP = {
  ELEC: "ELECTRICAL",
  SEC: "SECURITY",
  SECURTY: "SECURITY",
  SVCS: "SERVICES",
  SVC: "SERVICE",
  SPRS: "SPARES",
  MTR: "MOTOR",
  MOTORS: "MOTOR",
  FRGHT: "FREIGHT",
  AGNTS: "AGENTS",
  AGNT: "AGENT",
  DIST: "DISTRIBUTORS",
  DISTRIB: "DISTRIBUTORS",
  ENG: "ENGINEERING",
  BLDRS: "BUILDERS",
  BLDG: "BUILDING",
  CTR: "CENTRE",
  COOP: "CO OP",
  PVT: "",
  LTD: "",
  STATIONERY: "STATIONERS",
  PRINTERS: "PRINTING",
  BYO: "BULAWAYO",
  HRE: "HARARE",
};

const BANK_PREFIX_RE = /^(REVERSAL\s+)?(RTGS\s+CR|ZIPIT\s+CR|EFT\s+CR|TRF\s+FROM|TRF\s+TO|POS\s+CR|CASH\s+DEP)\s+/i;
const FULL_INV_RE = /INV[-\s]*2026[-\s]*(\d{4})/i;
const SHORT_INV_RE = /(?:INV[-\s]*2026[-\s]*|INV[-\s]*|\b)(\d{4})\b/gi;

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  const s = text.replace(/^\uFEFF/, "");

  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\r") {
      if (s[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (ch === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  if (!rows.length) return [];
  const headers = rows[0].map((h) => h.trim());
  const out = [];
  for (let r = 1; r < rows.length; r++) {
    const vals = rows[r];
    if (vals.length === 1 && vals[0].trim() === "") continue;
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = (vals[c] ?? "").trim();
    }
    out.push(obj);
  }
  return out;
}

function normText(s) {
  if (!s) return "";
  return String(s).toUpperCase().trim().replace(/[^A-Z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function normParty(s) {
  let raw = normText(s);
  if (!raw) return "";
  raw = raw.replace(BANK_PREFIX_RE, "").trim();
  const tokens = [];
  for (const tok of raw.split(" ")) {
    if (!tok) continue;
    const mapped = Object.prototype.hasOwnProperty.call(ABBREV_MAP, tok) ? ABBREV_MAP[tok] : tok;
    if (mapped) tokens.push(...mapped.split(" "));
  }
  return tokens.join(" ");
}

// SequenceMatcher-equivalent longest-contiguous-blocks ratio
function seqRatio(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const n = a.length;
  const m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      if (a[i] === b[j]) dp[i][j] = 1 + dp[i + 1][j + 1];
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  return (2 * dp[0][0]) / (n + m);
}

function partySimilarity(a, b) {
  const na = normParty(a);
  const nb = normParty(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const sr = seqRatio(na, nb);
  const ta = new Set(na.split(" ").filter(Boolean));
  const tb = new Set(nb.split(" ").filter(Boolean));
  if (!ta.size || !tb.size) return sr;
  let matches = 0;
  for (const wa of ta) {
    let bestW = 0;
    for (const wb of tb) {
      if (wa === wb) {
        bestW = 1;
        break;
      }
      if (wa.length >= 3 && wb.length >= 3 && (wa.startsWith(wb) || wb.startsWith(wa))) {
        bestW = Math.max(bestW, 0.88);
      } else {
        bestW = Math.max(bestW, seqRatio(wa, wb));
      }
    }
    matches += bestW;
  }
  const tokenScore = matches / Math.max(ta.size, tb.size);
  return Math.max(sr, tokenScore);
}

function toFloat(v) {
  if (v === null || v === undefined || v === "") return 0;
  const n = Number(String(v).replace(/,/g, "").trim());
  return Number.isFinite(n) ? n : 0;
}

function round2(n) {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function round4(n) {
  return Math.round((n + Number.EPSILON) * 10000) / 10000;
}

function normCurrency(v) {
  const s = String(v || "USD").trim().toUpperCase();
  return s.includes("ZIG") || s.includes("ZWG") ? "ZiG" : "USD";
}

function buildRateLookup(ratesRows) {
  const entries = [];
  for (const r of ratesRows) {
    const keys = Object.keys(r);
    const d = (r.date || r[keys[0]] || "").slice(0, 10);
    const val = toFloat(r.zig_per_usd || r.rate || r.zig_usd || r[keys[1]]);
    if (d && val > 0) entries.push([d, val]);
  }
  entries.sort((a, b) => a[0].localeCompare(b[0]));
  const map = {};
  for (const [d, v] of entries) map[d] = v;
  return map;
}

function getRateForDate(dateStr, rates, sortedDates) {
  if (!sortedDates.length) return [1.0, "no_rates"];
  if (Object.prototype.hasOwnProperty.call(rates, dateStr)) return [rates[dateStr], dateStr];
  let prior = null;
  for (const d of sortedDates) {
    if (d <= dateStr) prior = d;
    else break;
  }
  if (prior) return [rates[prior], `${prior} (nearest prior)`];
  const first = sortedDates[0];
  return [rates[first], `${first} (earliest)`];
}

function toUSD(amount, currency, dateStr, rates, sortedDates) {
  const [rate, rateSrc] = getRateForDate(dateStr, rates, sortedDates);
  if (currency === "USD") return [round2(amount), rate, rateSrc];
  if (rate <= 0) return [round2(amount), 1.0, rateSrc];
  return [round2(amount / rate), rate, rateSrc];
}

function extractInvoiceSuffix(text, validSuffixes) {
  if (!text) return null;
  const mFull = text.match(FULL_INV_RE);
  if (mFull && validSuffixes.has(mFull[1])) return mFull[1];
  SHORT_INV_RE.lastIndex = 0;
  let m;
  while ((m = SHORT_INV_RE.exec(text)) !== null) {
    if (validSuffixes.has(m[1])) return m[1];
  }
  return null;
}

function daysBetween(d1, d2) {
  const t1 = Date.parse(d1);
  const t2 = Date.parse(d2);
  if (Number.isNaN(t1) || Number.isNaN(t2)) return 999;
  return Math.abs((t2 - t1) / 86400000);
}

function reconcileStage1FromCSV(invoicesCsv, bankCsv, momoCsv, ratesCsv) {
  const invRows = parseCSV(invoicesCsv);
  const bankRows = parseCSV(bankCsv);
  const momoRows = parseCSV(momoCsv);
  const rateRows = parseCSV(ratesCsv);

  const rates = buildRateLookup(rateRows);
  const sortedDates = Object.keys(rates).sort();

  const invoices = {};
  const suffixToInvId = {};

  for (const row of invRows) {
    const invId = (row.invoice_id || "").trim();
    if (!invId) continue;
    const invDate = (row.invoice_date || "").slice(0, 10);
    const dueDate = (row.due_date || "").slice(0, 10);
    const customer = (row.customer_name || "").trim();
    const desc = (row.description || "").trim();
    const curr = normCurrency(row.currency);
    const origAmt = toFloat(row.amount);
    const [expUsd, fxRate, fxSrc] = toUSD(origAmt, curr, invDate, rates, sortedDates);

    invoices[invId] = {
      invoice_id: invId,
      invoice_date: invDate,
      due_date: dueDate,
      customer_name: customer,
      description: desc,
      currency: curr,
      original_amount: round2(origAmt),
      fx_rate: round4(fxRate),
      fx_rate_date: fxSrc,
      expected_usd: expUsd,
      paid_usd: 0,
      balance_usd: expUsd,
      status: "UNPAID",
      matched_payments: [],
      match_why: [],
    };
    const m = invId.match(/(\d{4})$/);
    if (m) suffixToInvId[m[1]] = invId;
  }

  const validSuffixes = new Set(Object.keys(suffixToInvId));
  const payments = [];

  for (const row of bankRows) {
    const recId = (row.record_id || "").trim();
    const dt = (row.date || "").slice(0, 10);
    const desc = (row.description || "").trim();
    const ref = (row.reference || "").trim();
    const curr = normCurrency(row.currency);
    const debit = toFloat(row.debit);
    const credit = toFloat(row.credit);
    const upperDesc = desc.toUpperCase();
    const upperRef = ref.toUpperCase();

    if (debit > 0 && credit === 0) {
      const [amtUsd, fxRate, fxSrc] = toUSD(debit, curr, dt, rates, sortedDates);
      let kind = "OUTGOING_EXPENSE";
      if (upperDesc.includes("BANK CHARGE") || upperDesc.includes("FEE") || upperRef.includes("SVC FEE")) {
        kind = "FEE";
      } else if (upperDesc.includes("REVERSAL") || upperRef.startsWith("RVSL")) {
        kind = "REVERSAL";
      }
      payments.push({
        payment_id: recId,
        source: "BANK",
        date: dt,
        counterparty: normParty(desc),
        reference: ref,
        description: desc,
        currency: curr,
        original_amount: round2(-debit),
        fx_rate: round4(fxRate),
        fx_rate_date: fxSrc,
        amount_usd: round2(-amtUsd),
        kind,
        matched_invoice_id: null,
        match_method: "UNMATCHED",
        match_confidence: 0,
        match_why: "",
        is_duplicate: false,
        duplicate_of: null,
        is_reversed: false,
        reversed_by: null,
      });
    } else if (credit > 0) {
      const [amtUsd, fxRate, fxSrc] = toUSD(credit, curr, dt, rates, sortedDates);
      payments.push({
        payment_id: recId,
        source: "BANK",
        date: dt,
        counterparty: normParty(desc),
        reference: ref,
        description: desc,
        currency: curr,
        original_amount: round2(credit),
        fx_rate: round4(fxRate),
        fx_rate_date: fxSrc,
        amount_usd: amtUsd,
        kind: "RECEIPT",
        matched_invoice_id: null,
        match_method: "UNMATCHED",
        match_confidence: 0,
        match_why: "",
        is_duplicate: false,
        duplicate_of: null,
        is_reversed: false,
        reversed_by: null,
      });
    }
  }

  for (const row of momoRows) {
    const recId = (row.record_id || "").trim();
    const dt = (row.date || "").slice(0, 10);
    const txType = (row.transaction_type || "").trim();
    const party = (row.counterparty || "").trim();
    const ref = (row.reference || "").trim();
    const curr = normCurrency(row.currency);
    const amt = toFloat(row.amount);
    const absAmt = Math.abs(amt);
    const [amtUsd, fxRate, fxSrc] = toUSD(absAmt, curr, dt, rates, sortedDates);
    const upperType = txType.toUpperCase();

    let kind = "RECEIPT";
    let signedOrig = absAmt;
    let signedUsd = amtUsd;
    if (upperType.includes("FEE") || ref.toUpperCase() === "FEE") {
      kind = "FEE";
      signedOrig = -absAmt;
      signedUsd = -amtUsd;
    } else if (upperType.includes("SENT") || amt < 0) {
      kind = "OUTGOING_EXPENSE";
      signedOrig = -absAmt;
      signedUsd = -amtUsd;
    }

    payments.push({
      payment_id: recId,
      source: "MOMO",
      date: dt,
      counterparty: party,
      reference: ref,
      description: `${txType} - ${party}`,
      currency: curr,
      original_amount: round2(signedOrig),
      fx_rate: round4(fxRate),
      fx_rate_date: fxSrc,
      amount_usd: round2(signedUsd),
      kind,
      matched_invoice_id: null,
      match_method: "UNMATCHED",
      match_confidence: 0,
      match_why: "",
      is_duplicate: false,
      duplicate_of: null,
      is_reversed: false,
      reversed_by: null,
    });
  }

  const receipts = payments.filter((p) => p.kind === "RECEIPT");
  const reversals = payments.filter((p) => p.kind === "REVERSAL");

  for (const rev of reversals) {
    const revSuffix = extractInvoiceSuffix(`${rev.reference} ${rev.description}`, validSuffixes);
    let bestOrig = null;
    for (const rec of receipts) {
      if (rec.is_reversed || rec.currency !== rev.currency) continue;
      if (Math.abs(Math.abs(rec.original_amount) - Math.abs(rev.original_amount)) <= 0.02) {
        const recSuffix = extractInvoiceSuffix(`${rec.reference} ${rec.description}`, validSuffixes);
        if (revSuffix && recSuffix === revSuffix) {
          bestOrig = rec;
          break;
        }
        if (partySimilarity(rec.counterparty, rev.counterparty) >= 0.75) {
          bestOrig = rec;
        }
      }
    }
    if (bestOrig) {
      bestOrig.is_reversed = true;
      bestOrig.reversed_by = rev.payment_id;
      bestOrig.match_method = "REVERSED";
      bestOrig.match_why = `Reversed by ${rev.payment_id} on ${rev.date} (${Math.abs(rev.original_amount).toFixed(2)} ${rev.currency}). Excluded from invoice settlement.`;
      const invId = revSuffix ? suffixToInvId[revSuffix] : null;
      rev.matched_invoice_id = invId;
      rev.match_method = "REVERSAL";
      rev.match_why = `Reverses ${bestOrig.payment_id} (${bestOrig.date}, ${bestOrig.original_amount.toFixed(2)} ${bestOrig.currency})${invId ? ` referencing ${invId}` : ""}`;
      if (invId && invoices[invId]) {
        invoices[invId].match_why.push(`Receipt ${bestOrig.payment_id} was reversed by ${rev.payment_id} on ${rev.date}`);
      }
    }
  }

  const activeReceipts = receipts.filter((p) => !p.is_reversed);
  for (let i = 0; i < activeReceipts.length; i++) {
    const p1 = activeReceipts[i];
    if (p1.is_duplicate) continue;
    for (let j = i + 1; j < activeReceipts.length; j++) {
      const p2 = activeReceipts[j];
      if (p2.is_duplicate || p1.currency !== p2.currency) continue;
      if (Math.abs(p1.original_amount - p2.original_amount) <= 0.02) {
        const sim = partySimilarity(p1.counterparty, p2.counterparty);
        if (sim >= 0.75 && daysBetween(p1.date, p2.date) <= 7) {
          p2.is_duplicate = true;
          p2.duplicate_of = p1.payment_id;
          p2.match_method = "DUPLICATE";
          p2.match_why = `Duplicate of ${p1.payment_id} (${p1.date}, ${p1.original_amount.toFixed(2)} ${p1.currency}, party similarity ${(sim * 100).toFixed(0)}%).`;
        }
      }
    }
  }

  const learnedAliases = {};
  for (const p of activeReceipts) {
    if (p.is_duplicate) continue;
    const suffix = extractInvoiceSuffix(`${p.reference} ${p.description}`, validSuffixes);
    if (suffix && suffixToInvId[suffix]) {
      const invId = suffixToInvId[suffix];
      const inv = invoices[invId];
      const sim = partySimilarity(p.counterparty, inv.customer_name);
      const np = normParty(p.counterparty);
      if (np && !learnedAliases[np]) learnedAliases[np] = inv.customer_name;
      p.matched_invoice_id = invId;
      p.match_method = p.reference.toUpperCase().includes(invId) ? "EXACT_REF" : "SHORT_REF";
      p.match_confidence = round2(Math.max(0.9, sim));
      const fxNote =
        p.currency === "ZiG"
          ? `Converted ${p.original_amount.toFixed(2)} ${p.currency} @ ${p.fx_rate.toFixed(4)} ZiG/USD (${p.fx_rate_date}) = $${p.amount_usd.toFixed(2)} USD`
          : `$${p.amount_usd.toFixed(2)} USD (day rate ${p.fx_rate.toFixed(4)} ZiG/USD)`;
      p.match_why = `Reference '${p.reference || p.description}' matched ${invId} (${inv.customer_name}); name similarity ${(sim * 100).toFixed(0)}%. ${fxNote}.`;
      inv.paid_usd = round2(inv.paid_usd + p.amount_usd);
      inv.matched_payments.push(p.payment_id);
      inv.match_why.push(`${p.payment_id} (${p.source}, ${p.date}): ${p.match_why}`);
    }
  }

  const invValues = Object.values(invoices);
  for (const p of activeReceipts) {
    if (p.is_duplicate || p.matched_invoice_id) continue;
    let bestInv = null;
    let bestScore = 0;
    let bestSim = 0;
    const aliasTarget = learnedAliases[normParty(p.counterparty)];

    for (const inv of invValues) {
      let sim = partySimilarity(p.counterparty, inv.customer_name);
      if (aliasTarget && inv.customer_name === aliasTarget) sim = Math.max(sim, 0.96);
      if (sim < 0.68) continue;
      const remaining = round2(inv.expected_usd - inv.paid_usd);
      let amtScore = 0;
      if (remaining > 0.5) {
        const diff = Math.abs(remaining - p.amount_usd);
        if (diff <= 1.0) amtScore = 0.35;
        else if (p.amount_usd < remaining) amtScore = 0.22;
        else amtScore = 0.08;
      }
      const dateBonus = p.date >= inv.invoice_date ? 0.05 : -0.05;
      const score = sim + amtScore + dateBonus;
      if (score > bestScore) {
        bestScore = score;
        bestInv = inv;
        bestSim = sim;
      }
    }

    if (bestInv && bestSim >= 0.72) {
      p.matched_invoice_id = bestInv.invoice_id;
      p.match_method = "FUZZY_CUSTOMER";
      p.match_confidence = round2(Math.min(0.95, bestSim));
      const fxNote =
        p.currency === "ZiG"
          ? `Converted ${p.original_amount.toFixed(2)} ${p.currency} @ ${p.fx_rate.toFixed(4)} ZiG/USD (${p.fx_rate_date}) = $${p.amount_usd.toFixed(2)} USD`
          : `$${p.amount_usd.toFixed(2)} USD (day rate ${p.fx_rate.toFixed(4)} ZiG/USD)`;
      p.match_why = `Fuzzy customer match '${p.counterparty}' -> '${bestInv.customer_name}' (${(bestSim * 100).toFixed(0)}%) with ref '${p.reference || "NONE"}'. ${fxNote}.`;
      bestInv.paid_usd = round2(bestInv.paid_usd + p.amount_usd);
      bestInv.matched_payments.push(p.payment_id);
      bestInv.match_why.push(`${p.payment_id} (${p.source}, ${p.date}): ${p.match_why}`);
    } else {
      p.match_method = "NO_INVOICE";
      p.match_why = `No matching invoice found for '${p.counterparty}' (ref '${p.reference || "NONE"}', $${p.amount_usd.toFixed(2)} USD on ${p.date}).`;
    }
  }

  const TOLERANCE_USD = 1.0;
  for (const inv of invValues) {
    inv.balance_usd = round2(inv.expected_usd - inv.paid_usd);
    if (inv.paid_usd <= 0.01) inv.status = "UNPAID";
    else if (Math.abs(inv.balance_usd) <= TOLERANCE_USD) inv.status = "PAID";
    else if (inv.balance_usd > TOLERANCE_USD) inv.status = "UNDERPAID";
    else inv.status = "OVERPAID";
  }

  const problems = [];
  for (const inv of invValues) {
    if (inv.status === "UNPAID" || inv.status === "UNDERPAID" || inv.status === "OVERPAID") {
      const diffUsd = round2(Math.abs(inv.balance_usd));
      let reason =
        inv.status === "UNPAID"
          ? "No valid settled payments matched"
          : inv.status === "UNDERPAID"
            ? `Shortfall of $${diffUsd.toFixed(2)} USD (paid $${inv.paid_usd.toFixed(2)} of $${inv.expected_usd.toFixed(2)} USD)`
            : `Overpaid by $${diffUsd.toFixed(2)} USD (paid $${inv.paid_usd.toFixed(2)} vs $${inv.expected_usd.toFixed(2)} USD)`;
      if (inv.match_why.some((w) => w.toLowerCase().includes("reversed"))) {
        reason += " [includes reversed payment]";
      }
      problems.push({
        category: inv.status,
        record_id: inv.invoice_id,
        date: inv.invoice_date,
        party: inv.customer_name,
        currency: inv.currency,
        original_amount: inv.original_amount,
        fx_rate: inv.fx_rate,
        amount_usd: diffUsd,
        expected_usd: inv.expected_usd,
        paid_usd: inv.paid_usd,
        reason,
        linked_ids: inv.matched_payments.length ? inv.matched_payments.join(", ") : "-",
      });
    }
  }

  for (const p of payments) {
    if (p.is_duplicate) {
      problems.push({
        category: "DUPLICATE",
        record_id: p.payment_id,
        date: p.date,
        party: p.counterparty,
        currency: p.currency,
        original_amount: p.original_amount,
        fx_rate: p.fx_rate,
        amount_usd: Math.abs(p.amount_usd),
        expected_usd: null,
        paid_usd: Math.abs(p.amount_usd),
        reason: p.match_why,
        linked_ids: p.duplicate_of || "-",
      });
    } else if (p.kind === "FEE") {
      problems.push({
        category: "FEE",
        record_id: p.payment_id,
        date: p.date,
        party: p.counterparty || p.description,
        currency: p.currency,
        original_amount: p.original_amount,
        fx_rate: p.fx_rate,
        amount_usd: Math.abs(p.amount_usd),
        expected_usd: null,
        paid_usd: null,
        reason: `${p.source} transaction fee (${p.original_amount.toFixed(2)} ${p.currency} @ ${p.fx_rate.toFixed(4)})`,
        linked_ids: "-",
      });
    } else if (p.kind === "REVERSAL") {
      problems.push({
        category: "REVERSAL",
        record_id: p.payment_id,
        date: p.date,
        party: p.counterparty,
        currency: p.currency,
        original_amount: p.original_amount,
        fx_rate: p.fx_rate,
        amount_usd: Math.abs(p.amount_usd),
        expected_usd: null,
        paid_usd: null,
        reason: p.match_why || `Reversal on ${p.date}`,
        linked_ids: p.matched_invoice_id || "-",
      });
    } else if (p.kind === "RECEIPT" && !p.is_reversed && p.match_method === "NO_INVOICE") {
      problems.push({
        category: "NO_INVOICE",
        record_id: p.payment_id,
        date: p.date,
        party: p.counterparty,
        currency: p.currency,
        original_amount: p.original_amount,
        fx_rate: p.fx_rate,
        amount_usd: Math.abs(p.amount_usd),
        expected_usd: null,
        paid_usd: Math.abs(p.amount_usd),
        reason: p.match_why,
        linked_ids: "-",
      });
    }
  }

  const rateVals = Object.values(rates);
  const summary = {
    total_invoices: invValues.length,
    paid_invoices: invValues.filter((i) => i.status === "PAID").length,
    unpaid_invoices: invValues.filter((i) => i.status === "UNPAID").length,
    underpaid_invoices: invValues.filter((i) => i.status === "UNDERPAID").length,
    overpaid_invoices: invValues.filter((i) => i.status === "OVERPAID").length,
    split_paid_invoices: invValues.filter((i) => i.matched_payments.length > 1).length,
    total_expected_usd: round2(invValues.reduce((s, i) => s + i.expected_usd, 0)),
    total_matched_usd: round2(invValues.reduce((s, i) => s + i.paid_usd, 0)),
    total_payments: payments.length,
    duplicate_count: problems.filter((pr) => pr.category === "DUPLICATE").length,
    fee_count: problems.filter((pr) => pr.category === "FEE").length,
    fee_total_usd: round2(problems.filter((pr) => pr.category === "FEE").reduce((s, pr) => s + pr.amount_usd, 0)),
    reversal_count: problems.filter((pr) => pr.category === "REVERSAL").length,
    no_invoice_count: problems.filter((pr) => pr.category === "NO_INVOICE").length,
    outgoing_expense_count: payments.filter((p) => p.kind === "OUTGOING_EXPENSE").length,
    total_problems: problems.length,
    rate_count: rateVals.length,
    rate_min: rateVals.length ? round4(Math.min(...rateVals)) : 0,
    rate_max: rateVals.length ? round4(Math.max(...rateVals)) : 0,
    rate_latest: sortedDates.length ? round4(rates[sortedDates[sortedDates.length - 1]]) : 0,
    rate_latest_date: sortedDates.length ? sortedDates[sortedDates.length - 1] : "",
  };

  return {
    summary,
    rates: sortedDates.map((d) => ({ date: d, zig_per_usd: rates[d] })),
    invoices: invValues,
    payments,
    problems,
  };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { reconcileStage1FromCSV };
}
