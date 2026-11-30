/* =========================================================
   SchemeSetu — script.js
   1. Scheme database + eligibility rules (pure logic)
   2. Matching engine
   3. UI (form, results, filters, saved shortlist)
   Everything runs in the browser; no data is sent anywhere.
   ========================================================= */
'use strict';

/* ---------- Helpers ---------- */
const clamp = (n) => Math.max(10, Math.min(99, Math.round(n)));
const no = (blocker) => ({ status: 'no', score: 0, blocker });
const match = (score, reasons, cautions = [], next = null) =>
  ({ status: 'match', score: clamp(score), reasons, cautions, next });
const partial = (score, reasons, cautions = [], next = null) =>
  ({ status: 'partial', score: Math.min(clamp(score), 69), reasons, cautions, next });

const TAG_LABELS = {
  loan: 'Loan',
  subsidy: 'Subsidy',
  guarantee: 'Collateral-free',
  startup: 'Startup',
  support: 'Training & support',
  artisan: 'Artisans & vendors',
  register: 'Registration'
};

function groupsOf(p) {
  const g = [];
  if (p.isSC) g.push('Scheduled Caste');
  if (p.isST) g.push('Scheduled Tribe');
  if (p.isOBC) g.push('OBC');
  if (p.isMinority) g.push('minority community');
  if (p.isWoman) g.push('woman entrepreneur');
  if (p.isTrans) g.push('transgender');
  if (p.disability) g.push('person with disability');
  if (p.region) g.push('NE / hill / border / aspirational area');
  return g;
}

function mudraTier(f) {
  if (f <= 0.5) return 'Shishu (up to ₹50,000)';
  if (f <= 5) return 'Kishore (₹50,001 – ₹5 lakh)';
  if (f <= 10) return 'Tarun (₹5 – ₹10 lakh)';
  return 'Tarun Plus (₹10 – ₹20 lakh)';
}

function pmegpSubsidy(p) {
  if (p.special) return p.area === 'rural' ? 35 : 25;
  return p.area === 'rural' ? 25 : 15;
}

