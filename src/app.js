(function (global) {
  'use strict';

  const P = global.FileSure.Parser;
  const UI = global.FileSure.UI;
  const SD = global.FileSure.SampleData;

  const state = {
    rawInput: SD.PRESETS.official.raw,
    analysis: null,
    applySuspectedUnitFix: true,
    displayUnit: 'auto',
    timelineFilter: 'all',
    timelineLimit: 30,
    ledgerQuery: '',
    showAuditRows: true,
    ledgerPage: 1
  };

  function runAndRender() {
    state.analysis = P.validateAndAnalyze(state.rawInput);
    const root = document.getElementById('app-root');
    UI.renderApp(root, state.analysis, state);
    bindLedgerControls();
  }

  function loadRaw(raw) {
    state.rawInput = raw;
    state.timelineFilter = 'all';
    state.timelineLimit = 30;
    state.ledgerQuery = '';
    state.ledgerPage = 1;
    runAndRender();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function bindLedgerControls() {
    const search = document.getElementById('ledger-search');
    if (search) {
      let timer = null;
      search.addEventListener('input', e => {
        const val = e.target.value;
        const pos = e.target.selectionStart;
        clearTimeout(timer);
        timer = setTimeout(() => {
          state.ledgerQuery = val;
          state.ledgerPage = 1;
          UI.renderApp(document.getElementById('app-root'), state.analysis, state);
          bindLedgerControls();
          const newSearch = document.getElementById('ledger-search');
          if (newSearch) {
            newSearch.focus();
            try {
              newSearch.setSelectionRange(pos, pos);
            } catch (_) {}
          }
        }, 180);
      });
    }

    const chk = document.getElementById('toggle-audit-rows');
    if (chk) {
      chk.addEventListener('change', e => {
        state.showAuditRows = e.target.checked;
        state.ledgerPage = 1;
        UI.renderApp(document.getElementById('app-root'), state.analysis, state);
        bindLedgerControls();
      });
    }
  }

  function openModal() {
    const modal = document.getElementById('json-modal');
    const ta = document.getElementById('json-textarea');
    if (!modal || !ta) return;
    ta.value = state.rawInput;
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    setTimeout(() => ta.focus(), 50);
  }

  function closeModal() {
    const modal = document.getElementById('json-modal');
    if (!modal) return;
    modal.hidden = true;
    document.body.style.overflow = '';
  }

  function exportCleanJson() {
    if (!state.analysis || state.analysis.status !== 'ok') {
      openModal();
      return;
    }
    const cleanPayload = {
      company: state.analysis.company,
      generated_at: new Date().toISOString(),
      data_health_score: state.analysis.healthScore,
      suspected_unit_fix_applied: state.applySuspectedUnitFix,
      financial_series_lakhs: P.getDisplayFinancialSeries(state.analysis, state.applySuspectedUnitFix).map(d => ({
        financial_year: d.fy,
        missing: d.isMissing,
        revenue_lakhs: d.revenueLakhs,
        profit_lakhs: d.profitLakhs,
        margin_pct: d.marginPct !== null ? Number(d.marginPct.toFixed(2)) : null,
        flagged_unit_anomaly: Boolean(d.isSuspectedAnomaly),
        revised: Boolean(d.isRevised)
      })),
      issues: state.analysis.issues.map(i => ({
        severity: i.severity,
        title: i.title,
        filing_ids: i.filingIds,
        what: i.what,
        how: i.how
      }))
    };

    const blob = new Blob([JSON.stringify(cleanPayload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = state.analysis.company
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48);
    a.href = url;
    a.download = `${slug || 'company'}-normalized-story.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function handleAction(action, target) {
    switch (action) {
      case 'open-modal':
        openModal();
        break;
      case 'close-modal':
        closeModal();
        break;
      case 'apply-json': {
        const ta = document.getElementById('json-textarea');
        closeModal();
        loadRaw(ta ? ta.value : '');
        break;
      }
      case 'clear-json': {
        const ta = document.getElementById('json-textarea');
        if (ta) {
          ta.value = '';
          ta.focus();
        }
        break;
      }
      case 'load-official':
        loadRaw(SD.PRESETS.official.raw);
        break;
      case 'load-stress':
        loadRaw(SD.PRESETS.stress.getRaw());
        break;
      case 'load-preset': {
        const key = target.getAttribute('data-preset');
        const preset = SD.PRESETS[key];
        if (!preset) return;
        const raw = typeof preset.getRaw === 'function' ? preset.getRaw() : preset.raw;
        const ta = document.getElementById('json-textarea');
        if (ta) ta.value = raw;
        closeModal();
        loadRaw(raw);
        break;
      }
      case 'toggle-unit-fix':
        state.applySuspectedUnitFix = !state.applySuspectedUnitFix;
        UI.renderApp(document.getElementById('app-root'), state.analysis, state);
        bindLedgerControls();
        break;
      case 'set-unit':
        state.displayUnit = target.getAttribute('data-unit') || 'auto';
        UI.renderApp(document.getElementById('app-root'), state.analysis, state);
        bindLedgerControls();
        break;
      case 'filter-timeline':
        state.timelineFilter = target.getAttribute('data-filter') || 'all';
        state.timelineLimit = 30;
        UI.renderApp(document.getElementById('app-root'), state.analysis, state);
        bindLedgerControls();
        break;
      case 'timeline-more':
        state.timelineLimit += 25;
        UI.renderApp(document.getElementById('app-root'), state.analysis, state);
        bindLedgerControls();
        break;
      case 'ledger-prev':
        state.ledgerPage = Math.max(1, state.ledgerPage - 1);
        UI.renderApp(document.getElementById('app-root'), state.analysis, state);
        bindLedgerControls();
        break;
      case 'ledger-next':
        state.ledgerPage += 1;
        UI.renderApp(document.getElementById('app-root'), state.analysis, state);
        bindLedgerControls();
        break;
      case 'print-brief':
        window.print();
        break;
      case 'export-json':
        exportCleanJson();
        break;
      default:
        break;
    }
  }

  function init() {
    // Event delegation
    document.addEventListener('click', e => {
      const btn = e.target.closest('[data-action]');
      if (btn) {
        const action = btn.getAttribute('data-action');
        handleAction(action, btn);
        return;
      }
      // Close modal on backdrop click
      const modal = document.getElementById('json-modal');
      if (modal && !modal.hidden && e.target === modal) {
        closeModal();
      }
    });

    // Escape closes modal
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        const modal = document.getElementById('json-modal');
        if (modal && !modal.hidden) closeModal();
      }
    });

    // File upload inside modal
    const fileInput = document.getElementById('json-file-input');
    if (fileInput) {
      fileInput.addEventListener('change', e => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = ev => {
          const text = String(ev.target.result || '');
          const ta = document.getElementById('json-textarea');
          if (ta) ta.value = text;
          closeModal();
          loadRaw(text);
        };
        reader.onerror = () => {
          closeModal();
          loadRaw('{invalid-file-read}');
        };
        reader.readAsText(file);
        fileInput.value = '';
      });
    }

    // Re-render charts cleanly on resize (debounced)
    let resizeTimer = null;
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (state.analysis && state.analysis.status === 'ok') {
          const series = P.getDisplayFinancialSeries(state.analysis, state.applySuspectedUnitFix);
          global.FileSure.Charts.renderRevenueChart(document.getElementById('chart-revenue'), series, state);
          global.FileSure.Charts.renderProfitMarginChart(document.getElementById('chart-profit'), series, state);
        }
      }, 150);
    });

    // Initial render
    runAndRender();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
