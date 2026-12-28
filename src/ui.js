(function (global) {
  'use strict';

  const P = global.FileSure.Parser;
  const N = global.FileSure.Narrative;
  const C = global.FileSure.Charts;

  function sevBadge(severity) {
    if (severity === 'critical') return '<span class="badge tone-red">Critical · Verify</span>';
    if (severity === 'warning') return '<span class="badge tone-amber">Cleaned / Flagged</span>';
    return '<span class="badge tone-navy">Observation</span>';
  }

  function statusBadge(row) {
    if (row.status === 'duplicate_removed') return '<span class="badge tone-slate">Duplicate removed</span>';
    if (row.status === 'superseded') return '<span class="badge tone-indigo">Superseded</span>';
    if (row.flags.includes('suspected_unit_mislabel')) return '<span class="badge tone-amber">Unit alert</span>';
    if (row.flags.includes('impossible_chronology')) return '<span class="badge tone-red">Date anomaly</span>';
    if (row.flags.includes('revised')) return '<span class="badge tone-indigo">Revised</span>';
    if (row.flags.includes('late_filing')) return '<span class="badge tone-slate">Late filing</span>';
    if (!row.dateInfo.valid) return '<span class="badge tone-red">Bad date</span>';
    return '<span class="badge tone-emerald">Active</span>';
  }

  function renderErrorOrEmpty(root, analysis) {
    const isEmpty = analysis.status === 'empty' || analysis.status === 'empty_filings';
    const icon = isEmpty ? '∅' : '!';
    const cls = isEmpty ? 'is-empty' : 'is-error';

    root.innerHTML = `
      <div class="container">
        <div class="state-card ${cls}" role="status">
          <div class="state-icon" aria-hidden="true">${icon}</div>
          <h1 class="state-title">${P.escapeHtml(analysis.errorTitle)}</h1>
          <p class="state-msg">${P.escapeHtml(analysis.errorMessage)}</p>
          ${analysis.errorHint ? `<div class="state-hint">${P.escapeHtml(analysis.errorHint)}</div>` : ''}
          <div class="state-actions">
            <button type="button" class="btn btn-primary" data-action="load-official">Load Tarangini sample</button>
            <button type="button" class="btn" data-action="open-modal">Paste / upload JSON</button>
            <button type="button" class="btn btn-ghost" data-action="load-stress">Try 25-year stress test</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderApp(root, analysis, state) {
    if (!analysis || analysis.status !== 'ok') {
      renderErrorOrEmpty(root, analysis);
      return;
    }

    const series = P.getDisplayFinancialSeries(analysis, state.applySuspectedUnitFix);
    const story = N.buildExecutiveStory(analysis, series, state);
    const allTimeline = N.buildTimelineItems(analysis, series, state);

    const activeUnit = state.displayUnit;
    const latest = story.latest;
    const healthCls =
      analysis.healthScore >= 85 ? 'is-good' : analysis.healthScore >= 60 ? 'is-warn' : 'is-bad';

    // Filter timeline
    const filteredTimeline = allTimeline.filter(item => {
      if (state.timelineFilter === 'all') return true;
      if (Array.isArray(item.categories)) return item.categories.includes(state.timelineFilter);
      return item.category === state.timelineFilter;
    });
    const visibleTimeline = filteredTimeline.slice(0, state.timelineLimit);
    const timelineRemaining = filteredTimeline.length - visibleTimeline.length;

    // Group issues
    const criticalIssues = analysis.issues.filter(i => i.bucket === 'critical');
    const normalizedIssues = analysis.issues.filter(i => i.bucket === 'normalized');
    const complianceIssues = analysis.issues.filter(i => i.bucket === 'compliance');

    // Filter & paginate ledger
    const q = (state.ledgerQuery || '').trim().toLowerCase();
    const filteredRows = analysis.filings.filter(r => {
      if (!state.showAuditRows && (r.status === 'duplicate_removed' || r.status === 'superseded')) {
        return false;
      }
      if (!q) return true;
      const hay = [
        r.id,
        r.form,
        r.financialYear,
        r.filedIso,
        r.filedRaw,
        r.note,
        r.directorName,
        r.lender,
        r.statusReason
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });

    const pageSize = 20;
    const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
    const currentPage = Math.min(state.ledgerPage, totalPages);
    const pageRows = filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

    // Quick alert summary text
    const alertParts = [];
    if (analysis.stats.criticalCount > 0) {
      alertParts.push(`${analysis.stats.criticalCount} critical alert${analysis.stats.criticalCount > 1 ? 's' : ''}`);
    }
    if (analysis.stats.warningCount > 0) {
      alertParts.push(`${analysis.stats.warningCount} auto-cleaned item${analysis.stats.warningCount > 1 ? 's' : ''}`);
    }
    if (analysis.stats.infoCount > 0) {
      alertParts.push(`${analysis.stats.infoCount} note${analysis.stats.infoCount > 1 ? 's' : ''}`);
    }

    const activeSpanText =
      analysis.expectedFYs.length > 0
        ? `FY ${analysis.expectedFYs[0].fy} – FY ${analysis.expectedFYs[analysis.expectedFYs.length - 1].fy}`
        : 'No FY span';

    const hasUnitAnomalies = analysis.unitAnomalies.length > 0;

    root.innerHTML = `
      <div class="container">
        <!-- Quick Jump Nav -->
        <nav class="section-nav" aria-label="Page sections">
          <a class="nav-pill" href="#overview">Overview</a>
          <a class="nav-pill" href="#financials">Revenue &amp; Profit</a>
          <a class="nav-pill" href="#timeline">Year-by-Year Story</a>
          <a class="nav-pill" href="#audit">
            Data Audit
            ${analysis.stats.criticalCount > 0 ? `<span class="nav-count">${analysis.stats.criticalCount}</span>` : ''}
          </a>
          <a class="nav-pill" href="#ledger">Filings Ledger (${analysis.stats.rawCount})</a>
        </nav>

        <!-- Executive Summary / 60-Second Story -->
        <section id="overview" class="hero-card section-block" style="margin-top:12px;">
          <div class="hero-eyebrow">
            <span class="badge tone-navy">${P.escapeHtml(activeSpanText)}</span>
            <span class="badge ${analysis.healthScore >= 85 ? 'tone-emerald' : analysis.healthScore >= 60 ? 'tone-amber' : 'tone-red'}">
              Data health: ${analysis.healthScore}/100 · ${P.escapeHtml(analysis.healthLabel)}
            </span>
            ${analysis.note ? `<span class="sample-disclaimer" title="Dataset note">${P.escapeHtml(analysis.note)}</span>` : ''}
          </div>

          <h1 class="company-title">${P.escapeHtml(analysis.company)}</h1>
          <p class="story-headline">${P.escapeHtml(story.headline)}</p>
          <p class="story-prose">${P.escapeHtml(story.narrative)}</p>

          ${
            analysis.issues.length > 0
              ? `
            <div class="alert-banner" role="note">
              <div class="alert-banner-text">
                <strong>We spotted ${P.escapeHtml(alertParts.join(', '))}.</strong>
                ${P.escapeHtml(story.cautionLine || 'Click through to review how each issue was detected and handled.')}
              </div>
              <a class="alert-banner-link" href="#audit">See data findings →</a>
            </div>
          `
              : ''
          }

          <div class="kpi-grid">
            <div class="kpi-card">
              <span class="kpi-label">${latest ? `FY ${P.escapeHtml(latest.fy)} Revenue` : 'Latest Revenue'}</span>
              <span class="kpi-value">${latest && latest.revenueLakhs !== null ? P.escapeHtml(P.formatMoneyFromLakhs(latest.revenueLakhs, activeUnit)) : '—'}</span>
              <span class="kpi-sub">
                ${
                  story.latestYoY !== null
                    ? `${story.latestYoY >= 0 ? '▲' : '▼'} ${Math.abs(story.latestYoY).toFixed(1)}% ${P.escapeHtml(story.latestYoYLabel)}`
                    : 'No prior year to compare'
                }
              </span>
            </div>

            <div class="kpi-card">
              <span class="kpi-label">${latest ? `FY ${P.escapeHtml(latest.fy)} Net Profit` : 'Latest Profit'}</span>
              <span class="kpi-value ${latest && latest.profitLakhs !== null ? (latest.profitLakhs >= 0 ? 'is-emerald' : 'is-red') : ''}">
                ${latest && latest.profitLakhs !== null ? P.escapeHtml(P.formatMoneyFromLakhs(latest.profitLakhs, activeUnit)) : '—'}
              </span>
              <span class="kpi-sub">
                ${latest && latest.marginPct !== null ? `${latest.marginPct.toFixed(1)}% net margin` : 'Margin unavailable'}
              </span>
            </div>

            <div class="kpi-card">
              <span class="kpi-label">${story.cagr !== null ? `${story.spanYears}-Yr Revenue CAGR` : 'Years Covered'}</span>
              <span class="kpi-value">${story.cagr !== null ? `${story.cagr.toFixed(1)}%` : `${analysis.stats.accountsCount}`}</span>
              <span class="kpi-sub">
                ${
                  story.revMultiple !== null
                    ? `${story.revMultiple.toFixed(1)}× revenue (${P.escapeHtml(story.first.fy)} → ${P.escapeHtml(story.latest.fy)})`
                    : `${analysis.stats.missingFYCount} missing year${analysis.stats.missingFYCount === 1 ? '' : 's'}`
                }
              </span>
            </div>

            <div class="kpi-card">
              <span class="kpi-label">Charge / Loan Status</span>
              <span class="kpi-value ${analysis.loanAnomalies.length > 0 ? 'is-amber' : ''}">${P.escapeHtml(story.loanStatus)}</span>
              <span class="kpi-sub">${P.escapeHtml(story.loanSub)}</span>
            </div>
          </div>

          <div class="meta-strip">
            <div class="meta-item">
              <span>Directors (${analysis.currentDirectors.length}):</span>
              <strong>${analysis.currentDirectors.length ? P.escapeHtml(analysis.currentDirectors.slice(0, 5).join(', ') + (analysis.currentDirectors.length > 5 ? ` +${analysis.currentDirectors.length - 5}` : '')) : 'Not listed'}</strong>
            </div>
            ${
              analysis.latestShareholders !== null
                ? `<div class="meta-item"><span>Shareholders:</span><strong>${analysis.latestShareholders} (as of FY ${P.escapeHtml(analysis.latestShareholdersFY)})</strong></div>`
                : ''
            }
            ${
              analysis.totalRaisedInr > 0
                ? `<div class="meta-item"><span>Equity raised:</span><strong>${P.escapeHtml(P.formatINR(analysis.totalRaisedInr))}</strong></div>`
                : ''
            }
            <div class="meta-item">
              <span>Records:</span>
              <strong>${analysis.stats.activeCount} canonical / ${analysis.stats.rawCount} raw</strong>
            </div>
          </div>
        </section>

        <!-- Section 1: Revenue & Profit Charts -->
        <section id="financials" class="section-block">
          <div class="section-header">
            <div>
              <h2 class="section-title">How revenue and profit changed</h2>
              <p class="section-desc">
                All figures converted from mixed source units (${P.escapeHtml(analysis.distinctUnits.join(', ') || 'none')}) onto one scale. Tap or hover any year for exact filing details.
              </p>
            </div>
            <div class="controls-row">
              ${
                hasUnitAnomalies
                  ? `
                <button
                  type="button"
                  class="toggle-pill ${state.applySuspectedUnitFix ? '' : 'is-raw'}"
                  data-action="toggle-unit-fix"
                  aria-pressed="${state.applySuspectedUnitFix ? 'true' : 'false'}"
                  title="Toggle between flagged crores interpretation and literal as-filed value"
                >
                  <span class="toggle-switch" aria-hidden="true"></span>
                  <span>${state.applySuspectedUnitFix ? 'Flagged fix ON' : 'Strict as-filed'}</span>
                </button>
              `
                  : ''
              }
              <div class="seg-group" role="group" aria-label="Display unit">
                ${[
                  { key: 'auto', label: 'Auto' },
                  { key: 'crores', label: '₹ Cr' },
                  { key: 'lakhs', label: '₹ L' },
                  { key: 'rupees', label: '₹ Full' }
                ]
                  .map(
                    u =>
                      `<button type="button" class="seg-btn ${activeUnit === u.key ? 'is-active' : ''}" data-action="set-unit" data-unit="${u.key}">${u.label}</button>`
                  )
                  .join('')}
              </div>
            </div>
          </div>

          <div class="charts-grid">
            <div class="panel">
              <div class="panel-head">
                <h3 class="panel-title">Annual Revenue</h3>
                <span class="panel-sub">
                  ${
                    hasUnitAnomalies
                      ? state.applySuspectedUnitFix
                        ? `*FY ${analysis.unitAnomalies.map(u => u.financialYear).join(', ')} shown as crores (flagged · verify AOC-4)`
                        : `*FY ${analysis.unitAnomalies.map(u => u.financialYear).join(', ')} shown literally as filed in lakhs`
                      : 'Normalized to unified Indian currency scale'
                  }
                </span>
              </div>
              <div id="chart-revenue"></div>
            </div>

            <div class="panel">
              <div class="panel-head">
                <h3 class="panel-title">Net Profit / Loss &amp; Margin %</h3>
                <span class="panel-sub">Bars show profit (green) or loss (red); line shows net margin %</span>
              </div>
              <div id="chart-profit"></div>
            </div>
          </div>
        </section>

        <!-- Section 2: Year-by-Year Story -->
        <section id="timeline" class="section-block">
          <div class="section-header">
            <div>
              <h2 class="section-title">What happened, year by year</h2>
              <p class="section-desc">Financial statements, board changes, equity raises, loans, and missing-year gaps in plain English.</p>
            </div>
            <div class="filter-tabs" role="tablist" aria-label="Filter timeline">
              ${[
                { key: 'all', label: `All (${allTimeline.length})` },
                { key: 'financials', label: 'Financials' },
                { key: 'people', label: 'People & Equity' },
                { key: 'loans', label: 'Loans' },
                { key: 'issues', label: 'Flagged Only' }
              ]
                .map(
                  t =>
                    `<button type="button" role="tab" aria-selected="${state.timelineFilter === t.key ? 'true' : 'false'}" class="tab-btn ${state.timelineFilter === t.key ? 'is-active' : ''}" data-action="filter-timeline" data-filter="${t.key}">${P.escapeHtml(t.label)}</button>`
                )
                .join('')}
            </div>
          </div>

          ${
            visibleTimeline.length === 0
              ? `<div class="panel"><div class="chart-empty">No timeline events match this filter.</div></div>`
              : `
            <div class="timeline-list">
              ${visibleTimeline
                .map(
                  item => `
                <article class="tl-item ${item.isMissingYear ? 'is-missing' : item.hasIssue ? 'is-issue' : ''}">
                  <div class="tl-top">
                    <div class="tl-badges">
                      <span class="badge tone-${P.escapeHtml(item.badgeTone)}">${P.escapeHtml(item.badge)}</span>
                      ${item.filingIds.map(id => `<span class="tl-id">${P.escapeHtml(id)}</span>`).join('')}
                    </div>
                    <span class="tl-date">${P.escapeHtml(item.dateLabel)}</span>
                  </div>
                  <h3 class="tl-title">${P.escapeHtml(item.title)}</h3>
                  <p class="tl-body">${P.escapeHtml(item.body)}</p>
                  ${
                    item.metrics
                      ? `
                    <div class="tl-metrics">
                      <div class="tl-metric"><span>Revenue</span><strong>${P.escapeHtml(item.metrics.revenue)}</strong></div>
                      <div class="tl-metric"><span>Net Profit / Loss</span><strong class="${item.metrics.profitPositive === true ? 'is-pos' : item.metrics.profitPositive === false ? 'is-neg' : ''}">${P.escapeHtml(item.metrics.profit)}</strong></div>
                      <div class="tl-metric"><span>Margin</span><strong>${P.escapeHtml(item.metrics.margin)}</strong></div>
                    </div>
                  `
                      : ''
                  }
                  ${
                    item.chips && item.chips.length
                      ? `<div class="tl-chips">${item.chips.map(c => `<span class="chip">${P.escapeHtml(c)}</span>`).join('')}</div>`
                      : ''
                  }
                </article>
              `
                )
                .join('')}
            </div>
            ${
              timelineRemaining > 0
                ? `<div class="show-more-wrap"><button type="button" class="btn" data-action="timeline-more">Show ${Math.min(20, timelineRemaining)} more events (${timelineRemaining} remaining)</button></div>`
                : ''
            }
          `
          }
        </section>

        <!-- Section 3: Data Audit & Problems Handled -->
        <section id="audit" class="section-block">
          <div class="section-header">
            <div>
              <h2 class="section-title">Problems found &amp; how we handled them</h2>
              <p class="section-desc">Every anomaly is flagged transparently — we never silently rewrite source filings or invent missing years.</p>
            </div>
          </div>

          <div class="health-bar-card">
            <div class="health-score-wrap">
              <div class="score-ring ${healthCls}">
                ${analysis.healthScore}
                <small>/100</small>
              </div>
              <div>
                <div style="font-weight:750;font-size:15px;">Data quality: ${P.escapeHtml(analysis.healthLabel)}</div>
                <div style="font-size:12.5px;color:var(--ink-muted);">Rule-based score weighted by critical anomalies, hygiene fixes, and compliance gaps.</div>
              </div>
            </div>
            <div class="health-stats">
              <div class="hstat"><strong style="color:var(--red);">${analysis.stats.criticalCount}</strong> critical</div>
              <div class="hstat"><strong style="color:var(--amber);">${analysis.stats.warningCount}</strong> cleaned/revised</div>
              <div class="hstat"><strong style="color:var(--brand);">${analysis.stats.infoCount}</strong> notes</div>
              <div class="hstat"><strong>${analysis.stats.removedCount}</strong> duplicate${analysis.stats.removedCount === 1 ? '' : 's'} removed</div>
            </div>
          </div>

          ${
            analysis.issues.length === 0
              ? `<div class="panel"><div class="chart-empty">No anomalies or formatting conflicts detected in this filings dataset.</div></div>`
              : `
            ${renderIssueGroup('Critical — Verify against original MCA documents', criticalIssues)}
            ${renderIssueGroup('Normalized automatically (original copies preserved)', normalizedIssues)}
            ${renderIssueGroup('Completeness, timeliness & ownership notes', complianceIssues)}
          `
          }
        </section>

        <!-- Section 4: Filing Completeness Matrix & Raw Ledger -->
        <section id="ledger" class="section-block">
          <div class="section-header">
            <div>
              <h2 class="section-title">Filing completeness &amp; audit ledger</h2>
              <p class="section-desc">Inspect coverage by financial year and search every raw, revised, and removed filing record.</p>
            </div>
          </div>

          <div class="panel">
            <div class="panel-head">
              <h3 class="panel-title">Financial Year Filing Matrix</h3>
              <span class="panel-sub">${analysis.stats.accountsCount} Accounts / ${analysis.stats.expectedFYCount} FYs · ${analysis.stats.expectedFYCount - analysis.stats.missingARCount} Annual Returns</span>
            </div>
            <div id="chart-matrix"></div>
          </div>

          <div class="panel">
            <div class="table-toolbar">
              <input
                type="search"
                class="search-input"
                id="ledger-search"
                placeholder="Search ID, form, FY, director, lender, note…"
                value="${P.escapeHtml(state.ledgerQuery)}"
                aria-label="Search filings ledger"
              />
              <label style="display:inline-flex;align-items:center;gap:7px;font-size:13px;color:var(--ink-secondary);cursor:pointer;">
                <input type="checkbox" id="toggle-audit-rows" ${state.showAuditRows ? 'checked' : ''} />
                Show removed &amp; superseded rows (${analysis.stats.removedCount + analysis.stats.supersededCount})
              </label>
            </div>

            <div class="table-scroll">
              <table class="ledger-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Form</th>
                    <th>Filed Date</th>
                    <th>FY</th>
                    <th>Key Details (As Filed)</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  ${
                    pageRows.length === 0
                      ? `<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--ink-muted);">No matching filings found.</td></tr>`
                      : pageRows.map(r => renderLedgerRow(r)).join('')
                  }
                </tbody>
              </table>
            </div>

            <div class="pagination">
              <span>
                Showing ${filteredRows.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, filteredRows.length)} of ${filteredRows.length} rows
              </span>
              <div class="pagination-btns">
                <button type="button" class="btn btn-sm" data-action="ledger-prev" ${currentPage <= 1 ? 'disabled' : ''}>← Prev</button>
                <span class="tabular">Page ${currentPage} / ${totalPages}</span>
                <button type="button" class="btn btn-sm" data-action="ledger-next" ${currentPage >= totalPages ? 'disabled' : ''}>Next →</button>
              </div>
            </div>
          </div>
        </section>
      </div>
    `;

    // Render SVG charts & matrix cleanly after mount
    C.renderRevenueChart(document.getElementById('chart-revenue'), series, state);
    C.renderProfitMarginChart(document.getElementById('chart-profit'), series, state);
    C.renderComplianceMatrix(document.getElementById('chart-matrix'), analysis.expectedFYs);
  }

  function renderIssueGroup(title, issues) {
    if (!issues || issues.length === 0) return '';
    return `
      <h3 class="issue-group-title">${P.escapeHtml(title)} (${issues.length})</h3>
      <div class="issues-grid">
        ${issues
          .map(
            iss => `
          <article class="issue-card sev-${P.escapeHtml(iss.severity)}">
            <div class="issue-head">
              ${sevBadge(iss.severity)}
              <div style="display:flex;gap:4px;flex-wrap:wrap;">
                ${iss.filingIds.slice(0, 4).map(id => `<span class="tl-id">${P.escapeHtml(id)}</span>`).join('')}
                ${iss.filingIds.length > 4 ? `<span class="tl-id">+${iss.filingIds.length - 4}</span>` : ''}
              </div>
            </div>
            <h4 class="issue-title">${P.escapeHtml(iss.title)}</h4>
            <div class="issue-row"><strong>Found:</strong> ${P.escapeHtml(iss.what)}</div>
            <div class="issue-row"><strong>Handled:</strong> ${P.escapeHtml(iss.how)}</div>
            <div class="diff-box">
              <div class="diff-line"><span>Raw</span>${P.escapeHtml(iss.rawPreview)}</div>
              <div class="diff-line is-after"><span>Used</span>${P.escapeHtml(iss.interpretedPreview)}</div>
            </div>
            <div class="issue-row" style="font-size:12px;color:var(--ink-muted);"><strong>CA check:</strong> ${P.escapeHtml(iss.check)}</div>
          </article>
        `
          )
          .join('')}
      </div>
    `;
  }

  function renderLedgerRow(r) {
    let detail = '';
    if (r.formType === 'accounts') {
      const unitStr = r.unitInfo && r.unitInfo.label ? r.unitInfo.label : 'unknown unit';
      detail = `Rev: ${P.escapeHtml(String(r.revenueRaw))} ${P.escapeHtml(unitStr)} · Profit: ${P.escapeHtml(String(r.profitRaw))} ${P.escapeHtml(unitStr)}`;
    } else if (r.formType === 'incorporation') {
      detail = `Directors: ${P.escapeHtml((r.directors || []).join(', ') || '—')} · Cap: ${P.escapeHtml(P.formatINR(r.capitalInr))}`;
    } else if (r.formType === 'annual_return') {
      detail = `Shareholders: ${r.shareholders !== null ? r.shareholders : '—'}`;
    } else if (r.formType === 'share_allotment') {
      detail = `${r.shares !== null ? new Intl.NumberFormat('en-IN').format(r.shares) : '—'} shares · Raised ${P.escapeHtml(P.formatINR(r.raisedInr))}`;
    } else if (r.formType === 'loan_registered' || r.formType === 'loan_repaid') {
      detail = `${P.escapeHtml(r.lender)} · ${P.escapeHtml(P.formatINR(r.amountInr))}`;
    } else if (r.formType === 'director_joined' || r.formType === 'director_left') {
      detail = P.escapeHtml(r.directorName);
    } else if (r.note) {
      detail = P.escapeHtml(r.note.length > 90 ? r.note.slice(0, 90) + '…' : r.note);
    } else {
      detail = '—';
    }

    if (r.note && r.formType === 'accounts') {
      detail += ` <span class="badge tone-indigo" style="margin-left:4px;">${P.escapeHtml(r.note.length > 36 ? r.note.slice(0, 36) + '…' : r.note)}</span>`;
    }
    if (r.statusReason) {
      detail += `<div style="font-size:11.5px;color:var(--ink-muted);margin-top:3px;">${P.escapeHtml(r.statusReason)}</div>`;
    }

    const rawDateBadge =
      r.dateInfo && r.dateInfo.nonIso
        ? `<div style="font-size:11px;color:var(--amber);">raw: ${P.escapeHtml(r.filedRaw)}</div>`
        : '';

    return `
      <tr class="${r.status !== 'active' ? 'is-removed' : ''}">
        <td class="mono" style="font-weight:600;white-space:nowrap;">${P.escapeHtml(r.id)}</td>
        <td style="font-weight:600;color:var(--ink);white-space:nowrap;">${P.escapeHtml(r.form)}</td>
        <td class="tabular" style="white-space:nowrap;">${P.escapeHtml(r.filedIso ? P.formatDateIN(r.filedIso) : 'Unknown')}${rawDateBadge}</td>
        <td class="tabular" style="white-space:nowrap;">${P.escapeHtml(r.financialYear || '—')}</td>
        <td>${detail}</td>
        <td>${statusBadge(r)}</td>
      </tr>
    `;
  }

  global.FileSure = global.FileSure || {};
  global.FileSure.UI = {
    renderApp
  };
})(window);