/* ---------- 1. Scheme database ---------- */
const SCHEMES = [
  {
    id: 'sui',
    name: 'Stand-Up India',
    ministry: 'Ministry of Finance (DFS) · SIDBI',
    tags: ['loan', 'guarantee'],
    url: 'https://www.standupmitra.in/',
    summary: 'Bank loans of ₹10 lakh to ₹1 crore for SC/ST and women entrepreneurs setting up a brand-new (greenfield) enterprise.',
    benefits: () => [
      'Composite loan (term loan + working capital) from ₹10 lakh up to ₹1 crore',
      'For new manufacturing, services, trading or agri-allied enterprises',
      'Collateral-free cover available through the credit guarantee fund for Stand-Up India loans',
      'Help with project reports and applications via the Stand-Up Mitra portal'
    ],
    docs: ['Caste certificate (SC/ST applicants)', 'Detailed project report / business plan', 'Address proof', 'Last 6 months bank statement'],
    evaluate(p) {
      if (!(p.isSC || p.isST || p.isWoman)) return no('Open only to SC/ST and/or women entrepreneurs.');
      if (p.stage !== 'idea') return no('Stand-Up India funds only greenfield (brand-new) enterprises, not existing businesses.');
      if (p.funding < 10) return no('Loans start at ₹10 lakh. Your requirement is lower, so PMEGP or Mudra may suit you better.');
      if (p.funding > 100) return no('Loans under this scheme are capped at ₹1 crore.');
      if (p.hist.defaulter) return no('The borrower must not be in default to any bank or financial institution.');
      const reasons = ['Brand-new venture, which is what the scheme finances'];
      let score = 68;
      if (p.isSC || p.isST) { score += 9; reasons.push(`You belong to a ${p.isSC ? 'Scheduled Caste' : 'Scheduled Tribe'}, a core target group`); }
      if (p.isWoman) { score += 9; reasons.push('Women entrepreneurs are a core target group'); }
      score += 6; reasons.push('Your funding need sits inside the ₹10 lakh – ₹1 crore range');
      return match(score, reasons, [
        'For companies or firms, at least 51% of shareholding and control must be with SC/ST and/or women',
        'Margin money (roughly 15–25% of project cost) is expected; it can sometimes be met through other schemes'
      ], 'Register or log in on Stand-Up Mitra and prepare a project report to approach a bank branch.');
    }
  },
  {
    id: 'pmegp',
    name: 'PMEGP – Prime Minister’s Employment Generation Programme',
    ministry: 'Ministry of MSME · KVIC',
    tags: ['subsidy', 'loan'],
    url: 'https://www.kviconline.gov.in/pmegpeportal/pmegphome',
    summary: 'Credit-linked subsidy of 15–35% to set up a new micro-enterprise in manufacturing or services.',
    benefits: (p) => [
      `Margin-money subsidy of about ${pmegpSubsidy(p)}% of project cost for your profile (${p.area === 'rural' ? 'rural' : 'urban'} unit)`,
      `Your own contribution: ${p.special ? '5%' : '10%'} of project cost`,
      'Project cost up to ₹50 lakh (manufacturing) or ₹20 lakh (services)',
      'Projects up to ₹10 lakh are reported to be collateral-free'
    ],
    docs: ['Aadhaar and PAN', 'Caste / special-category certificate (if applicable)', 'Rural area certificate (if applicable)', 'Project report', 'EDP / skill training certificate'],
    evaluate(p) {
      if (p.stage !== 'idea') return no('PMEGP supports new units. Existing PMEGP/Mudra units can only apply for a 2nd loan after repaying the first.');
      if (p.hist.prevSubsidy) return no('Units that already took a government subsidy under another scheme are not eligible.');
      if (p.sector === 'trading' || p.sector === 'vending') return no('PMEGP supports manufacturing and service units; pure trading is generally not covered.');
      const cap = ['services', 'tech'].includes(p.sector) ? 20 : 50;
      if (p.funding > cap) return no(`Project cost for your type of unit is capped at ₹${cap} lakh.`);
      const pct = pmegpSubsidy(p);
      const reasons = ['You are planning a new unit, which is what PMEGP funds'];
      let score = 62;
      if (p.special) { score += 16; reasons.push(`Special-category benefit applies (${groupsOf(p).join(', ')}), so the subsidy rises to ${pct}%`); }
      else reasons.push(`General-category subsidy of ${pct}% applies`);
      if (p.area === 'rural') { score += 6; reasons.push('Rural units receive a higher subsidy rate'); }
      score += 8; reasons.push(`Your funding need is within the ₹${cap} lakh limit for this type of unit`);
      const cautions = ['Only one person per family can apply, and land cost cannot be counted in the project cost',
        'Larger projects usually require at least VIII standard pass — confirm on the portal'];
      if (p.sector === 'agri') cautions.push('Only agro-based / processing activities qualify, not crop farming');
      return match(score, reasons, cautions, 'Apply online on the PMEGP e-portal and complete the EDP training if asked.');
    }
  },
  {
    id: 'mudra',
    name: 'PM Mudra Yojana (PMMY)',
    ministry: 'Ministry of Finance · MUDRA',
    tags: ['loan', 'guarantee'],
    url: 'https://www.mudra.org.in/',
    summary: 'Collateral-free loans up to ₹20 lakh for non-farm micro and small businesses via banks, NBFCs and MFIs.',
    benefits: (p) => [
      `Your likely category: ${mudraTier(p.funding)}`,
      'Collateral-free loans; Shishu loans carry no processing fee',
      'Working capital, term loans and equipment finance',
      'Apply at any bank, NBFC or MFI, or online through the Udyami Mitra portal'
    ],
    docs: ['Identity & address proof', 'Quotation for machinery / stock (if any)', 'Business address proof', 'Caste certificate (if applicable)'],
    evaluate(p) {
      if (p.hist.defaulter) return no('Lenders will not sanction new credit while you are in default elsewhere.');
      if (p.funding > 20) return no('Mudra loans are capped at ₹20 lakh.');
      if (p.funding > 10 && !p.hist.repaidTarun) return no('Loans above ₹10 lakh (Tarun Plus) are only for borrowers who have repaid an earlier Tarun loan.');
      const reasons = ['Non-farm income-generating business activity', `Your requirement falls under ${mudraTier(p.funding)}`];
      let score = 62;
      if (p.funding <= 5) { score += 12; reasons.push('Mudra is most commonly used for loans in this range'); }
      else score += 5;
      if (p.isWoman || p.isSC || p.isST) { score += 8; reasons.push('Priority is given to first-time borrowers, women and SC/ST enterprises'); }
      if (p.udyam === 'yes') { score += 4; reasons.push('Your Udyam registration makes documentation easier'); }
      const cautions = ['Approval and interest rate are decided by the lender; documentation differs by bank'];
      if (p.sector === 'agri') cautions.push('Direct crop cultivation is not covered; allied activities such as dairy and poultry usually are');
      return match(score, reasons, cautions, 'Visit a nearby bank branch or apply on the Udyami Mitra portal with your KYC and a simple business plan.');
    }
  },
  {
    id: 'cgtmse',
    name: 'CGTMSE – Credit Guarantee for Micro & Small Enterprises',
    ministry: 'Ministry of MSME · SIDBI',
    tags: ['guarantee', 'loan'],
    url: 'https://www.cgtmse.in/',
    summary: 'A government-backed guarantee that lets banks lend to new and existing micro and small enterprises without collateral or third-party guarantee.',
    benefits: (p) => [
      'Collateral-free and guarantor-free credit through member lending institutions',
      `Guarantee cover about ${p.isWoman || p.region ? '80' : (p.funding <= 5 ? '85' : '75')}% of the sanctioned amount${p.isWoman ? ' (women-owned enterprise)' : ''}`,
      'Covers both term loans and working capital',
      'Extra concession on the guarantee fee for women, SC/ST and special-region units'
    ],
    docs: ['Udyam Registration certificate', 'KYC (Aadhaar, PAN)', 'Business plan / financials', 'Loan application at a member bank'],
    evaluate(p) {
      if (p.hist.defaulter) return no('Guarantee cover is not available for borrowers in default.');
      if (p.sector === 'agri') {
        return partial(48, ['Agro-processing units registered as MSEs may qualify'],
          ['CGTMSE excludes pure agriculture and self-help groups'],
          'Confirm with your bank whether your activity is classified as manufacturing or services under MSME rules.');
      }
      const reasons = ['Open to both new and existing micro and small enterprises'];
      let score = 58;
      if (p.funding >= 10) { score += 12; reasons.push('Larger loans are where collateral is hardest to arrange, so the guarantee helps most'); }
      else score += 5;
      if (p.isWoman || p.isSC || p.isST || p.region) { score += 8; reasons.push('You qualify for extra cover or a fee concession as a priority group'); }
      if (p.udyam === 'yes') {
        score += 14; reasons.push('You already hold the Udyam registration the scheme requires');
        return match(score, reasons, ['Your lender must be a CGTMSE member institution'], 'Ask your bank to process the loan under CGTMSE cover.');
      }
      return partial(score - 6, reasons, ['A valid Udyam Registration is required'],
        'Get a free Udyam Registration first, then ask a member bank to cover your loan under CGTMSE.');
    }
  },
  {
    id: 'pmv',
    name: 'PM Vishwakarma',
    ministry: 'Ministry of MSME · MSDE · DFS',
    tags: ['artisan', 'loan', 'support'],
    url: 'https://pmvishwakarma.gov.in/',
    summary: 'End-to-end support for traditional artisans and craftspeople: recognition, training with stipend, toolkit, collateral-free credit and marketing help.',
    benefits: () => [
      'PM Vishwakarma certificate and ID card for formal recognition',
      'Skill training with a stipend of ₹500 per day, plus a toolkit incentive',
      'Collateral-free loans: ₹1 lakh first, then ₹2 lakh, at concessional interest',
      '₹1 incentive per digital transaction (up to 100 a month) and marketing support'
    ],
    docs: ['Aadhaar linked to mobile number', 'Bank account details', 'Proof of your trade / occupation', 'Ration card (if available)'],
    evaluate(p) {
      if (p.sector !== 'artisan') return no('Covers only the 18 listed traditional trades (such as carpenter, tailor, potter, cobbler, doll & toy maker).');
      if (p.hist.govtFamily) return no('Government employees and their family members are not eligible.');
      if (p.hist.recentLoan) return no('Not available if you took a PMEGP, PM SVANidhi or Mudra loan in the last 5 years.');
      return match(88, [
        'Your trade is a traditional, hand-and-tool based craft the scheme targets',
        'No disqualifying government job or recent similar loan in your history'
      ], [
        'Only one member of a family (husband, wife, unmarried children) can register',
        'Your trade must be one of the 18 notified occupations; verification happens at Gram Panchayat / ULB level'
      ], 'Register on the PM Vishwakarma portal (or at a Common Service Centre) with your Aadhaar.');
    }
  },
  {
    id: 'svanidhi',
    name: 'PM SVANidhi (Street Vendors)',
    ministry: 'Ministry of Housing and Urban Affairs',
    tags: ['artisan', 'loan'],
    url: 'https://pmsvanidhi.mohua.gov.in/',
    summary: 'Collateral-free working-capital loans for street vendors, with interest subsidy and digital-transaction cashback.',
    benefits: () => [
      'Working-capital loans in tranches of ₹15,000, ₹25,000 and ₹50,000',
      '7% interest subsidy on timely repayment',
      'Cashback up to ₹1,200 a year on digital transactions',
      'UPI-linked RuPay credit card up to ₹30,000 after repaying the 2nd tranche'
    ],
    docs: ['Aadhaar with linked mobile number', 'Vending certificate / ID card / survey slip or Letter of Recommendation (LoR)', 'Bank account details'],
    evaluate(p) {
      if (p.sector !== 'vending') return no('Meant only for street vendors and hawkers.');
      if (p.hist.defaulter) return no('Vendors in default to a bank are not eligible for fresh credit.');
      const cautions = ['Eligibility is proven by a vending certificate, survey listing or an LoR from your Urban Local Body / Town Vending Committee'];
      if (p.area === 'rural') cautions.push('Rural or peri-urban vendors qualify only if they vend within a city’s limits and hold an LoR');
      return match(92, ['You are a street vendor, the scheme’s only target group', 'Loans are collateral-free, so no security is needed'],
        cautions, 'Apply on the PM SVANidhi portal or through your Urban Local Body with your Aadhaar and LoR.');
    }
  },
  {
    id: 'sisfs',
    name: 'Startup India Seed Fund Scheme (SISFS)',
    ministry: 'DPIIT · Ministry of Commerce & Industry',
    tags: ['startup', 'subsidy'],
    url: 'https://seedfund.startupindia.gov.in/',
    summary: 'Seed funding through DPIIT-selected incubators for early-stage startups: proof of concept, prototypes, product trials and market entry.',
    benefits: () => [
      'Grant up to ₹20 lakh for proof of concept, prototype development or product trials',
      'Up to ₹50 lakh as debt or convertible debentures for market entry and commercialisation',
      'Delivered through incubators across India; you can choose up to 3'
    ],
    docs: ['Certificate of incorporation', 'DPIIT recognition certificate', 'Pitch deck / business plan', 'Founder details'],
    evaluate(p) {
      if (p.startup === 'dpiit_old') return no('Startups must be no more than 2 years old (from incorporation) at the time of applying.');
      if (p.startup === 'none') return no('Only for DPIIT-recognised startups with an innovative product or service.');
      if (p.startup === 'idea') {
        return partial(55, ['Your innovative idea fits the scheme’s purpose'],
          ['DPIIT recognition and a registered company/LLP/partnership are required first', 'Must be incorporated for less than 2 years when you apply'],
          'Get DPIIT recognition on the Startup India portal, then apply to incubators on the SISFS portal.');
      }
      return match(90, ['You are DPIIT-recognised and within 2 years of incorporation, meeting the key conditions'],
        ['At least 51% shareholding should be held by Indian promoters', 'Incubators decide funding based on your idea and readiness'],
        'Log in on the SISFS portal with your Startup India credentials and shortlist incubators.');
    }
  },
  {
    id: 'dpiit',
    name: 'Startup India Recognition (DPIIT)',
    ministry: 'DPIIT · Ministry of Commerce & Industry',
    tags: ['startup', 'register'],
    url: 'https://www.startupindia.gov.in/',
    summary: 'Free recognition as a startup — the gateway to the Seed Fund Scheme and other Startup India benefits.',
    benefits: () => [
      'Free online application on the Startup India portal',
      'Unlocks the Startup India Seed Fund Scheme and other startup benefits',
      'Access to mentors, incubators and the national startup network'
    ],
    docs: ['Certificate of incorporation / registration', 'Short description of your innovation', 'Website or pitch deck link'],
    evaluate(p) {
      if (p.startup !== 'idea') return no('You are either already DPIIT-recognised or not building an innovation-led startup.');
      return match(80, ['You described an innovative startup that is not yet DPIIT-recognised'],
        ['You must first register as a company, LLP or registered partnership', 'The business must be working on innovation or improvement of a product, service or process'],
        'Incorporate your venture, then apply for recognition on the Startup India portal.');
    }
  },
  {
    id: 'pmfme',
    name: 'PMFME – Micro Food Processing Enterprises',
    ministry: 'Ministry of Food Processing Industries',
    tags: ['subsidy', 'loan'],
    url: 'https://pmfme.mofpi.gov.in/',
    summary: 'Credit-linked subsidy for setting up or upgrading micro food-processing units, with training and branding support.',
    benefits: () => [
      '35% credit-linked capital subsidy, up to ₹10 lakh per unit',
      'Your own contribution is at least 10%; the rest comes as a bank loan',
      'Seed capital and training for self-help groups',
      'Support for branding, marketing and common processing facilities'
    ],
    docs: ['Aadhaar and PAN', 'Project report', 'Bank account details', 'Proof of existing unit (for upgrades)'],
    evaluate(p) {
      if (p.sector !== 'food') return no('Only for micro food-processing enterprises.');
      const reasons = ['Food processing is exactly the sector PMFME supports'];
      let score = 82;
      if (p.stage === 'running') { score += 5; reasons.push('Existing micro units can apply for upgrade and formalisation support'); }
      else reasons.push('New micro food-processing units are also supported');
      const cautions = ['Units producing the district’s One District One Product (ODOP) item are preferred', 'Subsidy is capped at ₹10 lakh per unit'];
      if (p.funding > 30) cautions.push('Your project is large for a micro unit; only the eligible cost up to the cap earns the subsidy');
      return match(score, reasons, cautions, 'Contact your District Resource Person or apply on the PMFME portal.');
    }
  },
  {
    id: 'nbcfdc',
    name: 'NBCFDC Loan Schemes (OBC)',
    ministry: 'Ministry of Social Justice & Empowerment',
    tags: ['loan'],
    url: 'https://nbcfdc.gov.in/',
    summary: 'Concessional loans for backward-class entrepreneurs through State Channelising Agencies, including special windows for women.',
    benefits: (p) => [
      'Concessional term loans for income-generating activities (General Loan Scheme up to about ₹15 lakh)',
      p.isWoman ? 'Women-specific windows such as New Swarnima offer small loans at a low interest rate' : 'Microfinance and group-loan options if you work through a self-help group',
      '1% per year rebate on timely repayment'
    ],
    docs: ['OBC (caste) certificate', 'Income certificate', 'Project report', 'Aadhaar, PAN and bank details'],
    evaluate(p) {
      if (!p.isOBC) return no('Meant for members of Backward Classes (OBC).');
      if (p.hist.defaulter) return no('Loans are not given to applicants in default.');
      const reasons = ['You belong to a Backward Class, the scheme’s target group'];
      let score = 70;
      const cautions = ['A family-income ceiling applies and is stated differently across NBCFDC pages — confirm with your State Channelising Agency',
        'Loan limits and interest rates vary by state'];
      if (p.isWoman) { score += 8; reasons.push('Women entrepreneurs get dedicated, cheaper loan windows'); }
      if (p.funding <= 15) { score += 6; reasons.push('Your funding need is within the usual loan limit'); }
      else cautions.push('Your requirement is above the usual ₹15 lakh limit for the General Loan Scheme');
      if (p.income === 'above8') { score -= 12; cautions.push('Your stated family income may exceed the scheme’s ceiling'); }
      else { score += 3; reasons.push('Your family income range is more likely to be within limits'); }
      return match(score, reasons, cautions, 'Contact your State Channelising Agency (SCA) for NBCFDC loan forms.');
    }
  },
  {
    id: 'nsfdc',
    name: 'NSFDC Loan Schemes (Scheduled Castes)',
    ministry: 'Ministry of Social Justice & Empowerment',
    tags: ['loan'],
    url: 'https://nsfdc.nic.in/',
    summary: 'Concessional credit for Scheduled Caste beneficiaries for income-generating activities, routed through State Channelising Agencies.',
    benefits: () => [
      'Concessional term loans for viable income-generating activities',
      'Delivered through State Channelising Agencies and partner banks',
      'Can often be combined with subsidies from other schemes'
    ],
    docs: ['Caste certificate', 'Income certificate', 'Project report', 'Aadhaar and bank details'],
    evaluate(p) {
      if (!p.isSC) return no('Meant for Scheduled Caste beneficiaries.');
      if (p.hist.defaulter) return no('Loans are not given to applicants in default.');
      let score = 72;
      const reasons = ['You belong to a Scheduled Caste, the scheme’s target group'];
      if (p.income === 'above8') score -= 10; else { score += 4; reasons.push('Your family income range is more likely to meet the income criteria'); }
      return match(score, reasons, ['Income ceilings, loan limits and interest rates differ by State Channelising Agency — check with your state corporation'],
        'Find your state’s SC Development Corporation and ask for the NSFDC loan application.');
    }
  },
  {
    id: 'nstfdc',
    name: 'NSTFDC Loan Schemes (Scheduled Tribes)',
    ministry: 'Ministry of Tribal Affairs',
    tags: ['loan'],
    url: 'https://tribal.nic.in/',
    summary: 'Concessional loans and skill support for Scheduled Tribe entrepreneurs through the National Scheduled Tribes Finance and Development Corporation.',
    benefits: () => [
      'Concessional term loans for income-generating activities',
      'Delivered through State Channelising Agencies',
      'Skill and entrepreneurship development support'
    ],
    docs: ['ST certificate', 'Income certificate', 'Project report', 'Aadhaar and bank details'],
    evaluate(p) {
      if (!p.isST) return no('Meant for Scheduled Tribe beneficiaries.');
      if (p.hist.defaulter) return no('Loans are not given to applicants in default.');
      let score = 72;
      const reasons = ['You belong to a Scheduled Tribe, the scheme’s target group'];
      if (p.income === 'above8') score -= 10; else { score += 4; reasons.push('Your family income range is more likely to meet the income criteria'); }
      return match(score, reasons, ['Scheme limits and eligibility differ by state — check with your State Channelising Agency or the Ministry of Tribal Affairs'],
        'Ask your state tribal development corporation about NSTFDC loan schemes.');
    }
  },
  {
    id: 'nmdfc',
    name: 'NMDFC Loan Schemes (Minorities)',
    ministry: 'Ministry of Minority Affairs',
    tags: ['loan'],
    url: 'https://nmdfc.org/',
    summary: 'Concessional credit for self-employment among backward sections of notified minority communities.',
    benefits: () => [
      'Concessional loans for self-employment and small enterprises',
      'Covers Muslims, Christians, Sikhs, Buddhists, Parsis and Jains',
      'Routed through State Channelising Agencies'
    ],
    docs: ['Minority community proof / self-declaration', 'Income certificate', 'Project report', 'Aadhaar and bank details'],
    evaluate(p) {
      if (!p.isMinority) return no('Meant for notified minority communities.');
      if (p.hist.defaulter) return no('Loans are not given to applicants in default.');
      const reasons = ['You belong to a notified minority community'];
      if (p.income === 'above8') {
        return partial(52, reasons, ['Household income usually has to be within about ₹6 lakh'], 'Check the current income ceiling with your State Channelising Agency before applying.');
      }
      let score = 72;
      if (p.income !== '6to8') { score += 6; reasons.push('Your income range is within the typical household-income limit (about ₹6 lakh)'); }
      else { score -= 4; }
      return match(score, reasons, p.income === '6to8' ? ['Your income may be close to the ₹6 lakh household limit — verify the current ceiling'] : ['Loan limits differ by state'],
        'Contact your State Channelising Agency for the NMDFC application.');
    }
  },
  {
    id: 'ndfdc',
    name: 'NDFDC – Divyangjan Swavalamban Yojana',
    ministry: 'Dept. of Empowerment of Persons with Disabilities',
    tags: ['loan', 'support'],
    url: 'https://www.ndfdc.nic.in/',
    summary: 'Concessional loans for persons with 40% or more disability to start or expand an income-generating activity.',
    benefits: () => [
      'Concessional loans for self-employment, up to about ₹50 lakh (varies by agency)',
      'Repayment up to 10 years',
      'Microfinance option for smaller projects'
    ],
    docs: ['Disability certificate / UDID card', 'Proof of age and residence', 'Project report', 'Passport-size photographs'],
    evaluate(p) {
      if (!p.disability) return no('Meant for persons with 40% or more disability.');
      if (p.hist.defaulter) return no('Loans are not given to applicants in default.');
      const reasons = ['You indicated a benchmark disability, the scheme’s target group'];
      let score = 80;
      if (p.funding <= 50) { score += 6; reasons.push('Your funding need is within the usual project-size range'); }
      return match(score, reasons, ['A Unique Disability ID (UDID) is strongly recommended and mandatory for larger loans',
        'Applications are routed through State Channelising Agencies and partner banks'],
        'Get your UDID card if you do not have one, then contact your state channelising agency.');
    }
  },
  {
    id: 'udyam',
    name: 'Udyam Registration',
    ministry: 'Ministry of MSME',
    tags: ['register', 'support'],
    url: 'https://udyamregistration.gov.in/',
    summary: 'Free online registration that identifies your business as an MSME and unlocks credit-guarantee, subsidy and support schemes.',
    benefits: () => [
      'Free, paperless registration based on Aadhaar',
      'Required for CGTMSE cover and many MSME schemes',
      'Helps claim delayed payments through MSME Samadhaan'
    ],
    docs: ['Aadhaar number', 'PAN and GST details (if applicable)', 'Bank account details', 'Business activity and investment details'],
    evaluate(p) {
      if (p.udyam === 'yes') return no('You already have this registration.');
      if (p.sector === 'vending') return no('Street vendors usually do not need MSME registration to use SVANidhi.');
      return match(86, ['Almost every MSME scheme asks for it, and you have not registered yet'],
        ['There is no registration fee; avoid agents who charge for it'],
        'Register on the official Udyam portal using your Aadhaar.');
    }
  },
  {
    id: 'samadhaan',
    name: 'MSME Samadhaan (Delayed Payments)',
    ministry: 'Ministry of MSME',
    tags: ['support'],
    url: 'https://samadhaan.msme.gov.in/',
    summary: 'Online portal to file a case against buyers who delay payment to micro and small enterprises.',
    benefits: () => [
      'File a delayed-payment complaint online against a buyer',
      'Facilitation council process for resolution',
      'Useful if you supply goods or services to larger firms or government bodies'
    ],
    docs: ['Udyam Registration', 'Invoices and purchase orders', 'Proof of delivery', 'Payment follow-up records'],
    evaluate(p) {
      if (p.udyam !== 'yes' || p.stage !== 'running') return no('Needs an operating business with Udyam Registration and unpaid dues from a buyer.');
      return match(52, ['You run a registered business that may supply to other firms'],
        ['Relevant only if a buyer has delayed payment beyond the agreed or legal period'], null);
    }
  },
  {
    id: 'esdp',
    name: 'ESDP – Entrepreneurship Skill Development Programme',
    ministry: 'Ministry of MSME',
    tags: ['support'],
    url: 'https://investindia.gov.in/schemes-msmes-india/entrepreneurship-and-skill-development-programme-esdp-scheme',
    summary: 'Training programmes for aspiring and existing entrepreneurs, delivered through MSME institutes and partners.',
    benefits: () => [
      'Entrepreneurship and skill-development training',
      'Open to both aspiring and existing entrepreneurs',
      'Special-category participants may get additional support (check with your local MSME-DFO)'
    ],
    docs: ['Aadhaar', 'Educational / experience details', 'Community certificate (if claiming special-category support)'],
    evaluate(p) {
      let score = 50;
      const reasons = ['Open to all aspiring and existing entrepreneurs'];
      if (p.stage === 'idea') { score += 12; reasons.push('Training is especially useful before launching a first venture'); }
      if (p.isSC || p.isST || p.isWoman || p.disability) { score += 6; reasons.push('Priority groups may receive extra support'); }
      return match(score, reasons, ['Course availability and support differ by location'], 'Contact your nearest MSME Development Institute (MSME-DFO).');
    }
  },
  {
    id: 'scsthub',
    name: 'National SC-ST Hub',
    ministry: 'Ministry of MSME',
    tags: ['support'],
    url: 'https://scsthub.in/',
    summary: 'Capacity-building, vendor development and market-linkage support for SC/ST entrepreneurs.',
    benefits: () => [
      'Entrepreneurship development and capacity-building workshops',
      'Support to supply to large buyers and public-sector units',
      'Hand-holding on registrations, finance and compliance'
    ],
    docs: ['Caste certificate', 'Udyam Registration (if available)', 'Business profile'],
    evaluate(p) {
      if (!(p.isSC || p.isST)) return no('Meant for SC/ST entrepreneurs.');
      let score = 68;
      const reasons = [`You belong to a ${p.isSC ? 'Scheduled Caste' : 'Scheduled Tribe'}, the Hub’s target group`];
      if (p.stage === 'running') { score += 6; reasons.push('Market-linkage and vendor-development support is most useful for running businesses'); }
      return match(score, reasons, ['Services are mostly programme-based; check current offerings on the Hub portal'], 'Register on the SC-ST Hub portal and look for upcoming workshops.');
    }
  }
];

