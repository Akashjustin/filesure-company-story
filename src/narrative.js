(function (global) {
  'use strict';

  const P = global.FileSure.Parser;

  function buildExecutiveStory(analysis, series, options) {
    const unitMode = options.displayUnit || 'auto';
    const applyFix = Boolean(options.applySuspectedUnitFix);

    const validPoints = series.filter(d => !d.isMissing && d.revenueLakhs !== null && Number.isFinite(d.revenueLakhs));
    const first = validPoints[0] || null;
    const latest = validPoints[validPoints.length - 1] || null;

    let cagr = null;
    let revMultiple = null;
    let spanYears = 0;

    if (first && latest && first.startYear < latest.startYear && first.revenueLakhs > 0 && latest.revenueLakhs > 0) {
      spanYears = latest.startYear - first.startYear;
      revMultiple = latest.revenueLakhs / first.revenueLakhs;
      cagr = (Math.pow(revMultiple, 1 / spanYears) - 1) * 100;
    }

    const lossYears = validPoints.filter(d => d.profitLakhs !== null && d.profitLakhs < 0);
    const profitableYears = validPoints.filter(d => d.profitLakhs !== null && d.profitLakhs >= 0);

    // Build headline
    let headline = '';
    if (!latest) {
      headline = `Corporate filing record for ${analysis.company}`;
    } else if (revMultiple && revMultiple >= 10) {
      headline = `From ${P.formatMoneyFromLakhs(first.revenueLakhs, unitMode)} to ${P.formatMoneyFromLakhs(latest.revenueLakhs, unitMode)}: a ${revMultiple.toFixed(1)}× scale-up over ${spanYears} years.`;
    } else if (revMultiple && revMultiple >= 1.2) {
      headline = `Revenue grew ${((revMultiple - 1) * 100).toFixed(0)}% from FY ${first.fy} to FY ${latest.fy}, reaching ${P.formatMoneyFromLakhs(latest.revenueLakhs, unitMode)}.`;
    } else if (revMultiple && revMultiple < 0.85) {
      headline = `Revenue contracted ${((1 - revMultiple) * 100).toFixed(0)}% between FY ${first.fy} and FY ${latest.fy}.`;
    } else {
      headline = `${analysis.company} reported ${P.formatMoneyFromLakhs(latest.revenueLakhs, unitMode)} in FY ${latest.fy}.`;
    }

    // Plain-English narrative paragraphs
    const sentences = [];

    if (analysis.incorporation) {
      const incDate = P.formatDateIN(analysis.incorporation.filedIso);
      const dirs = analysis.incorporation.directors;
      const cap = analysis.initialCapitalInr ? P.formatINR(analysis.initialCapitalInr) : null;
      sentences.push(
        `Incorporated on ${incDate}${cap ? ` with ${cap} initial capital` : ''}${dirs.length ? ` by ${dirs.join(' and ')}` : ''}.`
      );
    }

    if (first && latest && spanYears > 0) {
      const profitPhrase =
        latest.profitLakhs !== null
          ? latest.profitLakhs >= 0
            ? `a net profit of ${P.formatMoneyFromLakhs(latest.profitLakhs, unitMode)}${latest.marginPct !== null ? ` (${latest.marginPct.toFixed(1)}% margin)` : ''}`
            : `a net loss of ${P.formatMoneyFromLakhs(Math.abs(latest.profitLakhs), unitMode)}`
          : 'no recorded profit figure';

      const lossNote =
        lossYears.length > 0
          ? ` It weathered ${lossYears.length} loss-making year${lossYears.length > 1 ? 's' : ''} (FY ${lossYears.slice(0, 3).map(y => y.fy).join(', FY ')}${lossYears.length > 3 ? '…' : ''})`
          : ` It remained profitable in all ${profitableYears.length} reported financial years`;

      sentences.push(
        `${lossNote} and reached ${P.formatMoneyFromLakhs(latest.revenueLakhs, unitMode)} in revenue with ${profitPhrase} in FY ${latest.fy}${cagr !== null ? ` — a ${cagr.toFixed(1)}% compound annual growth rate` : ''}.`
      );
    }

    if (analysis.totalRaisedInr > 0) {
      sentences.push(
        `The company raised ${P.formatINR(analysis.totalRaisedInr)} through ${analysis.allotments.length} share allotment${analysis.allotments.length > 1 ? 's' : ''}.`
      );
    }

    if (analysis.directorEvents.length > 0 && analysis.currentDirectors.length > 0) {
      const latestJoin = [...analysis.directorEvents].reverse().find(e => e.formType === 'director_joined');
      const latestLeft = [...analysis.directorEvents].reverse().find(e => e.formType === 'director_left');
      if (latestJoin && latestLeft && latestJoin.filedIso === latestLeft.filedIso) {
        sentences.push(
          `On ${P.formatDateIN(latestJoin.filedIso)}, the board transitioned in a single day as ${latestLeft.directorName} exited and ${latestJoin.directorName} joined.`
        );
      }
    }

    // Build concise caution sentence if critical issues exist
    let cautionLine = '';
    if (analysis.stats.criticalCount > 0) {
      const parts = [];
      if (analysis.missingAccountFYs.length > 0) {
        parts.push(`missing FY ${analysis.missingAccountFYs.join(', FY ')}`);
      }
      if (analysis.loanAnomalies.length > 0) {
        parts.push(`a loan repaid before it was registered`);
      }
      if (analysis.unitAnomalies.length > 0) {
        const u = analysis.unitAnomalies[0];
        parts.push(
          applyFix
            ? `a likely 100× unit mislabel in FY ${u.financialYear} (shown corrected in amber)`
            : `a likely 100× unit mislabel in FY ${u.financialYear} (shown literally as filed)`
        );
      }
      if (parts.length > 0) {
        cautionLine = `Before relying on these numbers, verify ${parts.join(', ')}.`;
      } else {
        cautionLine = `We found ${analysis.stats.criticalCount} critical data alert${analysis.stats.criticalCount > 1 ? 's' : ''} worth confirming against original MCA filings.`;
      }
    }

    // Previous valid year for YoY comparison on KPI card
    let latestYoY = null;
    let latestYoYLabel = '';
    if (validPoints.length >= 2) {
      const prev = validPoints[validPoints.length - 2];
      if (prev.revenueLakhs > 0 && latest.revenueLakhs !== null) {
        const yearGap = latest.startYear - prev.startYear;
        latestYoY = ((latest.revenueLakhs - prev.revenueLakhs) / prev.revenueLakhs) * 100;
        latestYoYLabel = yearGap === 1 ? `vs FY ${prev.fy}` : `over ${yearGap} yrs vs FY ${prev.fy}`;
      }
    }

    // Loan summary text
    let loanStatus = 'No loans';
    let loanSub = 'No charges filed';
    if (analysis.loanAnomalies.length > 0) {
      loanStatus = 'Verify';
      loanSub = `${analysis.loanAnomalies.length} disputed date${analysis.loanAnomalies.length > 1 ? 's' : ''}`;
    } else if (analysis.loanPairs.length > 0) {
      const activeLoans = analysis.filings.filter(f => f.status === 'active' && f.formType === 'loan_registered').length;
      if (analysis.loanPairs.length >= activeLoans) {
        loanStatus = 'Repaid';
        loanSub = `${analysis.loanPairs.length} charge${analysis.loanPairs.length > 1 ? 's' : ''} satisfied`;
      } else {
        loanStatus = 'Open';
        loanSub = `${activeLoans - analysis.loanPairs.length} active charge`;
      }
    } else {
      const activeLoans = analysis.filings.filter(f => f.status === 'active' && f.formType === 'loan_registered');
      if (activeLoans.length > 0) {
        const sumInr = activeLoans.reduce((s, l) => s + (l.amountInr || 0), 0);
        loanStatus = sumInr > 0 ? P.formatINR(sumInr) : `${activeLoans.length} active`;
        loanSub = `${activeLoans.length} charge registered`;
      }
    }

    // Peak revenue year
    const peak = validPoints.reduce(
      (best, curr) => (!best || curr.revenueLakhs > best.revenueLakhs ? curr : best),
      null
    );

    return {
      headline,
      narrative: sentences.join(' '),
      cautionLine,
      first,
      latest,
      peak,
      cagr,
      revMultiple,
      spanYears,
      latestYoY,
      latestYoYLabel,
      lossYears,
      profitableYears,
      loanStatus,
      loanSub
    };
  }

  function buildTimelineItems(analysis, series, options) {
    const unitMode = options.displayUnit || 'auto';
    const items = [];
    const seriesByFY = new Map(series.map(d => [d.fy, d]));

    // Group active non-account, non-AR events cleanly
    const activeEvents = analysis.filings.filter(
      r =>
        r.status === 'active' &&
        r.formType !== 'accounts' &&
        r.formType !== 'annual_return'
    );

    // Pair same-day director leave + join into one crisp board transition event
    const dirLeftByDate = new Map();
    const dirJoinByDate = new Map();
    const consumedIdx = new Set();

    activeEvents.forEach(ev => {
      if (ev.formType === 'director_left' && ev.filedIso) {
        if (!dirLeftByDate.has(ev.filedIso)) dirLeftByDate.set(ev.filedIso, []);
        dirLeftByDate.get(ev.filedIso).push(ev);
      } else if (ev.formType === 'director_joined' && ev.filedIso) {
        if (!dirJoinByDate.has(ev.filedIso)) dirJoinByDate.set(ev.filedIso, []);
        dirJoinByDate.get(ev.filedIso).push(ev);
      }
    });

    dirLeftByDate.forEach((lefts, date) => {
      const joins = dirJoinByDate.get(date);
      if (joins && joins.length > 0 && lefts.length === 1 && joins.length === 1) {
        const l = lefts[0], j = joins[0];
        consumedIdx.add(l.rowIndex);
        consumedIdx.add(j.rowIndex);
        items.push({
          sortKey: date,
          category: 'people',
          badge: 'Board change',
          badgeTone: 'indigo',
          dateLabel: P.formatDateIN(date),
          fyLabel: null,
          filingIds: [l.id, j.id],
          title: `Director transition: ${l.directorName} → ${j.directorName}`,
          body: `${l.directorName} resigned and ${j.directorName} was appointed on the same day, keeping board continuity uninterrupted.`,
          chips: [`Left: ${l.directorName}`, `Joined: ${j.directorName}`],
          hasIssue: false
        });
      }
    });

    activeEvents.forEach(ev => {
      if (consumedIdx.has(ev.rowIndex)) return;
      const sortKey = ev.filedIso || '9999-99-99';

      if (ev.formType === 'incorporation') {
        items.push({
          sortKey,
          category: 'people',
          badge: 'Incorporated',
          badgeTone: 'navy',
          dateLabel: P.formatDateIN(ev.filedIso),
          fyLabel: null,
          filingIds: [ev.id],
          title: `${analysis.company} was incorporated`,
          body: `Founded${ev.directors.length ? ` with ${ev.directors.length} first director${ev.directors.length > 1 ? 's' : ''}: ${ev.directors.join(', ')}` : ''}${ev.capitalInr ? `. Initial paid-up capital: ${P.formatINR(ev.capitalInr)} (${P.formatExactINR(ev.capitalInr)})` : ''}.`,
          chips: ev.note ? [ev.note.slice(0, 80) + (ev.note.length > 80 ? '…' : '')] : [],
          hasIssue: false
        });
      } else if (ev.formType === 'share_allotment') {
        const pps = ev.pricePerShare !== null ? `₹${P.formatNumberIN(ev.pricePerShare, 0)}/share` : null;
        items.push({
          sortKey,
          category: 'people',
          badge: 'Equity raised',
          badgeTone: 'emerald',
          dateLabel: P.formatDateIN(ev.filedIso),
          fyLabel: null,
          filingIds: [ev.id],
          title: `Raised ${ev.raisedInr !== null ? P.formatINR(ev.raisedInr) : 'equity capital'} via share allotment`,
          body: `Allotted ${ev.shares !== null ? new Intl.NumberFormat('en-IN').format(ev.shares) : '—'} shares${pps ? ` at an implied ${pps}` : ''}. Note: verify Form PAS-3 for face value vs securities premium split.`,
          chips: pps ? [`Implied ${pps}`] : [],
          hasIssue: false
        });
      } else if (ev.formType === 'loan_registered') {
        const flagged = ev.flags.includes('disputed_repayment');
        items.push({
          sortKey,
          category: 'loans',
          badge: flagged ? 'Loan · Verify' : 'Loan registered',
          badgeTone: flagged ? 'amber' : 'slate',
          dateLabel: P.formatDateIN(ev.filedIso),
          fyLabel: null,
          filingIds: [ev.id],
          title: `${ev.amountInr !== null ? P.formatINR(ev.amountInr) : ''} charge registered with ${ev.lender}`.trim(),
          body: flagged
            ? `A matching repayment filing is dated BEFORE this registration date. Treat charge status as unverified until confirmed against Form CHG-4.`
            : `Secured borrowing or credit facility registered against company assets.`,
          chips: flagged ? ['Disputed repayment date'] : [],
          hasIssue: flagged
        });
      } else if (ev.formType === 'loan_repaid') {
        const pair = analysis.loanPairs.find(p => p.repaid.rowIndex === ev.rowIndex);
        const impossible = pair && pair.impossible;
        items.push({
          sortKey: impossible ? (pair.registered.filedIso || sortKey) + '-z' : sortKey,
          category: impossible ? 'issues' : 'loans',
          badge: impossible ? 'Date anomaly' : 'Loan repaid',
          badgeTone: impossible ? 'red' : 'emerald',
          dateLabel: P.formatDateIN(ev.filedIso),
          fyLabel: null,
          filingIds: [ev.id],
          title: impossible
            ? `Loan repayment dated ${Math.abs(pair.gapDays)} days BEFORE registration`
            : `${ev.amountInr !== null ? P.formatINR(ev.amountInr) : ''} loan repaid to ${ev.lender}`.trim(),
          body: impossible
            ? `Filing ${ev.id} records repayment of ${P.formatINR(ev.amountInr)} to ${ev.lender} on ${P.formatDateIN(ev.filedIso)}, which is ${Math.abs(pair.gapDays)} days earlier than registration ${pair.registered.id} (${P.formatDateIN(pair.registered.filedIso)}). We placed this card next to the loan so you don’t miss the contradiction.`
            : `Charge satisfaction recorded with ${ev.lender}.`,
          chips: impossible ? [`As filed: ${ev.filedIso}`, `Gap: ${pair.gapDays} days`, 'Verify CHG-4'] : [],
          hasIssue: impossible,
          categories: ['loans', 'issues']
        });
      } else if (ev.formType === 'director_joined' || ev.formType === 'director_left') {
        const isJoin = ev.formType === 'director_joined';
        items.push({
          sortKey,
          category: 'people',
          badge: isJoin ? 'Director joined' : 'Director left',
          badgeTone: isJoin ? 'indigo' : 'slate',
          dateLabel: P.formatDateIN(ev.filedIso),
          fyLabel: null,
          filingIds: [ev.id],
          title: `${ev.directorName} ${isJoin ? 'joined' : 'left'} the board`,
          body: isJoin
            ? `Appointed as director on ${P.formatDateIN(ev.filedIso)}.`
            : `Ceased to be a director on ${P.formatDateIN(ev.filedIso)}.`,
          chips: [],
          hasIssue: false
        });
      } else {
        items.push({
          sortKey,
          category: 'other',
          badge: ev.form,
          badgeTone: 'slate',
          dateLabel: P.formatDateIN(ev.filedIso),
          fyLabel: ev.financialYear ? `FY ${ev.financialYear}` : null,
          filingIds: [ev.id],
          title: `${ev.form}${ev.financialYear ? ` · FY ${ev.financialYear}` : ''}`,
          body: ev.note || 'Routine statutory filing recorded.',
          chips: [],
          hasIssue: !ev.dateInfo.valid
        });
      }
    });

    // Add one clear card for each Financial Year (including Missing FY gaps!)
    series.forEach((d, idx) => {
      const sortKey = `${d.startYear + 1}-03-31`;
      if (d.isMissing) {
        items.push({
          sortKey,
          category: 'issues',
          badge: 'Missing year',
          badgeTone: 'red',
          dateLabel: `Apr ${d.startYear} – Mar ${d.startYear + 1}`,
          fyLabel: `FY ${d.fy}`,
          filingIds: [],
          title: `FY ${d.fy} is missing from the filings`,
          body: `No Accounts or Annual Return filing was found for FY ${d.fy}. We intentionally leave this period blank rather than guessing or interpolating revenue and profit.`,
          chips: ['No Accounts filing', 'No Annual Return'],
          hasIssue: true,
          isMissingYear: true,
          categories: ['financials', 'issues']
        });
        return;
      }

      const acc = d.filing;
      // Find previous valid year for YoY narrative
      let prev = null;
      for (let k = idx - 1; k >= 0; k--) {
        if (!series[k].isMissing && series[k].revenueLakhs !== null) {
          prev = series[k];
          break;
        }
      }

      let yoyText = '';
      if (prev && prev.revenueLakhs > 0 && d.revenueLakhs !== null) {
        const pct = ((d.revenueLakhs - prev.revenueLakhs) / prev.revenueLakhs) * 100;
        const yrGap = d.startYear - prev.startYear;
        yoyText = ` ${pct >= 0 ? 'Up' : 'Down'} ${Math.abs(pct).toFixed(1)}% ${yrGap === 1 ? `from FY ${prev.fy}` : `over ${yrGap} years vs FY ${prev.fy}`}.`;
      }

      const chips = [];
      if (acc.unitInfo && acc.unitInfo.valid) chips.push(`Filed in ${acc.unitInfo.label}`);
      if (d.isRevised) chips.push('Revised filing');
      if (d.isLate) chips.push(`Filed ${acc.daysAfterOct30}d after Oct 30`);
      if (acc.flags.includes('deduplicated')) chips.push('Duplicate removed');
      if (d.isSuspectedAnomaly) chips.push(d.isCorrected ? 'Shown as Crores*' : 'Literal as-filed*');
      if (d.hasAnnualReturn && d.annualReturn.shareholders !== null) {
        chips.push(`${d.annualReturn.shareholders} shareholders`);
      }

      const profWord =
        d.profitLakhs === null
          ? 'no profit value'
          : d.profitLakhs >= 0
            ? `${P.formatMoneyFromLakhs(d.profitLakhs, unitMode)} profit`
            : `${P.formatMoneyFromLakhs(Math.abs(d.profitLakhs), unitMode)} loss`;

      const notes = [];
      if (d.isRevised && acc.revisionInfo) {
        notes.push(
          `Supersedes ${acc.revisionInfo.previousId} (${P.formatMoneyFromLakhs(acc.revisionInfo.previousRevenueLakhs, unitMode)} rev, ${P.formatMoneyFromLakhs(acc.revisionInfo.previousProfitLakhs, unitMode)} profit) filed ${P.formatDateIN(acc.revisionInfo.previousDate)}.`
        );
      }
      if (d.isSuspectedAnomaly) {
        notes.push(
          d.isCorrected
            ? `Original filing states "${acc.revenueRaw} ${acc.unitInfo.label}". Chart & summary apply the flagged crores interpretation (${P.formatMoneyFromLakhs(d.revenueLakhs, unitMode)}) because margin stays consistent with neighboring years.`
            : `Showing literal as-filed value (${acc.revenueRaw} ${acc.unitInfo.label}). Switch toggle above to preview the likely crores interpretation.`
        );
      }
      if (d.isLate && d.fy === '2019-20') {
        notes.push('Filed in January 2021 (FY 2019-20 had MCA pandemic-era filing extensions).');
      }

      const isIssue = d.isSuspectedAnomaly || d.isRevised || d.hasUnitError || d.hasNumError || d.isLate || acc.flags.includes('deduplicated');

      items.push({
        sortKey,
        category: 'financials',
        categories: isIssue ? ['financials', 'issues'] : ['financials'],
        badge: d.isSuspectedAnomaly ? 'Accounts · Unit alert' : d.isRevised ? 'Accounts · Revised' : 'Accounts',
        badgeTone: d.isSuspectedAnomaly ? 'amber' : d.isRevised ? 'indigo' : 'emerald',
        dateLabel: `Filed ${P.formatDateIN(acc.filedIso)}`,
        fyLabel: `FY ${d.fy}`,
        filingIds: [acc.id, ...(d.hasAnnualReturn ? [d.annualReturn.id] : [])],
        title: `FY ${d.fy}: ${P.formatMoneyFromLakhs(d.revenueLakhs, unitMode)} revenue, ${profWord}`,
        body: `Margin ${d.marginPct !== null ? `${d.marginPct >= 0 ? '' : '−'}${Math.abs(d.marginPct).toFixed(1)}%` : '—'}.${yoyText}${notes.length ? ' ' + notes.join(' ') : ''}`,
        metrics: {
          revenue: P.formatMoneyFromLakhs(d.revenueLakhs, unitMode),
          profit: P.formatMoneyFromLakhs(d.profitLakhs, unitMode),
          profitPositive: d.profitLakhs !== null ? d.profitLakhs >= 0 : null,
          margin: d.marginPct !== null ? `${d.marginPct.toFixed(1)}%` : '—'
        },
        chips,
        hasIssue: isIssue
      });
    });

    items.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    return items;
  }

  global.FileSure = global.FileSure || {};
  global.FileSure.Narrative = {
    buildExecutiveStory,
    buildTimelineItems
  };
})(window);
