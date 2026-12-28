(function (global) {
  'use strict';

  const OFFICIAL_FILINGS = {
    note: 'This company and every figure are made up.',
    company: 'Tarangini Packaging Private Limited',
    filings: [
      {
        id: 'S1001',
        form: 'Incorporation',
        filed: '2016-07-11',
        financial_year: null,
        directors: ['Meera Joshi', 'Arvind Rao'],
        capital_inr: 100000
      },
      {
        id: 'S1014',
        form: 'Accounts',
        filed: '2017-10-28',
        financial_year: '2016-17',
        unit: 'rupees',
        revenue: 1840000,
        profit: -310000
      },
      {
        id: 'S1015',
        form: 'Annual return',
        filed: '2017-11-26',
        financial_year: '2016-17',
        shareholders: 2
      },
      {
        id: 'S1042',
        form: 'Accounts',
        filed: '2018-10-30',
        financial_year: '2017-18',
        unit: 'lakhs',
        revenue: 96.4,
        profit: 4.1
      },
      {
        id: 'S1043',
        form: 'Annual return',
        filed: '2018-11-29',
        financial_year: '2017-18',
        shareholders: 2
      },
      {
        id: 'S1077',
        form: 'Share allotment',
        filed: '2019-02-15',
        financial_year: null,
        shares: 15000,
        raised_inr: 4500000
      },
      {
        id: 'S1081',
        form: 'Accounts',
        filed: '29/10/2019',
        financial_year: '2018-19',
        unit: 'lakhs',
        revenue: 214.7,
        profit: 18.2
      },
      {
        id: 'S1081',
        form: 'Accounts',
        filed: '2019-10-29',
        financial_year: '2018-19',
        unit: 'lakhs',
        revenue: 214.7,
        profit: 18.2
      },
      {
        id: 'S1102',
        form: 'Loan registered',
        filed: '2020-01-20',
        financial_year: null,
        lender: 'Sample Bank',
        amount_inr: 12000000
      },
      {
        id: 'S1129',
        form: 'Accounts',
        filed: '2021-01-12',
        financial_year: '2019-20',
        unit: 'lakhs',
        revenue: 198.3,
        profit: -22.6
      },
      {
        id: 'S1130',
        form: 'Director left',
        filed: '2020-12-02',
        financial_year: null,
        name: 'Arvind Rao'
      },
      {
        id: 'S1131',
        form: 'Director joined',
        filed: '2020-12-02',
        financial_year: null,
        name: 'Farah Khan'
      },
      {
        id: 'S1166',
        form: 'Accounts',
        filed: '2022-10-27',
        financial_year: '2021-22',
        unit: 'lakhs',
        revenue: 402.9,
        profit: 31.5
      },
      {
        id: 'S1171',
        form: 'Accounts',
        filed: '2022-12-15',
        financial_year: '2021-22',
        unit: 'lakhs',
        revenue: 412.9,
        profit: 29.8,
        note: 'Revised'
      },
      {
        id: 'S1190',
        form: 'Loan repaid',
        filed: '2019-06-30',
        financial_year: null,
        lender: 'Sample Bank',
        amount_inr: 12000000
      },
      {
        id: 'S1204',
        form: 'Accounts',
        filed: '2023-10-29',
        financial_year: '2022-23',
        unit: 'crores',
        revenue: 6.38,
        profit: 0.54
      },
      {
        id: 'S1205',
        form: 'Annual return',
        filed: '2023-11-28',
        financial_year: '2022-23',
        shareholders: 5
      },
      {
        id: 'S1239',
        form: 'Accounts',
        filed: '2024-10-30',
        financial_year: '2023-24',
        unit: 'lakhs',
        revenue: 8.91,
        profit: 0.77
      },
      {
        id: 'S1266',
        form: 'Accounts',
        filed: '2025-10-30',
        financial_year: '2024-25',
        unit: 'lakhs',
        revenue: 1124.6,
        profit: 102.3
      }
    ]
  };

  function generateStressDataset() {
    const startYear = 2001;
    const totalYears = 25;
    const filings = [];
    let seq = 2000;
    const nextId = () => 'L' + String(++seq);
    const directors = [
      'Priya Deshmukh',
      'Vikramaditya Subramanian',
      'Ananya Chatterjee',
      'Rohan Kulkarni',
      'Siddharth Menon',
      'Kavita Nair',
      'Harshvardhan Patel',
      'Nandini Iyer'
    ];

    filings.push({
      id: nextId(),
      form: 'Incorporation',
      filed: '2001-04-12',
      financial_year: null,
      directors: directors.slice(0, 3),
      capital_inr: 500000,
      note: 'Initial incorporation with extended registered-office annexure and multi-line objects clause covering industrial automation, packaging polymers, precision tooling, and cold-chain logistics across Western and Southern India.'
    });

    let revLakhs = 42.5;
    let shareholders = 3;

    for (let i = 0; i < totalYears; i++) {
      const y1 = startYear + i;
      const y2 = String((y1 + 1) % 100).padStart(2, '0');
      const fy = `${y1}-${y2}`;
      const filedYear = y1 + 1;

      // Deterministic pseudo-random wave
      const wave = Math.sin(i * 1.15) * 0.14;
      const growth = i === 8 || i === 19 ? -0.11 : 0.18 + wave;
      revLakhs = Math.max(25, revLakhs * (1 + growth));
      const margin = i === 8 || i === 19 ? -0.045 : 0.055 + (i % 5) * 0.011;
      const profitLakhs = revLakhs * margin;

      // Skip FY 2009-10 and FY 2018-19 to test missing year handling
      if (i !== 8 && i !== 17) {
        const useCrores = revLakhs >= 500 && i % 3 === 0;
        const useRupees = i === 0 || i === 1;
        const unit = useCrores ? 'crores' : useRupees ? 'rupees' : 'lakhs';
        const factor = useCrores ? 1 / 100 : useRupees ? 100000 : 1;

        const accId = nextId();
        const revRounded = Number((revLakhs * factor).toFixed(useRupees ? 0 : 2));
        const profRounded = Number((profitLakhs * factor).toFixed(useRupees ? 0 : 2));

        filings.push({
          id: accId,
          form: 'Accounts',
          filed: i % 6 === 2 ? `28/10/${filedYear}` : `${filedYear}-10-28`,
          financial_year: fy,
          unit,
          revenue: revRounded,
          profit: profRounded
        });

        // Add occasional exact duplicate
        if (i === 5 || i === 14) {
          filings.push({
            id: accId,
            form: 'Accounts',
            filed: `${filedYear}-10-28`,
            financial_year: fy,
            unit,
            revenue: revRounded,
            profit: profRounded
          });
        }

        // Add occasional revised filing
        if (i === 11 || i === 21) {
          filings.push({
            id: nextId(),
            form: 'Accounts',
            filed: `${filedYear}-12-18`,
            financial_year: fy,
            unit,
            revenue: Number((revRounded * 1.035).toFixed(useRupees ? 0 : 2)),
            profit: Number((profRounded * 0.94).toFixed(useRupees ? 0 : 2)),
            note: 'Revised after statutory audit reconciliation of interstate inventory transit and GST input credit adjustments across multiple manufacturing units.'
          });
        }
      }

      // Annual returns (skip a few)
      if (i % 4 !== 3) {
        if (i % 5 === 0 && i > 0) shareholders += 2;
        filings.push({
          id: nextId(),
          form: 'Annual return',
          filed: `${filedYear}-11-27`,
          financial_year: fy,
          shareholders
        });
      }

      // Bulk routine compliance / event filings to reach ~480+ records
      const eventTypes = [
        'Share allotment',
        'Director joined',
        'Director left',
        'Loan registered',
        'Loan repaid'
      ];
      for (let j = 0; j < 17; j++) {
        const month = String((j % 11) + 1).padStart(2, '0');
        const day = String(((j * 3 + i) % 27) + 1).padStart(2, '0');
        const type = eventTypes[(i + j) % eventTypes.length];

        if (type === 'Share allotment' && j % 6 === 0) {
          filings.push({
            id: nextId(),
            form: 'Share allotment',
            filed: `${y1}-${month}-${day}`,
            financial_year: null,
            shares: 5000 + i * 500,
            raised_inr: (5000 + i * 500) * 180,
            note: `Tranche ${j + 1} allotment supporting regional warehouse expansion.`
          });
        } else if (type === 'Loan registered' && j % 5 === 0) {
          filings.push({
            id: nextId(),
            form: 'Loan registered',
            filed: `${y1}-${month}-${day}`,
            financial_year: null,
            lender: `National Bank Branch ${j + 1}`,
            amount_inr: (40 + i * 4) * 100000
          });
        } else if (type === 'Loan repaid' && j % 5 === 1) {
          filings.push({
            id: nextId(),
            form: 'Loan repaid',
            filed: `${y1}-${month}-${day}`,
            financial_year: null,
            lender: `National Bank Branch ${j}`,
            amount_inr: (40 + i * 4) * 100000
          });
        } else if (type === 'Director joined' && j === 4 && i < directors.length - 1) {
          filings.push({
            id: nextId(),
            form: 'Director joined',
            filed: `${y1}-${month}-${day}`,
            financial_year: null,
            name: directors[(i + 2) % directors.length]
          });
        } else if (type === 'Director left' && j === 8 && i > 2) {
          filings.push({
            id: nextId(),
            form: 'Director left',
            filed: `${y1}-${month}-${day}`,
            financial_year: null,
            name: directors[(i + 1) % directors.length]
          });
        } else {
          filings.push({
            id: nextId(),
            form: 'Compliance notice',
            filed: `${y1}-${month}-${day}`,
            financial_year: fy,
            note: `Routine ROC filing #${i + 1}.${j + 1}: register update, board resolution, or charge modification recorded during standard statutory review.`
          });
        }
      }
    }

    // Inject one clean 100x unit anomaly near the end (scale down actual 2023-24 values by 100)
    const target = filings.find(f => f.form === 'Accounts' && f.financial_year === '2023-24');
    if (target) {
      const currRevLakhs = target.unit === 'crores' ? target.revenue * 100 : target.revenue;
      const currProfLakhs = target.unit === 'crores' ? target.profit * 100 : target.profit;
      target.unit = 'lakhs';
      target.revenue = Number((currRevLakhs / 100).toFixed(2));
      target.profit = Number((currProfLakhs / 100).toFixed(2));
    }

    return {
      note: 'Synthetic stress-test dataset with 25 years and 480+ filings.',
      company:
        'Vardhaman Industrial Precision Polymers & Cold-Chain Packaging Systems Private Limited (Long-Name Stress Test)',
      filings
    };
  }

  const PRESETS = {
    official: {
      id: 'official',
      label: 'Tarangini Packaging (Official)',
      description: 'Original 19-record sample from filings.json',
      raw: JSON.stringify(OFFICIAL_FILINGS, null, 2)
    },
    empty: {
      id: 'empty',
      label: 'Empty Input',
      description: 'Company with zero filings',
      raw: JSON.stringify(
        {
          note: 'Empty dataset test',
          company: 'Aarambh Ventures Private Limited',
          filings: []
        },
        null,
        2
      )
    },
    malformed: {
      id: 'malformed',
      label: 'Broken JSON Syntax',
      description: 'Unclosed brace and trailing comma',
      raw: '{\n  "company": "Broken Corp",\n  "filings": [\n    { "id": "X1", "form": "Accounts", "revenue": 12.5, }\n'
    },
    wrongSchema: {
      id: 'wrongSchema',
      label: 'Dirty / Wrong + XSS Test',
      description: 'Bad dates, unknown units, missing IDs, script tags',
      raw: JSON.stringify(
        {
          company: '<img src=x onerror=alert(1)> Test & Co. Private Limited',
          filings: [
            null,
            {
              id: 'W1',
              form: 'Accounts',
              filed: '2023-02-31',
              financial_year: '2022-23',
              unit: 'crores',
              revenue: 'not-a-number',
              profit: 0.4
            },
            {
              form: 'Accounts',
              filed: '2024-10-15',
              financial_year: '2023-24',
              unit: 'bazillions',
              revenue: 120,
              profit: -15
            },
            {
              id: 'W3',
              form: 'Accounts',
              filed: '2025-10-20',
              financial_year: '2024-25',
              unit: 'lakhs',
              revenue: 245.5,
              profit: 21.8,
              note: '<script>alert("xss")</script>Clean note after escaping'
            },
            {
              id: 'W3',
              form: 'Accounts',
              filed: '2025-10-22',
              financial_year: '2024-25',
              unit: 'lakhs',
              revenue: 999.9,
              profit: 111.1
            }
          ]
        },
        null,
        2
      )
    },
    stress: {
      id: 'stress',
      label: 'Very Long (25 yrs, 480+ rows)',
      description: 'High-volume stress test with long names & pagination',
      getRaw: () => JSON.stringify(generateStressDataset(), null, 2)
    }
  };

  global.FileSure = global.FileSure || {};
  global.FileSure.SampleData = {
    OFFICIAL_FILINGS,
    PRESETS,
    generateStressDataset
  };
})(window);