/* ---------- 2. Matching engine ---------- */
function buildProfile(d) {
  const p = {
    age: +d.age,
    gender: d.gender,
    category: d.category,
    minority: d.minority || 'none',
    income: d.income,
    disability: !!d.disability,
    region: !!d.region,
    stage: d.stage,
    sector: d.sector,
    area: d.area,
    udyam: d.udyam || 'no',
    startup: d.startup || 'none',
    funding: +d.funding,
    fundingLabel: d.fundingLabel || '',
    hist: {
      prevSubsidy: !!d.prevSubsidy,
      recentLoan: !!d.recentLoan,
      repaidTarun: !!d.repaidTarun,
      govtFamily: !!d.govtFamily,
      defaulter: !!d.defaulter
    }
  };
  p.isSC = p.category === 'sc';
  p.isST = p.category === 'st';
  p.isOBC = p.category === 'obc';
  p.isWoman = p.gender === 'f';
  p.isTrans = p.gender === 't';
  p.isMinority = p.minority !== 'none';
  p.special = p.isSC || p.isST || p.isOBC || p.isMinority || p.isWoman || p.isTrans || p.disability || p.region;
  return p;
}

function evaluateAll(profile) {
  return SCHEMES.map((scheme) => ({ scheme, res: scheme.evaluate(profile) }));
}

