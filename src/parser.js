(function (global) {
  'use strict';

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isValidYMD(year, month, day) {
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
    if (year < 1850 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
    const d = new Date(Date.UTC(year, month - 1, day));
    return (
      d.getUTCFullYear() === year &&
      d.getUTCMonth() === month - 1 &&
      d.getUTCDate() === day
    );
  }

  function parseDateFlexible(raw) {
    if (raw === null || raw === undefined || raw === '') {
      return { iso: null, format: 'missing', valid: false, timestamp: null, raw: raw };
    }
    const str = String(raw).trim();

    // ISO YYYY-MM-DD
    let m = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (m) {
      const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      if (isValidYMD(y, mo, d)) {
        return {
          iso: str,
          format: 'ISO (YYYY-MM-DD)',
          valid: true,
          timestamp: Date.UTC(y, mo - 1, d),
          raw: str
        };
      }
      return { iso: null, format: 'invalid-calendar-date', valid: false, timestamp: null, raw: str };
    }

    // DD/MM/YYYY or DD-MM-YYYY
    m = str.match(/^(\d{1,2})([\/-])(\d{1,2})\2(\d{4})$/);
    if (m) {
      const d = Number(m[1]), mo = Number(m[3]), y = Number(m[4]);
      const sep = m[2];
      if (isValidYMD(y, mo, d)) {
        const iso = `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const ambiguous = d <= 12 && mo <= 12 && d !== mo;
        return {
          iso,
          format: sep === '/' ? 'DD/MM/YYYY' : 'DD-MM-YYYY',
          valid: true,
          nonIso: true,
          ambiguous,
          timestamp: Date.UTC(y, mo - 1, d),
          raw: str
        };
      }
      return { iso: null, format: 'invalid-calendar-date', valid: false, timestamp: null, raw: str };
    }

    // Fallback: YYYY/MM/DD
    m = str.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
    if (m) {
      const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
      if (isValidYMD(y, mo, d)) {
        const iso = `${String(y).padStart(4, '0')}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        return {
          iso,
          format: 'YYYY/MM/DD',
          valid: true,
          nonIso: true,
          timestamp: Date.UTC(y, mo - 1, d),
          raw: str
        };
      }
      return { iso: null, format: 'invalid-calendar-date', valid: false, timestamp: null, raw: str };
    }

    return { iso: null, format: 'unrecognized', valid: false, timestamp: null, raw: str };
  }

  function daysBetween(tsA, tsB) {
    if (tsA === null || tsB === null) return null;
    return Math.round((tsB - tsA) / (1000 * 60 * 60 * 24));
  }

  function parseUnit(rawUnit) {
    if (rawUnit === null || rawUnit === undefined || String(rawUnit).trim() === '') {
      return { key: null, label: 'missing', toLakhs: null, valid: false };
    }
    const u = String(rawUnit).trim().toLowerCase();
    if (['rupee', 'rupees', 'rs', 'rs.', 'inr', '₹'].includes(u)) {
      return { key: 'rupees', label: 'rupees', toLakhs: 1 / 100000, valid: true };
    }
    if (['thousand', 'thousands', 'k'].includes(u)) {
      return { key: 'thousands', label: 'thousands', toLakhs: 1 / 100, valid: true };
    }
    if (['lakh', 'lakhs', 'lac', 'lacs', 'l'].includes(u)) {
      return { key: 'lakhs', label: 'lakhs', toLakhs: 1, valid: true };
    }
    if (['crore', 'crores', 'cr', 'cr.'].includes(u)) {
      return { key: 'crores', label: 'crores', toLakhs: 100, valid: true };
    }
    return { key: u, label: u, toLakhs: null, valid: false };
  }

  function parseFinancialYear(fy) {
    if (!fy || typeof fy !== 'string') return null;
    const trimmed = fy.trim();
    const m = trimmed.match(/^(\d{4})-(\d{2}|\d{4})$/);
    if (!m) return null;
    const startYear = Number(m[1]);
    const endRaw = m[2].length === 2 ? Number(String(startYear).slice(0, 2) + m[2]) : Number(m[2]);
    if (endRaw !== startYear + 1) return null;
    return {
      key: `${startYear}-${String(endRaw % 100).padStart(2, '0')}`,
      startYear,
      endYear: endRaw,
      shortLabel: `FY '${String(endRaw % 100).padStart(2, '0')}`
    };
  }

  function makeFY(startYear) {
    const endYear = startYear + 1;
    return `${startYear}-${String(endYear % 100).padStart(2, '0')}`;
  }

  function formatDateIN(iso) {
    if (!iso) return 'Unknown date';
    const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return String(iso);
    const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    return `${d} ${MONTHS[mo - 1]} ${y}`;
  }

  function formatNumberIN(value, maxDecimals) {
    if (value === null || value === undefined || !Number.isFinite(value)) return '—';
    const decimals = typeof maxDecimals === 'number' ? maxDecimals : 2;
    return new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    }).format(value);
  }

  function formatMoneyFromLakhs(lakhs, unitMode, showSign) {
    if (lakhs === null || lakhs === undefined || !Number.isFinite(lakhs)) return '—';
    const abs = Math.abs(lakhs);
    const prefix = lakhs < 0 ? '−' : showSign && lakhs > 0 ? '+' : '';

    if (unitMode === 'rupees') {
      return `${prefix}₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(abs * 100000))}`;
    }
    if (unitMode === 'crores') {
      const decimals = abs >= 100 ? 1 : abs >= 1 ? 2 : 3;
      return `${prefix}₹${formatNumberIN(abs / 100, decimals)} Cr`;
    }
    if (unitMode === 'lakhs') {
      const decimals = abs >= 1000 ? 0 : abs >= 100 ? 1 : 2;
      return `${prefix}₹${formatNumberIN(abs, decimals)} L`;
    }
    // Auto mode: Crores for >= ₹1 Cr (100 L), Lakhs for >= ₹1 L, Rupees below
    if (abs >= 100) {
      return `${prefix}₹${formatNumberIN(abs / 100, 2)} Cr`;
    }
    if (abs >= 1) {
      return `${prefix}₹${formatNumberIN(abs, abs >= 10 ? 1 : 2)} L`;
    }
    return `${prefix}₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(abs * 100000))}`;
  }

  function formatINR(rupees) {
    if (rupees === null || rupees === undefined || !Number.isFinite(rupees)) return '—';
    return formatMoneyFromLakhs(rupees / 100000, 'auto', false);
  }

  function formatExactINR(rupees) {
    if (rupees === null || rupees === undefined || !Number.isFinite(rupees)) return '—';
    const sign = rupees < 0 ? '−' : '';
    return `${sign}₹${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.round(Math.abs(rupees)))}`;
  }

  function extractNumericId(id) {
    if (!id || typeof id !== 'string') return null;
    const m = id.match(/^([A-Za-z]*)(\d+)$/);
    if (!m) return null;
    return { prefix: m[1].toUpperCase(), num: Number(m[2]) };
  }

  function canonicalRawValue(val) {
    return val === undefined ? null : val;
  }

  function isFiniteNumber(val) {
    return typeof val === 'number' && Number.isFinite(val);
  }

  function normalizeFormName(form) {
    if (!form || typeof form !== 'string') return 'Unknown';
    return form.trim();
  }

  function classifyForm(form) {
    const f = normalizeFormName(form).toLowerCase();
    if (f.includes('incorporat')) return 'incorporation';
    if (f.includes('account') || f.includes('financial') || f.includes('aoc')) return 'accounts';
    if (f.includes('annual return') || f.includes('mgt-7') || f === 'return') return 'annual_return';
    if (f.includes('allotment') || f.includes('share')) return 'share_allotment';
    if (f.includes('loan') && f.includes('repa')) return 'loan_repaid';
    if (f.includes('loan') && (f.includes('regist') || f.includes('creat') || f.includes('charge'))) return 'loan_registered';
    if (f.includes('director') && (f.includes('left') || f.includes('resign') || f.includes('cessation'))) return 'director_left';
    if (f.includes('director') && (f.includes('join') || f.includes('appoint'))) return 'director_joined';
    return 'other';
  }

  function validateAndAnalyze(input) {
    // Stage 1: Parse JSON safely
    let parsed;
    if (typeof input === 'string') {
      const trimmed = input.trim();
      if (!trimmed) {
        return {
          status: 'empty',
          errorTitle: 'No data provided yet',
          errorMessage: 'Paste a company filings JSON object or upload a .json file to generate the company story.',
          errorHint: 'Try loading the official Tarangini Packaging sample or any of the test datasets.',
          company: '',
          note: '',
          issues: [],
          filings: []
        };
      }
      try {
        parsed = JSON.parse(trimmed);
      } catch (err) {
        const msg = err && err.message ? err.message : 'Invalid JSON syntax';
        return {
          status: 'syntax_error',
          errorTitle: 'We couldn’t parse that JSON',
          errorMessage: msg,
          errorHint: 'Check for trailing commas, missing quotes, or unclosed brackets/braces.',
          company: '',
          note: '',
          issues: [],
          filings: []
        };
      }
    } else if (input === null || input === undefined) {
      return {
        status: 'empty',
        errorTitle: 'No data provided yet',
        errorMessage: 'The input is empty. Upload or paste a valid filings JSON payload to begin.',
        errorHint: 'Expected shape: { "company": "...", "filings": [ ... ] }',
        company: '',
        note: '',
        issues: [],
        filings: []
      };
    } else {
      parsed = input;
    }

    // Stage 2: Root shape validation (allow either { filings: [...] } or raw array [...])
    let company = 'Unnamed Company';
    let note = '';
    let rawFilings;

    if (Array.isArray(parsed)) {
      rawFilings = parsed;
      company = 'Uploaded Company (name not provided)';
    } else if (parsed && typeof parsed === 'object') {
      company = typeof parsed.company === 'string' && parsed.company.trim()
        ? parsed.company.trim()
        : 'Unnamed Company';
      note = typeof parsed.note === 'string' ? parsed.note.trim() : '';
      if (!Array.isArray(parsed.filings)) {
        return {
          status: 'schema_error',
          errorTitle: 'Unexpected JSON structure',
          errorMessage: 'Expected a "filings" array at the top level (or a JSON array of filing objects).',
          errorHint: 'Example: { "company": "Example Pvt Ltd", "filings": [ { "id": "S1001", "form": "Incorporation", "filed": "2020-01-01" } ] }',
          company,
          note,
          issues: [],
          filings: []
        };
      }
      rawFilings = parsed.filings;
    } else {
      return {
        status: 'schema_error',
        errorTitle: 'Unexpected JSON value',
        errorMessage: `Expected a JSON object or array, but received ${typeof parsed}.`,
        errorHint: 'Load the official sample JSON to inspect the expected format.',
        company: '',
        note: '',
        issues: [],
        filings: []
      };
    }

    if (rawFilings.length === 0) {
      return {
        status: 'empty_filings',
        errorTitle: 'No filings on record',
        errorMessage: `${company} has an empty filings list (0 records). There is no financial history or timeline to chart yet.`,
        errorHint: 'Add at least one filing object (such as Incorporation or Accounts), or switch to a sample dataset.',
        company,
        note,
        issues: [],
        filings: [],
        stats: {
          rawCount: 0,
          uniqueCount: 0,
          activeCount: 0,
          removedCount: 0,
          supersededCount: 0,
          invalidCount: 0,
          accountsCount: 0,
          missingFYCount: 0
        }
      };
    }

    // Stage 3: Normalize each record & catch row-level validation issues
    const issues = [];
    const normalizedRows = [];
    let invalidCount = 0;

    rawFilings.forEach((rec, index) => {
      if (!rec || typeof rec !== 'object' || Array.isArray(rec)) {
        invalidCount++;
        issues.push({
          id: `invalid-row-${index}`,
          category: 'validation',
          severity: 'warning',
          bucket: 'normalized',
          title: `Malformed entry skipped (row #${index + 1})`,
          filingIds: [],
          what: `Record at index ${index} is ${rec === null ? 'null' : Array.isArray(rec) ? 'an array' : typeof rec} instead of a filing object.`,
          how: 'Skipped this entry during analysis while keeping all valid records.',
          rawPreview: String(rec),
          interpretedPreview: 'Excluded',
          check: 'Review the upstream JSON export for null or corrupted array items.'
        });
        return;
      }

      const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : null;
      const form = normalizeFormName(rec.form);
      const formType = classifyForm(form);
      const dateInfo = parseDateFlexible(rec.filed);
      const fyInfo = parseFinancialYear(rec.financial_year);
      const noteText = typeof rec.note === 'string' ? rec.note.trim() : '';

      const rowWarnings = [];

      if (!id) {
        rowWarnings.push('Missing filing ID');
      }
      if (!dateInfo.valid) {
        rowWarnings.push(`Invalid date: ${dateInfo.raw ?? 'missing'}`);
      }
      if (dateInfo.nonIso) {
        rowWarnings.push(`Non-ISO date (${dateInfo.format})`);
      }

      const row = {
        rowIndex: index,
        id: id || `UNID-${index + 1}`,
        hasRealId: Boolean(id),
        form,
        formType,
        filedRaw: rec.filed ?? null,
        filedIso: dateInfo.iso,
        filedTs: dateInfo.timestamp,
        dateInfo,
        financialYear: fyInfo ? fyInfo.key : (rec.financial_year ? String(rec.financial_year) : null),
        fyInfo,
        note: noteText,
        raw: rec,
        status: 'active', // 'active' | 'duplicate_removed' | 'superseded' | 'invalid'
        statusReason: null,
        flags: [],
        warnings: rowWarnings
      };

      // Accounts-specific normalization
      if (formType === 'accounts') {
        const unitInfo = parseUnit(rec.unit);
        const revOk = isFiniteNumber(rec.revenue);
        const profOk = isFiniteNumber(rec.profit);

        row.unitInfo = unitInfo;
        row.revenueRaw = rec.revenue;
        row.profitRaw = rec.profit;
        row.revenueValid = revOk;
        row.profitValid = profOk;

        if (!unitInfo.valid) {
          row.warnings.push(`Unknown or missing unit "${rec.unit ?? ''}"`);
          issues.push({
            id: `unit-invalid-${row.id}-${index}`,
            category: 'validation',
            severity: 'critical',
            bucket: 'critical',
            title: `Unknown currency unit in ${row.id} (${row.financialYear || 'no FY'})`,
            filingIds: [row.id],
            what: `Accounts filing ${row.id} uses unit "${rec.unit ?? 'missing'}", which cannot be converted reliably to ₹ Lakhs or Crores.`,
            how: 'Excluded from scaled financial charts rather than guessing an unknown multiplier. Record kept in the audit ledger.',
            rawPreview: `Revenue: ${rec.revenue}, Profit: ${rec.profit}, Unit: ${rec.unit ?? 'missing'}`,
            interpretedPreview: 'Held out of charts',
            check: 'Verify the stated unit on the original AOC-4 / financial statements PDF.'
          });
        }

        if (!revOk || !profOk) {
          row.warnings.push('Non-numeric revenue or profit');
          issues.push({
            id: `num-invalid-${row.id}-${index}`,
            category: 'validation',
            severity: 'critical',
            bucket: 'critical',
            title: `Invalid numeric figures in ${row.id} (${row.financialYear || 'no FY'})`,
            filingIds: [row.id],
            what: `Expected numeric values for revenue and profit, received revenue=${JSON.stringify(rec.revenue)}, profit=${JSON.stringify(rec.profit)}.`,
            how: 'Replaced invalid metrics with null so totals and growth rates are not corrupted with NaN.',
            rawPreview: `revenue: ${JSON.stringify(rec.revenue)}, profit: ${JSON.stringify(rec.profit)}`,
            interpretedPreview: 'Skipped invalid metric(s)',
            check: 'Check the source OCR/extraction pipeline for text or formatting artifacts.'
          });
        }

        row.revenueLakhsRaw = unitInfo.valid && revOk ? rec.revenue * unitInfo.toLakhs : null;
        row.profitLakhsRaw = unitInfo.valid && profOk ? rec.profit * unitInfo.toLakhs : null;
        row.revenueLakhs = row.revenueLakhsRaw;
        row.profitLakhs = row.profitLakhsRaw;
        row.marginPct =
          row.revenueLakhsRaw !== null && row.revenueLakhsRaw !== 0 && row.profitLakhsRaw !== null
            ? (row.profitLakhsRaw / row.revenueLakhsRaw) * 100
            : null;
      }

      if (formType === 'incorporation') {
        row.directors = Array.isArray(rec.directors)
          ? rec.directors.filter(d => typeof d === 'string' && d.trim()).map(d => d.trim())
          : [];
        row.capitalInr = isFiniteNumber(rec.capital_inr) ? rec.capital_inr : null;
      }

      if (formType === 'annual_return') {
        row.shareholders = isFiniteNumber(rec.shareholders) ? rec.shareholders : null;
      }

      if (formType === 'share_allotment') {
        row.shares = isFiniteNumber(rec.shares) ? rec.shares : null;
        row.raisedInr = isFiniteNumber(rec.raised_inr) ? rec.raised_inr : null;
        row.pricePerShare =
          row.shares && row.shares > 0 && row.raisedInr !== null
            ? row.raisedInr / row.shares
            : null;
      }

      if (formType === 'loan_registered' || formType === 'loan_repaid') {
        row.lender = typeof rec.lender === 'string' && rec.lender.trim() ? rec.lender.trim() : 'Unspecified lender';
        row.amountInr = isFiniteNumber(rec.amount_inr) ? rec.amount_inr : null;
      }

      if (formType === 'director_joined' || formType === 'director_left') {
        row.directorName = typeof rec.name === 'string' && rec.name.trim() ? rec.name.trim() : 'Unnamed director';
      }

      if (!id) {
        issues.push({
          id: `missing-id-${index}`,
          category: 'validation',
          severity: 'warning',
          bucket: 'normalized',
          title: `Missing filing ID on row #${index + 1}`,
          filingIds: [row.id],
          what: `${row.form} filing (${row.financialYear || row.filedIso || 'no date'}) has no "id" field.`,
          how: `Assigned a synthetic placeholder ID "${row.id}" so it can be tracked and referenced cleanly.`,
          rawPreview: 'id: missing',
          interpretedPreview: `id: ${row.id} (synthetic)`,
          check: 'Match with the MCA SRN (Service Request Number) in the source registry.'
        });
      }

      if (!dateInfo.valid) {
        issues.push({
          id: `bad-date-${row.id}-${index}`,
          category: 'validation',
          severity: 'warning',
          bucket: 'critical',
          title: `Unusable filing date in ${row.id}`,
          filingIds: [row.id],
          what: `Filing ${row.id} (${row.form}) contains date "${dateInfo.raw ?? 'missing'}", which is not a valid calendar date.`,
          how: 'Kept the record visible in the ledger and timeline with "Unknown date" instead of crashing or guessing.',
          rawPreview: `filed: ${JSON.stringify(rec.filed)}`,
          interpretedPreview: 'filed: Unknown date',
          check: 'Verify the actual filing date on the MCA receipt / SRN challan.'
        });
      }

      normalizedRows.push(row);
    });

    // Stage 4: Check mixed date formats across dataset
    const nonIsoRows = normalizedRows.filter(r => r.dateInfo && r.dateInfo.nonIso);
    const isoRows = normalizedRows.filter(r => r.dateInfo && r.dateInfo.valid && !r.dateInfo.nonIso);
    if (nonIsoRows.length > 0) {
      const sampleRow = nonIsoRows[0];
      const formats = Array.from(new Set(nonIsoRows.map(r => r.dateInfo.format)));
      issues.push({
        id: 'mixed-date-formats',
        category: 'format',
        severity: 'info',
        bucket: 'normalized',
        title: `Mixed date format${nonIsoRows.length > 1 ? 's' : ''} standardized (${nonIsoRows.length} row${nonIsoRows.length > 1 ? 's' : ''})`,
        filingIds: Array.from(new Set(nonIsoRows.map(r => r.id))).slice(0, 8),
        what: `Found ${nonIsoRows.length} filing${nonIsoRows.length > 1 ? 's' : ''} written in ${formats.join(', ')} alongside ${isoRows.length} ISO YYYY-MM-DD date${isoRows.length === 1 ? '' : 's'} (e.g., "${sampleRow.filedRaw}" in ${sampleRow.id}).`,
        how: `Parsed strictly using Indian day-first convention (DD/MM/YYYY) and normalized internally to ISO YYYY-MM-DD for accurate sorting and day-count math.`,
        rawPreview: nonIsoRows.slice(0, 3).map(r => `${r.id}: "${r.filedRaw}"`).join(' · '),
        interpretedPreview: nonIsoRows.slice(0, 3).map(r => `${r.id}: ${r.filedIso}`).join(' · '),
        check: 'Standardize upstream export dates to ISO 8601 (YYYY-MM-DD) to avoid day/month ambiguity when day ≤ 12.'
      });
    }

    // Stage 5: Deduplication (same real filing ID)
    const idGroups = new Map();
    normalizedRows.forEach(row => {
      if (!row.hasRealId) return;
      if (!idGroups.has(row.id)) idGroups.set(row.id, []);
      idGroups.get(row.id).push(row);
    });

    const dupExactCount = { total: 0 };
    idGroups.forEach((group, id) => {
      if (group.length < 2) return;

      // Compare core content signature
      const signature = r =>
        JSON.stringify({
          form: r.formType,
          date: r.filedIso || r.filedRaw,
          fy: r.financialYear,
          rev: r.formType === 'accounts' ? r.revenueLakhsRaw : null,
          prof: r.formType === 'accounts' ? r.profitLakhsRaw : null,
          amt: r.amountInr ?? r.raisedInr ?? r.capitalInr ?? null,
          sh: r.shareholders ?? null,
          dir: r.directorName ?? null
        });

      const uniqueSigs = new Set(group.map(signature));

      if (uniqueSigs.size === 1) {
        // Exact duplicate: prefer ISO date format, else earliest valid row
        const sorted = [...group].sort((a, b) => {
          const aIso = a.dateInfo.valid && !a.dateInfo.nonIso ? 0 : 1;
          const bIso = b.dateInfo.valid && !b.dateInfo.nonIso ? 0 : 1;
          if (aIso !== bIso) return aIso - bIso;
          return a.rowIndex - b.rowIndex;
        });
        const keeper = sorted[0];
        keeper.flags.push('deduplicated');
        const removed = sorted.slice(1);
        removed.forEach(r => {
          r.status = 'duplicate_removed';
          r.statusReason = `Exact duplicate of ${keeper.id} (filed "${r.filedRaw}")`;
          dupExactCount.total++;
        });

        const diffDateText = removed.some(r => r.filedRaw !== keeper.filedRaw)
          ? ` — written in two different date formats (${group.map(g => `"${g.filedRaw}"`).join(' and ')})`
          : '';

        issues.push({
          id: `dup-exact-${id}`,
          category: 'duplicate',
          severity: 'warning',
          bucket: 'normalized',
          title: `Duplicate filing ID ${id} removed (${removed.length} duplicate${removed.length > 1 ? 's' : ''})`,
          filingIds: [id],
          what: `Filing ${id} (${keeper.form}${keeper.financialYear ? `, FY ${keeper.financialYear}` : ''}) appeared ${group.length} times with identical normalized figures${diffDateText}.`,
          how: `Kept the clean canonical record (${keeper.filedIso || keeper.filedRaw}, preferring ISO date format) and excluded the duplicate${removed.length > 1 ? 's' : ''} from counts and charts. Removed copy remains visible in the audit ledger.`,
          rawPreview: `${group.length} rows sharing ID ${id}`,
          interpretedPreview: `1 canonical row kept (${keeper.filedIso || keeper.filedRaw})`,
          check: 'No action needed once confirmed; deduplicate by SRN during data ingestion.'
        });
      } else {
        // Conflicting duplicate IDs! Keep latest valid date and flag loudly
        const sorted = [...group].sort((a, b) => (b.filedTs || 0) - (a.filedTs || 0));
        const keeper = sorted[0];
        keeper.flags.push('conflicting-id');
        sorted.slice(1).forEach(r => {
          r.status = 'superseded';
          r.statusReason = `Conflicting record sharing ID ${id} — kept latest date`;
          r.flags.push('conflicting-id');
        });
        issues.push({
          id: `dup-conflict-${id}`,
          category: 'duplicate',
          severity: 'critical',
          bucket: 'critical',
          title: `Conflicting records share filing ID ${id}`,
          filingIds: [id],
          what: `ID ${id} appeared ${group.length} times with DIFFERENT values or filing dates.`,
          how: `Retained the most recently dated row (${keeper.filedIso || 'unknown'}) as active and marked the others as superseded so numbers are not double-counted.`,
          rawPreview: group.map(g => `${g.filedIso || g.filedRaw}: rev=${g.revenueRaw ?? g.amountInr ?? '—'}`).join(' vs '),
          interpretedPreview: `Active: ${keeper.filedIso || keeper.filedRaw}`,
          check: 'Inspect both rows against the MCA portal — a filing ID / SRN should uniquely identify one submission.'
        });
      }
    });

    // Stage 6: Handle revised / multiple Accounts filings for the same FY
    const accountsByFY = new Map();
    normalizedRows
      .filter(r => r.status === 'active' && r.formType === 'accounts' && r.fyInfo)
      .forEach(r => {
        const key = r.fyInfo.key;
        if (!accountsByFY.has(key)) accountsByFY.set(key, []);
        accountsByFY.get(key).push(r);
      });

    const supersededCount = { total: 0 };
    const revisionDiffs = [];

    accountsByFY.forEach((group, fy) => {
      if (group.length < 2) return;
      // Sort chronologically ascending; prefer "revised" note or latest date as canonical
      const sorted = [...group].sort((a, b) => {
        const aRev = /revis/i.test(a.note) ? 1 : 0;
        const bRev = /revis/i.test(b.note) ? 1 : 0;
        if ((a.filedTs || 0) !== (b.filedTs || 0)) return (a.filedTs || 0) - (b.filedTs || 0);
        if (aRev !== bRev) return aRev - bRev;
        return a.rowIndex - b.rowIndex;
      });

      const canonical = sorted[sorted.length - 1];
      const originals = sorted.slice(0, -1);
      const prev = originals[originals.length - 1];

      const revDelta =
        canonical.revenueLakhsRaw !== null && prev.revenueLakhsRaw !== null
          ? canonical.revenueLakhsRaw - prev.revenueLakhsRaw
          : null;
      const revDeltaPct =
        revDelta !== null && prev.revenueLakhsRaw
          ? (revDelta / Math.abs(prev.revenueLakhsRaw)) * 100
          : null;
      const profDelta =
        canonical.profitLakhsRaw !== null && prev.profitLakhsRaw !== null
          ? canonical.profitLakhsRaw - prev.profitLakhsRaw
          : null;
      const profDeltaPct =
        profDelta !== null && prev.profitLakhsRaw
          ? (profDelta / Math.abs(prev.profitLakhsRaw)) * 100
          : null;
      const gapDays = daysBetween(prev.filedTs, canonical.filedTs);

      canonical.flags.push('revised');
      canonical.revisionInfo = {
        previousId: prev.id,
        previousDate: prev.filedIso,
        previousRevenueLakhs: prev.revenueLakhsRaw,
        previousProfitLakhs: prev.profitLakhsRaw,
        revDeltaLakhs: revDelta,
        revDeltaPct,
        profDeltaLakhs: profDelta,
        profDeltaPct,
        gapDays
      };

      originals.forEach(orig => {
        orig.status = 'superseded';
        orig.statusReason = `Superseded by ${canonical.id}${canonical.note ? ` (${canonical.note})` : ''} on ${formatDateIN(canonical.filedIso)}`;
        orig.flags.push('superseded');
        supersededCount.total++;
      });

      revisionDiffs.push({ fy, canonical, prev, gapDays, revDelta, revDeltaPct, profDelta, profDeltaPct });

      const deltaParts = [];
      if (revDelta !== null) {
        deltaParts.push(`Revenue ${formatMoneyFromLakhs(prev.revenueLakhsRaw, 'lakhs')} → ${formatMoneyFromLakhs(canonical.revenueLakhsRaw, 'lakhs')} (${revDelta >= 0 ? '+' : '−'}${formatNumberIN(Math.abs(revDelta), 1)} L${revDeltaPct !== null ? `, ${revDeltaPct >= 0 ? '+' : ''}${revDeltaPct.toFixed(1)}%` : ''})`);
      }
      if (profDelta !== null) {
        deltaParts.push(`Profit ${formatMoneyFromLakhs(prev.profitLakhsRaw, 'lakhs')} → ${formatMoneyFromLakhs(canonical.profitLakhsRaw, 'lakhs')} (${profDelta >= 0 ? '+' : '−'}${formatNumberIN(Math.abs(profDelta), 1)} L${profDeltaPct !== null ? `, ${profDeltaPct >= 0 ? '+' : ''}${profDeltaPct.toFixed(1)}%` : ''})`);
      }

      issues.push({
        id: `revised-${fy}`,
        category: 'revision',
        severity: 'warning',
        bucket: 'normalized',
        title: `Revised Accounts for FY ${fy} (${prev.id} → ${canonical.id})`,
        filingIds: [...originals.map(o => o.id), canonical.id],
        what: `Two Accounts filings exist for FY ${fy}. ${canonical.id} (${canonical.note || 'later filing'}) was filed ${gapDays !== null ? `${gapDays} days after ` : 'after '}${prev.id}. ${deltaParts.join('; ')}.`,
        how: `Used the latest filing (${canonical.id}, filed ${formatDateIN(canonical.filedIso)}) for all charts and totals. Preserved ${prev.id} in the audit trail and chart tooltip so you can compare original vs revised figures.`,
        rawPreview: `${prev.id}: ${formatMoneyFromLakhs(prev.revenueLakhsRaw, 'lakhs')} rev / ${formatMoneyFromLakhs(prev.profitLakhsRaw, 'lakhs')} profit`,
        interpretedPreview: `${canonical.id}: ${formatMoneyFromLakhs(canonical.revenueLakhsRaw, 'lakhs')} rev / ${formatMoneyFromLakhs(canonical.profitLakhsRaw, 'lakhs')} profit`,
        check: 'Review the revision note/board resolution (AOC-4 revision) to understand why revenue increased while profit adjusted.'
      });
    });

    // Stage 7: Active accounts series sorted by FY
    const activeAccounts = normalizedRows
      .filter(r => r.status === 'active' && r.formType === 'accounts' && r.fyInfo)
      .sort((a, b) => a.fyInfo.startYear - b.fyInfo.startYear);

    // Stage 8: Mixed currency units detection
    const distinctUnits = Array.from(
      new Set(
        activeAccounts
          .filter(r => r.unitInfo && r.unitInfo.valid)
          .map(r => r.unitInfo.label)
      )
    );
    if (distinctUnits.length > 1) {
      const unitExamples = activeAccounts
        .filter(r => r.unitInfo && r.unitInfo.valid)
        .reduce((acc, r) => {
          if (!acc[r.unitInfo.label]) acc[r.unitInfo.label] = [];
          acc[r.unitInfo.label].push(`FY ${r.financialYear}`);
          return acc;
        }, {});
      issues.push({
        id: 'mixed-units',
        category: 'units',
        severity: 'info',
        bucket: 'normalized',
        title: `Currency units switched between ${distinctUnits.join(', ')}`,
        filingIds: activeAccounts.map(r => r.id),
        what: `Accounts filings use ${distinctUnits.length} different reporting scales: ${Object.entries(unitExamples).map(([u, fys]) => `${u} (${fys.slice(0, 3).join(', ')}${fys.length > 3 ? ` +${fys.length - 3}` : ''})`).join('; ')}.`,
        how: 'Normalized every figure to a common base unit (₹ Lakhs internally; toggleable between Auto, Crores, Lakhs, and Rupees) while preserving the exact unit label from each filing.',
        rawPreview: Object.entries(unitExamples).map(([u, fys]) => `${fys[0]}: ${u}`).join(' · '),
        interpretedPreview: 'All values scaled to unified ₹ basis',
        check: 'Always double-check reported scale on MCA AOC-4 headers—mixed units are a common cause of 100× extraction errors.'
      });
    }

    // Stage 9: Suspected 100x unit mislabel detection (generic neighbor + margin consistency heuristic)
    const validScaledAccounts = activeAccounts.filter(
      r => r.revenueLakhsRaw !== null && r.revenueLakhsRaw > 0 && r.unitInfo && r.unitInfo.valid
    );
    const unitAnomalies = [];

    for (let i = 0; i < validScaledAccounts.length; i++) {
      const curr = validScaledAccounts[i];
      const prev = i > 0 ? validScaledAccounts[i - 1] : null;
      const next = i < validScaledAccounts.length - 1 ? validScaledAccounts[i + 1] : null;

      if (!prev || !next) continue;
      if (curr.unitInfo.key !== 'lakhs') continue; // Check lakhs→crores mislabel primarily

      const scaledUp = curr.revenueLakhsRaw * 100; // If actually crores
      const ratioPrevRaw = prev.revenueLakhsRaw / curr.revenueLakhsRaw;
      const ratioNextRaw = next.revenueLakhsRaw / curr.revenueLakhsRaw;

      const ratioPrevFixed = scaledUp / prev.revenueLakhsRaw;
      const ratioNextFixed = next.revenueLakhsRaw / scaledUp;

      const looksLike100xDrop =
        ratioPrevRaw >= 25 &&
        ratioNextRaw >= 25 &&
        ratioPrevFixed >= 0.35 &&
        ratioPrevFixed <= 3.5 &&
        ratioNextFixed >= 0.35 &&
        ratioNextFixed <= 3.5;

      if (looksLike100xDrop) {
        const prevMargin = prev.marginPct;
        const currMargin = curr.marginPct;
        const nextMargin = next.marginPct;
        const marginConsistent =
          currMargin !== null &&
          prevMargin !== null &&
          nextMargin !== null &&
          Math.abs(currMargin - prevMargin) <= 5 &&
          Math.abs(nextMargin - currMargin) <= 5;

        const profitScaled = curr.profitLakhsRaw !== null ? curr.profitLakhsRaw * 100 : null;
        curr.flags.push('suspected_unit_mislabel');
        curr.suspectedCorrection = {
          originalUnit: curr.unitInfo.label,
          suggestedUnit: 'crores',
          factor: 100,
          correctedRevenueLakhs: scaledUp,
          correctedProfitLakhs: profitScaled,
          marginConsistent,
          confidence: marginConsistent ? 'Very high' : 'High',
          prevFY: prev.financialYear,
          nextFY: next.financialYear,
          prevRevLakhs: prev.revenueLakhsRaw,
          nextRevLakhs: next.revenueLakhsRaw
        };
        unitAnomalies.push(curr);

        const yoyDropRaw = ((curr.revenueLakhsRaw - prev.revenueLakhsRaw) / prev.revenueLakhsRaw) * 100;
        const yoyPrevFixed = ((scaledUp - prev.revenueLakhsRaw) / prev.revenueLakhsRaw) * 100;
        const yoyNextFixed = ((next.revenueLakhsRaw - scaledUp) / scaledUp) * 100;

        issues.push({
          id: `unit-mislabel-${curr.id}`,
          category: 'unit_anomaly',
          severity: 'critical',
          bucket: 'critical',
          title: `Likely unit mislabel in FY ${curr.financialYear} (${curr.id}): "lakhs" looks like "crores"`,
          filingIds: [curr.id],
          what: `As filed, FY ${curr.financialYear} reports ${formatNumberIN(curr.revenueRaw, 2)} lakhs (${formatMoneyFromLakhs(curr.revenueLakhsRaw, 'lakhs')}) revenue — an implausible ${Math.abs(yoyDropRaw).toFixed(1)}% cliff from FY ${prev.financialYear} (${formatMoneyFromLakhs(prev.revenueLakhsRaw, 'crores')}) followed by a ${Math.round(next.revenueLakhsRaw / curr.revenueLakhsRaw)}× jump to FY ${next.financialYear} (${formatMoneyFromLakhs(next.revenueLakhsRaw, 'crores')}).${marginConsistent ? ` Crucially, the profit margin stays rock-steady (${prevMargin.toFixed(1)}% → ${currMargin.toFixed(1)}% → ${nextMargin.toFixed(1)}%), a classic sign of a pure 100× unit-tag error.` : ''}`,
          how: `We NEVER silently overwrite filed numbers. By default, the chart displays the flagged crores interpretation (${formatMoneyFromLakhs(scaledUp, 'crores')}, +${yoyPrevFixed.toFixed(1)}% YoY → +${yoyNextFixed.toFixed(1)}% YoY) with a distinct amber dashed outline. Use the "As-filed / Flagged interpretation" toggle anytime to view the exact literal filing.`,
          rawPreview: `${curr.revenueRaw} lakhs rev / ${curr.profitRaw} lakhs profit (literal)`,
          interpretedPreview: `${curr.revenueRaw} crores (${formatMoneyFromLakhs(scaledUp, 'lakhs')}) rev / ${curr.profitRaw} crores profit (flagged)`,
          check: `Open the original FY ${curr.financialYear} AOC-4 PDF (${curr.id}) and confirm whether the header reads "in Crores" instead of "in Lakhs".`
        });
      }
    }

    // Also check reverse 100x spike (crores instead of lakhs)
    for (let i = 0; i < validScaledAccounts.length; i++) {
      const curr = validScaledAccounts[i];
      if (curr.suspectedCorrection) continue;
      const prev = i > 0 ? validScaledAccounts[i - 1] : null;
      const next = i < validScaledAccounts.length - 1 ? validScaledAccounts[i + 1] : null;
      if (!prev || !next || curr.unitInfo.key !== 'crores') continue;
      const scaledDown = curr.revenueLakhsRaw / 100;
      const ratioPrev = curr.revenueLakhsRaw / prev.revenueLakhsRaw;
      const ratioNext = curr.revenueLakhsRaw / next.revenueLakhsRaw;
      if (
        ratioPrev >= 25 &&
        ratioNext >= 25 &&
        scaledDown / prev.revenueLakhsRaw >= 0.35 &&
        scaledDown / prev.revenueLakhsRaw <= 3.5 &&
        next.revenueLakhsRaw / scaledDown >= 0.35 &&
        next.revenueLakhsRaw / scaledDown <= 3.5
      ) {
        curr.flags.push('suspected_unit_mislabel');
        curr.suspectedCorrection = {
          originalUnit: curr.unitInfo.label,
          suggestedUnit: 'lakhs',
          factor: 0.01,
          correctedRevenueLakhs: scaledDown,
          correctedProfitLakhs: curr.profitLakhsRaw !== null ? curr.profitLakhsRaw / 100 : null,
          marginConsistent: false,
          confidence: 'High',
          prevFY: prev.financialYear,
          nextFY: next.financialYear,
          prevRevLakhs: prev.revenueLakhsRaw,
          nextRevLakhs: next.revenueLakhsRaw
        };
        unitAnomalies.push(curr);
        issues.push({
          id: `unit-mislabel-${curr.id}`,
          category: 'unit_anomaly',
          severity: 'critical',
          bucket: 'critical',
          title: `Likely unit mislabel in FY ${curr.financialYear} (${curr.id}): "crores" looks like "lakhs"`,
          filingIds: [curr.id],
          what: `As filed, FY ${curr.financialYear} is ~${Math.round(ratioPrev)}× larger than FY ${prev.financialYear} and ~${Math.round(ratioNext)}× larger than FY ${next.financialYear}.`,
          how: `Flagged prominently with a reversible interpretation toggle dividing by 100 (${formatMoneyFromLakhs(scaledDown, 'lakhs')}). Original figure preserved untouched.`,
          rawPreview: `${curr.revenueRaw} crores`,
          interpretedPreview: `${curr.revenueRaw} lakhs (flagged)`,
          check: `Confirm the unit header on the original FY ${curr.financialYear} financial statement PDF.`
        });
      }
    }

    // Stage 10: Missing Financial Years & Missing Annual Returns
    const allFYStarts = normalizedRows
      .filter(r => r.status === 'active' && r.fyInfo)
      .map(r => r.fyInfo.startYear);

    const expectedFYs = [];
    const missingAccountFYs = [];
    const missingReturnFYs = [];

    const annualReturnsByFY = new Map();
    normalizedRows
      .filter(r => r.status === 'active' && r.formType === 'annual_return' && r.fyInfo)
      .forEach(r => annualReturnsByFY.set(r.fyInfo.key, r));

    if (allFYStarts.length > 0) {
      const minFY = Math.min(...allFYStarts);
      const maxFY = Math.max(...allFYStarts);
      for (let y = minFY; y <= maxFY; y++) {
        const fyKey = makeFY(y);
        const acc = accountsByFY.get(fyKey);
        const latestAcc = acc ? acc.find(a => a.status === 'active') : null;
        const ar = annualReturnsByFY.get(fyKey) || null;
        expectedFYs.push({
          fy: fyKey,
          startYear: y,
          shortLabel: `FY '${String((y + 1) % 100).padStart(2, '0')}`,
          hasAccounts: Boolean(latestAcc),
          accounts: latestAcc,
          hasAnnualReturn: Boolean(ar),
          annualReturn: ar
        });
        if (!latestAcc) missingAccountFYs.push(fyKey);
        if (!ar) missingReturnFYs.push(fyKey);
      }
    }

    if (missingAccountFYs.length > 0) {
      issues.push({
        id: 'missing-accounts-fy',
        category: 'missing_year',
        severity: 'critical',
        bucket: 'critical',
        title: `Missing Accounts filing${missingAccountFYs.length > 1 ? 's' : ''}: FY ${missingAccountFYs.join(', FY ')}`,
        filingIds: [],
        what: `Between FY ${expectedFYs[0].fy} and FY ${expectedFYs[expectedFYs.length - 1].fy}, there ${missingAccountFYs.length === 1 ? 'is no Accounts or Annual Return filing' : `are ${missingAccountFYs.length} financial years with no Accounts filing`} for FY ${missingAccountFYs.join(', FY ')}. Revenue, profit, and margins for ${missingAccountFYs.length === 1 ? 'that year' : 'those years'} are unknown.`,
        how: 'Explicitly left a hatched "No filing" gap in every chart and added a missing-year card to the timeline — we never draw a misleading straight line or invent interpolated numbers.',
        rawPreview: `Gap in FY sequence: ${missingAccountFYs.join(', ')}`,
        interpretedPreview: 'Plotted as explicit blank gap',
        check: `Check the MCA portal for pending or unextracted AOC-4 filings for FY ${missingAccountFYs.join(', FY ')}.`
      });
    }

    if (missingReturnFYs.length > 0) {
      issues.push({
        id: 'missing-annual-returns',
        category: 'compliance',
        severity: 'info',
        bucket: 'compliance',
        title: `${missingReturnFYs.length} of ${expectedFYs.length} Annual Return${missingReturnFYs.length > 1 ? 's' : ''} missing from dataset`,
        filingIds: [],
        what: `Annual Return (MGT-7 / MGT-7A) filings are only present for ${expectedFYs.length - missingReturnFYs.length} year${expectedFYs.length - missingReturnFYs.length === 1 ? '' : 's'}. Missing: FY ${missingReturnFYs.slice(0, 8).join(', FY ')}${missingReturnFYs.length > 8 ? ` (+${missingReturnFYs.length - 8} more)` : ''}.`,
        how: 'Displayed clearly in the Filing Completeness Matrix so CAs and lawyers can see coverage gaps at a glance without assuming the company defaulted.',
        rawPreview: `${expectedFYs.length - missingReturnFYs.length} present / ${expectedFYs.length} expected`,
        interpretedPreview: 'Marked as missing in matrix',
        check: 'Missing rows may reflect an incomplete dataset extract rather than non-filing—verify status on MCA V3.'
      });
    }

    // Stage 11: Loan chronology anomalies (repaid before registered!)
    const loansReg = normalizedRows.filter(r => r.status === 'active' && r.formType === 'loan_registered');
    const loansRep = normalizedRows.filter(r => r.status === 'active' && r.formType === 'loan_repaid');
    const loanAnomalies = [];
    const loanPairs = [];

    const usedReg = new Set();
    loansRep.forEach(rep => {
      const match = loansReg.find(
        reg =>
          !usedReg.has(reg.rowIndex) &&
          reg.lender.toLowerCase() === rep.lender.toLowerCase() &&
          (reg.amountInr === rep.amountInr || rep.amountInr === null || reg.amountInr === null)
      );
      if (match) {
        usedReg.add(match.rowIndex);
        const gapDays = daysBetween(match.filedTs, rep.filedTs);
        const impossible = gapDays !== null && gapDays < 0;
        const pair = { registered: match, repaid: rep, gapDays, impossible };
        loanPairs.push(pair);

        if (impossible) {
          rep.flags.push('impossible_chronology');
          match.flags.push('disputed_repayment');
          loanAnomalies.push(pair);

          const regIdNum = extractNumericId(match.id);
          const repIdNum = extractNumericId(rep.id);
          const idClue =
            regIdNum && repIdNum && regIdNum.prefix === repIdNum.prefix && repIdNum.num > regIdNum.num
              ? ` Furthermore, ID ${rep.id} falls numerically AFTER ${match.id} — suggesting a likely date/year-entry error rather than an earlier event.`
              : '';

          issues.push({
            id: `loan-time-travel-${rep.id}`,
            category: 'chronology',
            severity: 'critical',
            bucket: 'critical',
            title: `Loan marked repaid ${Math.abs(gapDays)} days BEFORE it was registered (${rep.id})`,
            filingIds: [match.id, rep.id],
            what: `${formatINR(rep.amountInr)} loan from ${rep.lender} is registered on ${formatDateIN(match.filedIso)} (${match.id}), yet satisfaction/repayment (${rep.id}) is dated ${formatDateIN(rep.filedIso)} — ${Math.abs(gapDays)} days earlier.${idClue}`,
            how: 'Did NOT guess or rewrite the repayment year. Marked the loan status as "Needs verification" rather than "Open" or "Closed", keeping both dates visible in the timeline.',
            rawPreview: `Registered ${match.filedIso} (${match.id}) · Repaid ${rep.filedIso} (${rep.id})`,
            interpretedPreview: `Flagged impossible sequence (${gapDays} days) — status disputed`,
            check: 'Verify the actual satisfaction date on MCA Form CHG-4 and the bank NOC letter.'
          });
        }
      }
    });

    // Stage 12: Out-of-sequence filing IDs (beyond already-flagged loan if any)
    const idSeqRows = normalizedRows
      .filter(r => r.status === 'active' && r.hasRealId && r.filedTs !== null && extractNumericId(r.id))
      .map(r => ({ row: r, parsedId: extractNumericId(r.id) }));

    const prefixGroups = new Map();
    idSeqRows.forEach(item => {
      if (!prefixGroups.has(item.parsedId.prefix)) prefixGroups.set(item.parsedId.prefix, []);
      prefixGroups.get(item.parsedId.prefix).push(item);
    });

    const outOfSequenceIds = [];
    prefixGroups.forEach(items => {
      if (items.length < 3) return;
      const byId = [...items].sort((a, b) => a.parsedId.num - b.parsedId.num);
      for (let i = 1; i < byId.length - 1; i++) {
        const prev = byId[i - 1].row;
        const curr = byId[i].row;
        const next = byId[i + 1].row;
        if (prev.filedTs && curr.filedTs && next.filedTs) {
          const prevYear = new Date(prev.filedTs).getUTCFullYear();
          const currYear = new Date(curr.filedTs).getUTCFullYear();
          const nextYear = new Date(next.filedTs).getUTCFullYear();
          // Flag large backward jump (> 18 months behind both neighboring IDs)
          if (prev.filedTs - curr.filedTs > 450 * 86400000 && next.filedTs - curr.filedTs > 450 * 86400000) {
            outOfSequenceIds.push({
              row: curr,
              prev,
              next,
              prevYear,
              currYear,
              nextYear
            });
          }
        }
      }
    });

    outOfSequenceIds.forEach(item => {
      const alreadyLoanFlag = issues.some(
        iss => iss.category === 'chronology' && iss.filingIds.includes(item.row.id)
      );
      if (alreadyLoanFlag) {
        // Attach the ID range clue explicitly as an observation detail
        const target = issues.find(
          iss => iss.category === 'chronology' && iss.filingIds.includes(item.row.id)
        );
        if (target && !target.what.includes(item.prev.id)) {
          target.what += ` Specifically, ID ${item.row.id} sits between ${item.prev.id} (${formatDateIN(item.prev.filedIso)}) and ${item.next.id} (${formatDateIN(item.next.filedIso)}).`;
        }
      } else {
        issues.push({
          id: `id-seq-${item.row.id}`,
          category: 'chronology',
          severity: 'warning',
          bucket: 'compliance',
          title: `Filing ID ${item.row.id} is out of chronological order`,
          filingIds: [item.prev.id, item.row.id, item.next.id],
          what: `${item.row.id} is dated ${formatDateIN(item.row.filedIso)}, even though neighboring IDs ${item.prev.id} (${formatDateIN(item.prev.filedIso)}) and ${item.next.id} (${formatDateIN(item.next.filedIso)}) are years later.`,
          how: 'Sorted timeline entries chronologically by date where valid, and surfaced the ID-sequence discrepancy here as a possible typo clue.',
          rawPreview: `${item.prev.id} (${item.prevYear}) → ${item.row.id} (${item.currYear}) → ${item.next.id} (${item.nextYear})`,
          interpretedPreview: 'Flagged as potential date-entry error',
          check: 'Cross-check filing date against the original MCA acknowledgment PDF.'
        });
      }
    });

    // Stage 13: Filing timeliness outlier (Accounts filed significantly after usual Oct/Nov window)
    const lateFilings = [];
    activeAccounts.forEach(acc => {
      if (!acc.filedTs || !acc.fyInfo || acc.flags.includes('revised')) return;
      // Standard Indian Pvt Ltd AOC-4 deadline ~ Oct 30 following FY end (March 31)
      const standardDueTs = Date.UTC(acc.fyInfo.endYear, 9, 30); // Oct 30
      const daysLate = daysBetween(standardDueTs, acc.filedTs);
      if (daysLate !== null && daysLate > 30) {
        acc.flags.push('late_filing');
        acc.daysAfterOct30 = daysLate;
        lateFilings.push({ row: acc, daysLate });
      }
    });

    if (lateFilings.length > 0) {
      lateFilings.forEach(({ row, daysLate }) => {
        const isCovidFY = row.financialYear === '2019-20';
        issues.push({
          id: `late-filing-${row.id}`,
          category: 'timeliness',
          severity: 'info',
          bucket: 'compliance',
          title: `Accounts for FY ${row.financialYear} filed later than usual (${row.id})`,
          filingIds: [row.id],
          what: `Filed on ${formatDateIN(row.filedIso)} — ${daysLate} days (~${Math.round(daysLate / 7)} weeks) after the typical late-October filing window.${isCovidFY ? ' Note: MCA granted pandemic-related extensions for FY 2019-20, so this may have been within the extended deadline.' : ''}`,
          how: 'Annotated on the timeline card with neutral context rather than flagging as non-compliant without confirming AGM/extension dates.',
          rawPreview: `FY ${row.financialYear} filed ${row.filedIso}`,
          interpretedPreview: `+${daysLate} days vs Oct 30 baseline`,
          check: isCovidFY
            ? 'Confirm applicable ROC/MCA COVID-19 extension circular before treating as delayed.'
            : 'Verify AGM date and whether any late filing fee / extension applied.'
        });
      });
    }

    // Stage 14: Unexplained shareholder jump across missing Annual Returns
    const arSorted = Array.from(annualReturnsByFY.values())
      .filter(r => r.shareholders !== null)
      .sort((a, b) => a.fyInfo.startYear - b.fyInfo.startYear);

    for (let i = 1; i < arSorted.length; i++) {
      const prev = arSorted[i - 1];
      const curr = arSorted[i];
      const fyGap = curr.fyInfo.startYear - prev.fyInfo.startYear;
      if (curr.shareholders !== prev.shareholders && fyGap > 1) {
        const diff = curr.shareholders - prev.shareholders;
        issues.push({
          id: `shareholder-gap-${curr.id}`,
          category: 'compliance',
          severity: 'info',
          bucket: 'compliance',
          title: `Shareholders changed (${prev.shareholders} → ${curr.shareholders}) across unfiled years`,
          filingIds: [prev.id, curr.id],
          what: `Annual Returns jump from ${prev.shareholders} shareholders in FY ${prev.financialYear} (${prev.id}) to ${curr.shareholders} in FY ${curr.financialYear} (${curr.id}) — a net change of ${diff > 0 ? '+' : ''}${diff} across ${fyGap - 1} missing Annual Return year${fyGap - 1 === 1 ? '' : 's'}.`,
          how: 'Documented as an ownership-visibility gap. Share allotments and transfers cannot be matched precisely without intermediate Annual Returns.',
          rawPreview: `FY ${prev.financialYear}: ${prev.shareholders} → FY ${curr.financialYear}: ${curr.shareholders}`,
          interpretedPreview: 'Flagged for ownership cap-table review',
          check: 'Check PAS-3 / SH-4 transfer deeds and intermediate MGT-7 filings to confirm when ownership changed.'
        });
      }
    }

    // Stage 15: Data Health Score (transparent rule-based score, 0–100)
    const criticalCount = issues.filter(i => i.severity === 'critical').length;
    const warningCount = issues.filter(i => i.severity === 'warning').length;
    const infoCount = issues.filter(i => i.severity === 'info').length;

    let healthScore = 100;
    healthScore -= Math.min(60, criticalCount * 16);
    healthScore -= Math.min(25, warningCount * 6);
    healthScore -= Math.min(15, infoCount * 2);
    healthScore = Math.max(0, Math.round(healthScore));

    const healthLabel =
      healthScore >= 85 ? 'Clean' : healthScore >= 60 ? 'Needs review' : 'Verify before relying';

    // Build directory & equity snapshots
    const incRow = normalizedRows.find(r => r.status === 'active' && r.formType === 'incorporation') || null;
    const directorSet = new Set(incRow ? incRow.directors : []);
    const directorEvents = normalizedRows
      .filter(r => r.status === 'active' && (r.formType === 'director_joined' || r.formType === 'director_left'))
      .sort((a, b) => (a.filedTs || 0) - (b.filedTs || 0));

    directorEvents.forEach(ev => {
      if (ev.formType === 'director_joined') directorSet.add(ev.directorName);
      if (ev.formType === 'director_left') directorSet.delete(ev.directorName);
    });

    const allotments = normalizedRows
      .filter(r => r.status === 'active' && r.formType === 'share_allotment')
      .sort((a, b) => (a.filedTs || 0) - (b.filedTs || 0));

    const totalRaisedInr = allotments.reduce((sum, a) => sum + (a.raisedInr || 0), 0);
    const totalSharesAllotted = allotments.reduce((sum, a) => sum + (a.shares || 0), 0);
    const latestAR = arSorted.length > 0 ? arSorted[arSorted.length - 1] : null;

    // Sort issues: critical first, then warning, then info
    const sevOrder = { critical: 0, warning: 1, info: 2 };
    issues.sort((a, b) => (sevOrder[a.severity] ?? 3) - (sevOrder[b.severity] ?? 3));

    const activeCount = normalizedRows.filter(r => r.status === 'active').length;
    const uniqueCount = normalizedRows.filter(r => r.status !== 'duplicate_removed').length;

    return {
      status: 'ok',
      company,
      note,
      filings: normalizedRows,
      activeAccounts,
      expectedFYs,
      missingAccountFYs,
      missingReturnFYs,
      issues,
      revisionDiffs,
      unitAnomalies,
      loanPairs,
      loanAnomalies,
      allotments,
      directorEvents,
      incorporation: incRow,
      currentDirectors: Array.from(directorSet),
      latestShareholders: latestAR ? latestAR.shareholders : null,
      latestShareholdersFY: latestAR ? latestAR.financialYear : null,
      totalRaisedInr,
      totalSharesAllotted,
      initialCapitalInr: incRow ? incRow.capitalInr : null,
      distinctUnits,
      healthScore,
      healthLabel,
      stats: {
        rawCount: rawFilings.length,
        uniqueCount,
        activeCount,
        removedCount: dupExactCount.total,
        supersededCount: supersededCount.total,
        invalidCount,
        accountsCount: activeAccounts.length,
        expectedFYCount: expectedFYs.length,
        missingFYCount: missingAccountFYs.length,
        missingARCount: missingReturnFYs.length,
        criticalCount,
        warningCount,
        infoCount,
        isLargeDataset: rawFilings.length >= 60
      }
    };
  }

  function getDisplayFinancialSeries(analysis, applySuspectedUnitFix) {
    if (!analysis || analysis.status !== 'ok') return [];
    return analysis.expectedFYs.map(slot => {
      const acc = slot.accounts;
      if (!acc) {
        return {
          fy: slot.fy,
          startYear: slot.startYear,
          shortLabel: slot.shortLabel,
          isMissing: true,
          hasAnnualReturn: slot.hasAnnualReturn,
          annualReturn: slot.annualReturn,
          revenueLakhs: null,
          profitLakhs: null,
          marginPct: null
        };
      }
      const useFix = Boolean(applySuspectedUnitFix && acc.suspectedCorrection);
      const rev = useFix ? acc.suspectedCorrection.correctedRevenueLakhs : acc.revenueLakhsRaw;
      const prof = useFix ? acc.suspectedCorrection.correctedProfitLakhs : acc.profitLakhsRaw;
      const margin = rev !== null && rev !== 0 && prof !== null ? (prof / rev) * 100 : null;
      return {
        fy: slot.fy,
        startYear: slot.startYear,
        shortLabel: slot.shortLabel,
        isMissing: false,
        hasAnnualReturn: slot.hasAnnualReturn,
        annualReturn: slot.annualReturn,
        filing: acc,
        revenueLakhs: rev,
        profitLakhs: prof,
        marginPct: margin,
        isCorrected: useFix,
        isSuspectedAnomaly: Boolean(acc.suspectedCorrection),
        isRevised: acc.flags.includes('revised'),
        isLate: acc.flags.includes('late_filing'),
        hasUnitError: !acc.unitInfo || !acc.unitInfo.valid,
        hasNumError: !acc.revenueValid || !acc.profitValid
      };
    });
  }

  global.FileSure = global.FileSure || {};
  global.FileSure.Parser = {
    escapeHtml,
    parseDateFlexible,
    parseUnit,
    parseFinancialYear,
    formatDateIN,
    formatNumberIN,
    formatMoneyFromLakhs,
    formatINR,
    formatExactINR,
    daysBetween,
    validateAndAnalyze,
    getDisplayFinancialSeries
  };
})(window);
