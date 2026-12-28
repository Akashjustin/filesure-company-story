(function (global) {
  'use strict';

  const P = global.FileSure.Parser;

  function niceMax(value) {
    if (!value || value <= 0) return 100;
    const mag = Math.pow(10, Math.floor(Math.log10(value)));
    const norm = value / mag;
    let nice;
    if (norm <= 1) nice = 1;
    else if (norm <= 1.2) nice = 1.2;
    else if (norm <= 1.5) nice = 1.5;
    else if (norm <= 2) nice = 2;
    else if (norm <= 2.5) nice = 2.5;
    else if (norm <= 3) nice = 3;
    else if (norm <= 4) nice = 4;
    else if (norm <= 5) nice = 5;
    else if (norm <= 6) nice = 6;
    else if (norm <= 8) nice = 8;
    else nice = 10;
    return nice * mag;
  }

  function formatAxisLakhs(lakhs, unitMode) {
    if (lakhs === 0) return '₹0';
    const abs = Math.abs(lakhs);
    const sign = lakhs < 0 ? '−' : '';
    if (unitMode === 'rupees') {
      const val = abs * 100000;
      if (val >= 1e7) return `${sign}₹${(val / 1e7).toFixed(1)}Cr`;
      if (val >= 1e5) return `${sign}₹${(val / 1e5).toFixed(0)}L`;
      return `${sign}₹${Math.round(val)}`;
    }
    if (unitMode === 'crores') {
      const cr = abs / 100;
      return `${sign}₹${cr >= 10 ? cr.toFixed(0) : cr >= 1 ? cr.toFixed(1) : cr.toFixed(2)}Cr`;
    }
    if (unitMode === 'lakhs') {
      return `${sign}₹${abs >= 100 ? Math.round(abs) : abs.toFixed(0)}L`;
    }
    // Auto
    if (abs >= 100) {
      const cr = abs / 100;
      return `${sign}₹${cr >= 10 ? cr.toFixed(0) : cr.toFixed(1)}Cr`;
    }
    return `${sign}₹${Math.round(abs)}L`;
  }

  function formatCompactLabel(lakhs, unitMode) {
    if (lakhs === null || !Number.isFinite(lakhs)) return '';
    const abs = Math.abs(lakhs);
    const sign = lakhs < 0 ? '−' : '';
    if (unitMode === 'crores') {
      const cr = abs / 100;
      return `${sign}${cr >= 10 ? cr.toFixed(1) : cr.toFixed(2)}Cr`;
    }
    if (unitMode === 'lakhs') {
      return `${sign}${abs >= 100 ? Math.round(abs) : abs.toFixed(1)}L`;
    }
    if (unitMode === 'rupees') {
      const val = abs * 100000;
      if (val >= 1e7) return `${sign}${(val / 1e7).toFixed(2)}Cr`;
      if (val >= 1e5) return `${sign}${(val / 1e5).toFixed(1)}L`;
      return `${sign}${Math.round(val)}`;
    }
    if (abs >= 100) {
      return `${sign}${(abs / 100).toFixed(2)}Cr`;
    }
    return `${sign}${abs >= 10 ? abs.toFixed(0) : abs.toFixed(1)}L`;
  }

  function getTooltipData(d, unitMode) {
    if (d.isMissing) {
      return {
        title: `FY ${d.fy}`,
        badge: 'Missing filing',
        badgeTone: 'red',
        rows: [
          { label: 'Accounts', value: 'Not filed / missing' },
          { label: 'Annual return', value: d.hasAnnualReturn ? 'Present' : 'Not filed / missing' }
        ],
        note: 'Left intentionally blank — no values estimated or interpolated.'
      };
    }

    const acc = d.filing;
    const rows = [
      { label: 'Revenue', value: d.revenueLakhs !== null ? P.formatMoneyFromLakhs(d.revenueLakhs, unitMode) : 'Invalid' },
      { label: 'Profit / Loss', value: d.profitLakhs !== null ? P.formatMoneyFromLakhs(d.profitLakhs, unitMode) : 'Invalid' },
      { label: 'Net Margin', value: d.marginPct !== null ? `${d.marginPct.toFixed(1)}%` : '—' },
      { label: 'Filed on', value: `${P.formatDateIN(acc.filedIso)} (${acc.id})` },
      { label: 'Original unit', value: `${acc.unitInfo.label} (as filed: ${acc.revenueRaw})` }
    ];

    let note = '';
    let badge = '';
    let badgeTone = '';

    if (d.isSuspectedAnomaly) {
      badge = d.isCorrected ? 'Flagged: lakhs → crores' : 'Literal as-filed';
      badgeTone = 'amber';
      note = d.isCorrected
        ? `As filed: ${acc.revenueRaw} ${acc.unitInfo.label} rev, ${acc.profitRaw} ${acc.unitInfo.label} profit. Confirm unit header in AOC-4 PDF.`
        : `Suspected 100× unit mislabel: may actually be ${acc.revenueRaw} crores. Toggle above to compare.`;
    } else if (d.isRevised && acc.revisionInfo) {
      badge = 'Revised accounts';
      badgeTone = 'indigo';
      note = `Replaced ${acc.revisionInfo.previousId}: ${P.formatMoneyFromLakhs(acc.revisionInfo.previousRevenueLakhs, unitMode)} rev, ${P.formatMoneyFromLakhs(acc.revisionInfo.previousProfitLakhs, unitMode)} profit.`;
    } else if (d.isLate) {
      badge = `Filed +${acc.daysAfterOct30}d`;
      badgeTone = 'slate';
      note = d.fy === '2019-20' ? 'Filed Jan 2021 (COVID-19 extension period).' : 'Filed after usual late-October window.';
    } else if (d.hasUnitError || d.hasNumError) {
      badge = 'Data error';
      badgeTone = 'red';
      note = 'Excluded from numeric scaling due to invalid unit or value.';
    }

    return {
      title: `FY ${d.fy}`,
      badge,
      badgeTone,
      rows,
      note
    };
  }

  function renderRevenueChart(container, series, options) {
    if (!container) return;
    const unitMode = options.displayUnit || 'auto';
    const count = series.length;
    if (count === 0) {
      container.innerHTML = '<div class="chart-empty">No financial accounts data available to plot.</div>';
      return;
    }

    const containerWidth = Math.max(container.clientWidth || 680, 300);
    const minSlot = count > 14 ? 46 : count > 9 ? 54 : 62;
    const needsScroll = count * minSlot + 74 > containerWidth;
    const chartW = needsScroll ? Math.max(count * minSlot + 74, containerWidth) : containerWidth;
    const chartH = containerWidth < 460 ? 255 : 295;
    const pad = { top: 34, right: 16, bottom: 44, left: 56 };
    const plotW = chartW - pad.left - pad.right;
    const plotH = chartH - pad.top - pad.bottom;

    const revenues = series
      .filter(d => !d.isMissing && d.revenueLakhs !== null && Number.isFinite(d.revenueLakhs) && d.revenueLakhs >= 0)
      .map(d => d.revenueLakhs);
    const maxVal = niceMax(revenues.length ? Math.max(...revenues) * 1.12 : 100);
    const ticks = 4;

    const stepX = plotW / count;
    const barW = Math.max(12, Math.min(54, stepX * 0.62));
    const showAllBarLabels = count <= 12 && containerWidth >= 480;
    const xLabelEvery = count > 20 ? 2 : 1;

    const yScale = v => pad.top + plotH - (v / maxVal) * plotH;

    let svg = `<svg class="fs-svg" viewBox="0 0 ${chartW} ${chartH}" width="${chartW}" height="${chartH}" role="img" aria-label="Revenue by financial year bar chart">`;
    svg += `<defs>
      <pattern id="fs-hatch" width="8" height="8" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
        <line x1="0" y1="0" x2="0" y2="8" stroke="#CBD5E1" stroke-width="2" />
      </pattern>
      <pattern id="fs-amber-hatch" width="7" height="7" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
        <rect width="7" height="7" fill="#FEF3C7" />
        <line x1="0" y1="0" x2="0" y2="7" stroke="#F59E0B" stroke-width="1.5" stroke-opacity="0.45" />
      </pattern>
    </defs>`;

    // Grid lines
    for (let i = 0; i <= ticks; i++) {
      const val = (maxVal / ticks) * i;
      const y = yScale(val);
      svg += `<line x1="${pad.left}" y1="${y}" x2="${chartW - pad.right}" y2="${y}" stroke="${i === 0 ? '#94A3B8' : '#E2E8F0'}" stroke-width="${i === 0 ? 1.2 : 1}" ${i > 0 ? 'stroke-dasharray="3,4"' : ''} />`;
      svg += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" class="svg-axis-text">${P.escapeHtml(formatAxisLakhs(val, unitMode))}</text>`;
    }

    // Bars
    series.forEach((d, i) => {
      const cx = pad.left + stepX * i + stepX / 2;
      const bx = cx - barW / 2;
      const baseY = pad.top + plotH;

      const labelShort = count > 10 || containerWidth < 520 ? `'${String((d.startYear + 1) % 100).padStart(2, '0')}` : d.fy;
      const showXLabel = i % xLabelEvery === 0 || i === count - 1;

      if (showXLabel) {
        svg += `<text x="${cx}" y="${baseY + 20}" text-anchor="middle" class="svg-x-text ${d.isMissing ? 'is-missing' : ''}">${P.escapeHtml(labelShort)}</text>`;
      }

      if (d.isMissing) {
        const missH = plotH * 0.78;
        const my = baseY - missH;
        svg += `<g class="chart-hit-group" tabindex="0" role="button" data-idx="${i}" aria-label="FY ${P.escapeHtml(d.fy)}: Missing filing">`;
        svg += `<rect x="${bx}" y="${my}" width="${barW}" height="${missH}" rx="4" fill="url(#fs-hatch)" stroke="#94A3B8" stroke-width="1.2" stroke-dasharray="4,3" />`;
        svg += `<text x="${cx}" y="${my + missH / 2 + 4}" text-anchor="middle" class="svg-missing-label" transform="rotate(-90 ${cx} ${my + missH / 2})">No filing</text>`;
        svg += `<rect x="${pad.left + stepX * i}" y="${pad.top}" width="${stepX}" height="${plotH + 30}" fill="transparent" />`;
        svg += `</g>`;
        return;
      }

      if (d.revenueLakhs === null || !Number.isFinite(d.revenueLakhs)) {
        svg += `<g class="chart-hit-group" tabindex="0" role="button" data-idx="${i}" aria-label="FY ${P.escapeHtml(d.fy)}: Invalid data">`;
        svg += `<text x="${cx}" y="${baseY - 12}" text-anchor="middle" class="svg-err-label">Err</text>`;
        svg += `<rect x="${pad.left + stepX * i}" y="${pad.top}" width="${stepX}" height="${plotH + 30}" fill="transparent" />`;
        svg += `</g>`;
        return;
      }

      const rawH = (Math.max(0, d.revenueLakhs) / maxVal) * plotH;
      const barH = d.revenueLakhs > 0 ? Math.max(4, rawH) : 0;
      const by = baseY - barH;

      let fill = '#1B4D89';
      let stroke = 'none';
      let dash = '';
      if (d.isSuspectedAnomaly && d.isCorrected) {
        fill = 'url(#fs-amber-hatch)';
        stroke = '#D97706';
        dash = 'stroke-dasharray="4,3" stroke-width="1.8"';
      } else if (d.isSuspectedAnomaly && !d.isCorrected) {
        fill = '#DC2626';
      } else if (i === count - 1) {
        fill = '#0F3B73';
      }

      const ariaText = `FY ${d.fy}: Revenue ${P.formatMoneyFromLakhs(d.revenueLakhs, unitMode)}${d.isSuspectedAnomaly ? ' (flagged unit anomaly)' : ''}${d.isRevised ? ' (revised)' : ''}`;
      svg += `<g class="chart-hit-group" tabindex="0" role="button" data-idx="${i}" aria-label="${P.escapeHtml(ariaText)}">`;
      svg += `<rect class="chart-bar-rect" x="${bx}" y="${by}" width="${barW}" height="${barH}" rx="4" ry="4" fill="${fill}" ${stroke !== 'none' ? `stroke="${stroke}" ${dash}` : ''} />`;

      // Subtle revised indicator dot
      if (d.isRevised) {
        svg += `<circle cx="${cx}" cy="${Math.max(pad.top + 4, by - (showAllBarLabels ? 20 : 8))}" r="3.5" fill="#4F46E5" stroke="#FFFFFF" stroke-width="1.2" />`;
      }

      // Value labels
      if (showAllBarLabels || d.isSuspectedAnomaly || i === count - 1) {
        const valText = formatCompactLabel(d.revenueLakhs, unitMode) + (d.isSuspectedAnomaly ? '*' : '');
        const labelY = Math.max(14, by - 7);
        const cls = d.isSuspectedAnomaly
          ? d.isCorrected
            ? 'svg-val-text is-amber'
            : 'svg-val-text is-red'
          : 'svg-val-text';
        svg += `<text x="${cx}" y="${labelY}" text-anchor="middle" class="${cls}">${P.escapeHtml(valText)}</text>`;
      }

      svg += `<rect x="${pad.left + stepX * i}" y="${pad.top}" width="${stepX}" height="${plotH + 30}" fill="transparent" />`;
      svg += `</g>`;
    });

    svg += `</svg>`;

    const legend = `
      <div class="chart-legend">
        <span class="legend-item"><i class="leg-swatch" style="background:#1B4D89"></i> Reported revenue</span>
        ${series.some(d => d.isMissing) ? '<span class="legend-item"><i class="leg-swatch is-hatch"></i> Missing filing</span>' : ''}
        ${series.some(d => d.isRevised) ? '<span class="legend-item"><i class="leg-dot" style="background:#4F46E5"></i> Revised accounts</span>' : ''}
        ${series.some(d => d.isSuspectedAnomaly) ? `<span class="legend-item"><i class="leg-swatch ${options.applySuspectedUnitFix ? 'is-amber-hatch' : ''}" style="${options.applySuspectedUnitFix ? '' : 'background:#DC2626'}"></i> ${options.applySuspectedUnitFix ? 'Flagged unit adjustment (lakhs → crores)*' : 'Literal as-filed (suspected 100× error)*'}</span>` : ''}
      </div>
    `;

    container.innerHTML = `<div class="chart-scroll">${svg}</div>${legend}`;
    bindChartTooltips(container, series, unitMode);
  }

  function renderProfitMarginChart(container, series, options) {
    if (!container) return;
    const unitMode = options.displayUnit || 'auto';
    const count = series.length;
    if (count === 0) {
      container.innerHTML = '<div class="chart-empty">No profit/loss data available to plot.</div>';
      return;
    }

    const containerWidth = Math.max(container.clientWidth || 680, 300);
    const minSlot = count > 14 ? 46 : count > 9 ? 54 : 62;
    const needsScroll = count * minSlot + 102 > containerWidth;
    const chartW = needsScroll ? Math.max(count * minSlot + 102, containerWidth) : containerWidth;
    const chartH = containerWidth < 460 ? 245 : 275;
    const pad = { top: 28, right: 44, bottom: 44, left: 56 };
    const plotW = chartW - pad.left - pad.right;
    const plotH = chartH - pad.top - pad.bottom;

    const profits = series
      .filter(d => !d.isMissing && d.profitLakhs !== null && Number.isFinite(d.profitLakhs))
      .map(d => d.profitLakhs);
    const margins = series
      .filter(d => !d.isMissing && d.marginPct !== null && Number.isFinite(d.marginPct))
      .map(d => d.marginPct);

    const maxPos = Math.max(0, ...(profits.length ? profits : [10]));
    const maxNeg = Math.min(0, ...(profits.length ? profits : [0]));
    const nicePos = niceMax(maxPos === 0 ? 10 : maxPos * 1.15);
    const niceNeg = maxNeg < 0 ? -niceMax(Math.abs(maxNeg) * 1.25) : 0;
    const span = nicePos - niceNeg || 1;

    const yScale = v => pad.top + ((nicePos - v) / span) * plotH;
    const zeroY = yScale(0);

    // Secondary margin scale
    const mMax = margins.length ? Math.max(10, ...margins) + 5 : 20;
    const mMin = margins.length ? Math.min(0, ...margins) - 5 : -10;
    const mSpan = mMax - mMin || 1;
    const mScale = m => pad.top + ((mMax - m) / mSpan) * plotH;

    const stepX = plotW / count;
    const barW = Math.max(10, Math.min(48, stepX * 0.56));
    const showAllBarLabels = count <= 10 && containerWidth >= 500;
    const xLabelEvery = count > 20 ? 2 : 1;

    let svg = `<svg class="fs-svg" viewBox="0 0 ${chartW} ${chartH}" width="${chartW}" height="${chartH}" role="img" aria-label="Net profit or loss and net margin percentage chart">`;
    svg += `<defs>
      <pattern id="fs-hatch-p" width="8" height="8" patternTransform="rotate(45)" patternUnits="userSpaceOnUse">
        <line x1="0" y1="0" x2="0" y2="8" stroke="#CBD5E1" stroke-width="2" />
      </pattern>
    </defs>`;

    // Y gridlines (top, zero, neg if present)
    const yTicks = [nicePos, nicePos / 2, 0];
    if (niceNeg < 0) yTicks.push(niceNeg);
    yTicks.forEach(val => {
      const y = yScale(val);
      const isZero = val === 0;
      svg += `<line x1="${pad.left}" y1="${y}" x2="${chartW - pad.right}" y2="${y}" stroke="${isZero ? '#64748B' : '#E2E8F0'}" stroke-width="${isZero ? 1.3 : 1}" ${!isZero ? 'stroke-dasharray="3,4"' : ''} />`;
      svg += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" class="svg-axis-text">${P.escapeHtml(formatAxisLakhs(val, unitMode))}</text>`;
    });

    // Right margin axis labels
    [Math.round(mMax), 0, Math.round(mMin)].forEach((m, idx, arr) => {
      if (idx > 0 && m === arr[idx - 1]) return;
      const y = mScale(m);
      if (y < pad.top - 4 || y > pad.top + plotH + 4) return;
      svg += `<text x="${chartW - pad.right + 8}" y="${y + 4}" text-anchor="start" class="svg-axis-text is-margin">${m}%</text>`;
    });

    // Bars
    series.forEach((d, i) => {
      const cx = pad.left + stepX * i + stepX / 2;
      const bx = cx - barW / 2;
      const labelShort = count > 10 || containerWidth < 520 ? `'${String((d.startYear + 1) % 100).padStart(2, '0')}` : d.fy;
      const showXLabel = i % xLabelEvery === 0 || i === count - 1;

      if (showXLabel) {
        svg += `<text x="${cx}" y="${pad.top + plotH + 20}" text-anchor="middle" class="svg-x-text ${d.isMissing ? 'is-missing' : ''}">${P.escapeHtml(labelShort)}</text>`;
      }

      if (d.isMissing) {
        svg += `<g class="chart-hit-group" tabindex="0" role="button" data-idx="${i}" aria-label="FY ${P.escapeHtml(d.fy)}: Missing filing">`;
        svg += `<rect x="${bx}" y="${pad.top + 8}" width="${barW}" height="${plotH - 12}" rx="4" fill="url(#fs-hatch-p)" stroke="#CBD5E1" stroke-dasharray="4,3" />`;
        svg += `<rect x="${pad.left + stepX * i}" y="${pad.top}" width="${stepX}" height="${plotH + 28}" fill="transparent" />`;
        svg += `</g>`;
        return;
      }

      if (d.profitLakhs === null || !Number.isFinite(d.profitLakhs)) return;

      const isPos = d.profitLakhs >= 0;
      const yVal = yScale(d.profitLakhs);
      const by = isPos ? yVal : zeroY;
      const barH = Math.max(3, Math.abs(zeroY - yVal));
      let fill = isPos ? '#059669' : '#DC2626';
      let stroke = 'none';
      if (d.isSuspectedAnomaly && d.isCorrected) {
        fill = '#FEF3C7';
        stroke = '#D97706';
      }

      svg += `<g class="chart-hit-group" tabindex="0" role="button" data-idx="${i}" aria-label="FY ${P.escapeHtml(d.fy)}: Profit ${P.escapeHtml(P.formatMoneyFromLakhs(d.profitLakhs, unitMode))}, Margin ${d.marginPct !== null ? d.marginPct.toFixed(1) + '%' : 'N/A'}">`;
      svg += `<rect class="chart-bar-rect" x="${bx}" y="${by}" width="${barW}" height="${barH}" rx="3" fill="${fill}" ${stroke !== 'none' ? `stroke="${stroke}" stroke-width="1.6" stroke-dasharray="4,2"` : ''} />`;

      if (showAllBarLabels || d.isSuspectedAnomaly || i === count - 1) {
        const txt = formatCompactLabel(d.profitLakhs, unitMode) + (d.isSuspectedAnomaly ? '*' : '');
        const ly = isPos ? Math.max(12, by - 5) : Math.min(pad.top + plotH + 6, by + barH + 12);
        svg += `<text x="${cx}" y="${ly}" text-anchor="middle" class="svg-val-text ${isPos ? 'is-emerald' : 'is-red'}">${P.escapeHtml(txt)}</text>`;
      }

      svg += `<rect x="${pad.left + stepX * i}" y="${pad.top}" width="${stepX}" height="${plotH + 28}" fill="transparent" />`;
      svg += `</g>`;
    });

    // Margin % line — BREAK path cleanly across missing FY gaps!
    const pathSegments = [];
    let currentSeg = [];
    series.forEach((d, i) => {
      if (d.isMissing || d.marginPct === null || !Number.isFinite(d.marginPct)) {
        if (currentSeg.length > 0) {
          pathSegments.push(currentSeg);
          currentSeg = [];
        }
        return;
      }
      const cx = pad.left + stepX * i + stepX / 2;
      const cy = mScale(d.marginPct);
      currentSeg.push({ x: cx, y: cy, d });
    });
    if (currentSeg.length > 0) pathSegments.push(currentSeg);

    pathSegments.forEach(seg => {
      if (seg.length >= 2) {
        const dStr = seg.map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
        svg += `<path d="${dStr}" fill="none" stroke="#1E293B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" opacity="0.82" pointer-events="none" />`;
      }
      seg.forEach(pt => {
        svg += `<circle cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="3.5" fill="${pt.d.isSuspectedAnomaly ? '#F59E0B' : '#FFFFFF'}" stroke="#1E293B" stroke-width="1.8" pointer-events="none" />`;
      });
    });

    svg += `</svg>`;

    const legend = `
      <div class="chart-legend">
        <span class="legend-item"><i class="leg-swatch" style="background:#059669"></i> Net profit</span>
        <span class="legend-item"><i class="leg-swatch" style="background:#DC2626"></i> Net loss</span>
        <span class="legend-item"><i class="leg-line"></i> Net margin % (breaks on missing years)</span>
      </div>
    `;

    container.innerHTML = `<div class="chart-scroll">${svg}</div>${legend}`;
    bindChartTooltips(container, series, unitMode);
  }

  function renderComplianceMatrix(container, expectedFYs) {
    if (!container) return;
    if (!expectedFYs || expectedFYs.length === 0) {
      container.innerHTML = '<div class="chart-empty">No financial year sequence detected.</div>';
      return;
    }

    const headCells = expectedFYs
      .map(s => `<th>${P.escapeHtml(s.shortLabel)}</th>`)
      .join('');

    const accCells = expectedFYs
      .map(s => {
        if (!s.hasAccounts) {
          return `<td class="mx-cell is-missing" title="FY ${P.escapeHtml(s.fy)}: Accounts missing">Missing</td>`;
        }
        const a = s.accounts;
        if (a.flags.includes('suspected_unit_mislabel')) {
          return `<td class="mx-cell is-warn" title="FY ${P.escapeHtml(s.fy)}: Unit alert (${P.escapeHtml(a.id)})">Unit?</td>`;
        }
        if (a.flags.includes('revised')) {
          return `<td class="mx-cell is-revised" title="FY ${P.escapeHtml(s.fy)}: Revised (${P.escapeHtml(a.id)})">Rev.</td>`;
        }
        if (a.flags.includes('late_filing')) {
          return `<td class="mx-cell is-late" title="FY ${P.escapeHtml(s.fy)}: Filed late (${P.escapeHtml(a.filedIso)})">Late</td>`;
        }
        return `<td class="mx-cell is-ok" title="FY ${P.escapeHtml(s.fy)}: Filed ${P.escapeHtml(P.formatDateIN(a.filedIso))} (${P.escapeHtml(a.id)})">✓</td>`;
      })
      .join('');

    const arCells = expectedFYs
      .map(s => {
        if (!s.hasAnnualReturn) {
          return `<td class="mx-cell is-ar-missing" title="FY ${P.escapeHtml(s.fy)}: Annual return not in dataset">—</td>`;
        }
        const ar = s.annualReturn;
        return `<td class="mx-cell is-ok" title="FY ${P.escapeHtml(s.fy)}: Filed ${P.escapeHtml(P.formatDateIN(ar.filedIso))} (${P.escapeHtml(ar.id)})">✓</td>`;
      })
      .join('');

    container.innerHTML = `
      <div class="matrix-scroll">
        <table class="mx-table" aria-label="Filing completeness matrix by financial year">
          <thead>
            <tr>
              <th class="mx-sticky-col">Filing type</th>
              ${headCells}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th class="mx-sticky-col">Accounts (AOC-4)</th>
              ${accCells}
            </tr>
            <tr>
              <th class="mx-sticky-col">Annual Return (MGT-7)</th>
              ${arCells}
            </tr>
          </tbody>
        </table>
      </div>
    `;
  }

  function bindChartTooltips(container, series, unitMode) {
    let tip = document.getElementById('fs-chart-tooltip');
    if (!tip) {
      tip = document.createElement('div');
      tip.id = 'fs-chart-tooltip';
      tip.className = 'fs-tooltip';
      tip.setAttribute('role', 'tooltip');
      tip.hidden = true;
      document.body.appendChild(tip);
    }

    function showTip(el, idx) {
      const d = series[idx];
      if (!d) return;
      const data = getTooltipData(d, unitMode);
      tip.innerHTML = `
        <div class="tip-head">
          <strong>${P.escapeHtml(data.title)}</strong>
          ${data.badge ? `<span class="badge tone-${P.escapeHtml(data.badgeTone)}">${P.escapeHtml(data.badge)}</span>` : ''}
        </div>
        <div class="tip-rows">
          ${data.rows.map(r => `<div class="tip-row"><span>${P.escapeHtml(r.label)}</span><span>${P.escapeHtml(r.value)}</span></div>`).join('')}
        </div>
        ${data.note ? `<div class="tip-note">${P.escapeHtml(data.note)}</div>` : ''}
      `;
      tip.hidden = false;

      const rect = el.getBoundingClientRect();
      const tipW = tip.offsetWidth || 240;
      const tipH = tip.offsetHeight || 120;
      let left = rect.left + rect.width / 2 - tipW / 2;
      let top = rect.top - tipH - 10;

      if (left < 10) left = 10;
      if (left + tipW > window.innerWidth - 10) left = window.innerWidth - tipW - 10;
      if (top < 10) top = rect.bottom + 10;

      tip.style.left = `${left + window.scrollX}px`;
      tip.style.top = `${top + window.scrollY}px`;
    }

    function hideTip() {
      tip.hidden = true;
    }

    const groups = container.querySelectorAll('.chart-hit-group');
    groups.forEach(g => {
      const idx = Number(g.getAttribute('data-idx'));
      g.addEventListener('mouseenter', () => showTip(g, idx));
      g.addEventListener('mouseleave', hideTip);
      g.addEventListener('focus', () => showTip(g, idx));
      g.addEventListener('blur', hideTip);
      g.addEventListener('click', e => {
        e.stopPropagation();
        showTip(g, idx);
      });
    });

    if (!window.__fsTooltipDocBound) {
      window.__fsTooltipDocBound = true;
      document.addEventListener('click', () => {
        const t = document.getElementById('fs-chart-tooltip');
        if (t) t.hidden = true;
      });
    }
  }

  global.FileSure = global.FileSure || {};
  global.FileSure.Charts = {
    renderRevenueChart,
    renderProfitMarginChart,
    renderComplianceMatrix
  };
})(window);