function documentChecklist(profile, topResults) {
  const docs = new Set(['Aadhaar card', 'PAN card', 'Bank account passbook / statement', 'Passport-size photographs']);
  if (profile.isSC || profile.isST || profile.isOBC) docs.add('Caste certificate');
  if (profile.disability) docs.add('Disability certificate / UDID card');
  if (profile.udyam === 'yes') docs.add('Udyam Registration certificate');
  if (profile.stage === 'idea') docs.add('Project report / business plan');
  topResults.slice(0, 3).forEach(({ scheme }) => scheme.docs.forEach((d) => docs.add(d)));
  return Array.from(docs).slice(0, 12);
}

function buildNextSteps(profile, matches) {
  const steps = [];
  const top = matches.filter((m) => m.res.status === 'match')[0];
  const udyamItem = matches.find((m) => m.scheme.id === 'udyam');
  if (udyamItem) {
    steps.push({ text: 'Get your free Udyam Registration — most MSME schemes ask for it.', url: udyamItem.scheme.url, label: 'Udyam portal' });
  }
  if (top) {
    steps.push({ text: `Open ${top.scheme.name} on its official portal and confirm the latest rules.`, url: top.scheme.url, label: 'Official portal' });
  }
  matches.filter((m) => m.res.status === 'partial' && m.res.next).slice(0, 2).forEach((m) => {
    steps.push({ text: `${m.scheme.name}: ${m.res.next}`, url: m.scheme.url, label: 'Open portal' });
  });
  if (top && top.res.next) steps.push({ text: top.res.next });
  steps.push({ text: 'Prepare a short project report and visit your nearest bank branch or District Industries Centre (DIC) with the documents listed here.' });
  return steps.slice(0, 5);
}

/* ---------- 3. UI ---------- */
if (typeof document !== 'undefined') {
  const $ = (sel) => document.querySelector(sel);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const form = $('#profileForm');
  const resultsSection = $('#results');
  const cardsEl = $('#cards');
  const filtersEl = $('#filters');

  const state = { profile: null, evaluated: [], matches: [], filter: 'all', sort: 'best' };

  /* ----- saved shortlist (localStorage is optional) ----- */
  const STORE_KEY = 'schemesetu.saved';
  const loadSaved = () => {
    try { return new Set(JSON.parse(localStorage.getItem(STORE_KEY) || '[]')); } catch (e) { return new Set(); }
  };
  const persistSaved = () => {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(Array.from(saved))); } catch (e) { /* ignore */ }
  };
  const saved = loadSaved();

  /* ----- stat in hero ----- */
  const statEl = $('#statSchemes');
  if (statEl) statEl.textContent = SCHEMES.length;

  /* ----- form reading & validation ----- */
  function readForm() {
    const fd = new FormData(form);
    const d = Object.fromEntries(fd.entries());
    ['disability', 'region', 'prevSubsidy', 'recentLoan', 'repaidTarun', 'govtFamily', 'defaulter']
      .forEach((k) => { d[k] = fd.has(k); });
    const sel = $('#funding');
    d.fundingLabel = sel.options[sel.selectedIndex] ? sel.options[sel.selectedIndex].text : '';
    return d;
  }

  function validate(d) {
    const errs = {};
    const age = Number(d.age);
    if (!d.age || !Number.isFinite(age) || age < 18 || age > 80) errs.age = true;
    ['gender', 'category', 'income', 'stage', 'sector', 'funding'].forEach((k) => { if (!d[k]) errs[k] = true; });
    if (!d.area) errs.area = true;
    return errs;
  }

  function showErrors(errs) {
    ['age', 'gender', 'category', 'income', 'stage', 'sector', 'area', 'funding'].forEach((k) => {
      const msg = $('#err-' + k);
      if (!msg) return;
      msg.hidden = !errs[k];
      const field = msg.closest('.field');
      if (field) field.classList.toggle('invalid', !!errs[k]);
      const input = field && field.querySelector('input, select');
      if (input && input.type !== 'radio') input.setAttribute('aria-invalid', errs[k] ? 'true' : 'false');
    });
    const first = Object.keys(errs)[0];
    if (first) {
      const target = first === 'area' ? $('input[name="area"]') : $('#' + first);
      if (target) { target.scrollIntoView({ block: 'center', behavior: 'smooth' }); target.focus({ preventScroll: true }); }
    }
  }

  /* ----- rendering ----- */
  const SECTOR_LABELS = {
    manufacturing: 'Manufacturing', services: 'Services', trading: 'Retail / trading', food: 'Food processing',
    agri: 'Agri-allied', artisan: 'Artisan / craft', vending: 'Street vending', tech: 'Tech startup'
  };
  const CATEGORY_LABELS = { general: 'General / EWS', sc: 'SC', st: 'ST', obc: 'OBC' };

  function renderProfileChips(p) {
    const chips = [
      CATEGORY_LABELS[p.category],
      p.isWoman ? 'Woman' : p.isTrans ? 'Transgender' : 'Man',
      `${p.age} yrs`,
      p.isMinority ? 'Minority' : null,
      p.disability ? 'PwD' : null,
      p.region ? 'Special region' : null,
      p.stage === 'idea' ? 'New business' : 'Existing business',
      SECTOR_LABELS[p.sector],
      p.area === 'rural' ? 'Rural' : 'Urban',
      p.fundingLabel
    ].filter(Boolean);
    $('#profileChips').innerHTML = chips.map((c) => `<span class="pchip">${esc(c)}</span>`).join('');
  }

  function badgeFor(res) {
    if (res.status === 'partial') return ['almost', 'Almost there'];
    if (res.score >= 80) return ['strong', 'Strong match'];
    if (res.score >= 60) return ['good', 'Good match'];
    return ['look', 'Worth a look'];
  }

  function cardHTML({ scheme, res }) {
    const [bClass, bText] = badgeFor(res);
    const isSaved = saved.has(scheme.id);
    const benefits = scheme.benefits(state.profile);
    return `
      <article class="scheme-card ${res.status === 'partial' ? 'is-partial' : ''}" data-id="${esc(scheme.id)}">
        <div class="card-top">
          <div>
            <div class="ministry">${esc(scheme.ministry)}</div>
            <h3>${esc(scheme.name)}</h3>
            <span class="badge ${bClass}">${bText}</span>
          </div>
          <div class="ring" style="--p:${res.score}" role="img" aria-label="${res.score} percent match"><span>${res.score}%</span></div>
        </div>
        <p class="summary">${esc(scheme.summary)}</p>
        <div class="tags">${scheme.tags.map((t) => `<span class="tag">${esc(TAG_LABELS[t])}</span>`).join('')}</div>
        <div class="block why">
          <h4>Why this matches you</h4>
          <ul>${res.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>
        </div>
        <div class="block benefits">
          <h4>Key benefits</h4>
          <ul>${benefits.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
        </div>
        ${res.cautions.length ? `<div class="block cautions"><h4>Check before applying</h4><ul>${res.cautions.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>` : ''}
        ${res.next ? `<div class="next-step"><strong>Next step:</strong> ${esc(res.next)}</div>` : ''}
        <details class="card-docs">
          <summary>Documents you may need</summary>
          <ul>${scheme.docs.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>
        </details>
        <div class="card-actions">
          <a class="btn btn-primary" href="${esc(scheme.url)}" target="_blank" rel="noopener noreferrer">Official portal ↗</a>
          <button type="button" class="btn btn-ghost btn-save" data-save="${esc(scheme.id)}" aria-pressed="${isSaved}">${isSaved ? '★ Saved' : '☆ Save'}</button>
        </div>
      </article>`;
  }

  function visibleMatches() {
    let list = state.matches.slice();
    if (state.filter === 'saved') list = list.filter((m) => saved.has(m.scheme.id));
    else if (state.filter !== 'all') list = list.filter((m) => m.scheme.tags.includes(state.filter));
    if (state.sort === 'name') list.sort((a, b) => a.scheme.name.localeCompare(b.scheme.name));
    else list.sort((a, b) => b.res.score - a.res.score);
    return list;
  }

  function renderFilters() {
    const defs = [['all', 'All']].concat(Object.entries(TAG_LABELS)).concat([['saved', 'Saved']]);
    filtersEl.innerHTML = defs.map(([key, label]) => {
      let count;
      if (key === 'all') count = state.matches.length;
      else if (key === 'saved') count = state.matches.filter((m) => saved.has(m.scheme.id)).length;
      else count = state.matches.filter((m) => m.scheme.tags.includes(key)).length;
      if (key !== 'all' && key !== 'saved' && count === 0) return '';
      return `<button type="button" class="chip" data-filter="${key}" aria-pressed="${state.filter === key}">${esc(label)}<span class="count">${count}</span></button>`;
    }).join('');
  }

  function renderCards() {
    const list = visibleMatches();
    cardsEl.innerHTML = list.map(cardHTML).join('');
    $('#emptyState').hidden = list.length > 0;
    $('#liveCount').textContent = `Showing ${list.length} of ${state.matches.length} matching scheme${state.matches.length === 1 ? '' : 's'}`;
  }

  function renderSidePanels() {
    const steps = buildNextSteps(state.profile, state.matches);
    $('#nextList').innerHTML = steps.map((s) =>
      `<li>${esc(s.text)}${s.url ? ` <a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label)} ↗</a>` : ''}</li>`).join('');
    const docs = documentChecklist(state.profile, state.matches.slice().sort((a, b) => b.res.score - a.res.score));
    $('#docList').innerHTML = docs.map((d) => `<li>${esc(d)}</li>`).join('');
  }

  function renderNoMatch() {
    const rejected = state.evaluated.filter((e) => e.res.status === 'no');
    $('#noMatchCount').textContent = rejected.length;
    $('#noMatchList').innerHTML = rejected.map((e) =>
      `<li><strong>${esc(e.scheme.name)}:</strong> ${esc(e.res.blocker)}</li>`).join('');
    $('#noMatch').hidden = rejected.length === 0;
  }

  function renderAll() {
    const matchCount = state.matches.length;
    const strong = state.matches.filter((m) => m.res.status === 'match' && m.res.score >= 80).length;
    $('#resultsTitle').textContent = matchCount
      ? `We found ${matchCount} scheme${matchCount === 1 ? '' : 's'} for you`
      : 'No schemes matched this profile';
    $('#resultsSub').textContent = matchCount
      ? `${strong} strong match${strong === 1 ? '' : 'es'}. Review the reasons, cautions and next steps on each card.`
      : 'Try adjusting your answers, or visit the official myScheme portal to browse every scheme.';
    renderProfileChips(state.profile);
    renderFilters();
    renderCards();
    renderSidePanels();
    renderNoMatch();
  }

  /* ----- events ----- */
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const d = readForm();
    const errs = validate(d);
    showErrors(errs);
    if (Object.keys(errs).length) return;

    state.profile = buildProfile(d);
    state.evaluated = evaluateAll(state.profile);
    state.matches = state.evaluated.filter((x) => x.res.status !== 'no');
    state.filter = 'all';
    state.sort = $('#sortSelect').value;

    resultsSection.hidden = false;
    renderAll();
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => $('#resultsTitle').focus({ preventScroll: true }), 400);
  });

  form.addEventListener('reset', () => {
    showErrors({});
    resultsSection.hidden = true;
    window.scrollTo({ top: $('#finder').offsetTop - 80, behavior: 'smooth' });
  });

  // Clear a field's error as soon as the user fixes it
  form.addEventListener('input', (e) => {
    const field = e.target.closest('.field');
    if (field && field.classList.contains('invalid') && e.target.value !== '') {
      field.classList.remove('invalid');
      const msg = field.querySelector('.error');
      if (msg) msg.hidden = true;
    }
  });

  filtersEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-filter]');
    if (!btn) return;
    state.filter = btn.dataset.filter;
    renderFilters();
    renderCards();
  });

  $('#sortSelect').addEventListener('change', (e) => {
    state.sort = e.target.value;
    renderCards();
  });

  cardsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-save]');
    if (!btn) return;
    const id = btn.dataset.save;
    if (saved.has(id)) saved.delete(id); else saved.add(id);
    persistSaved();
    renderFilters();
    if (state.filter === 'saved') renderCards();
    else {
      const on = saved.has(id);
      btn.setAttribute('aria-pressed', String(on));
      btn.textContent = on ? '★ Saved' : '☆ Save';
    }
  });

  $('#printBtn').addEventListener('click', () => window.print());
}

/* Export for testing in Node */
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { SCHEMES, buildProfile, evaluateAll, documentChecklist, buildNextSteps };
}