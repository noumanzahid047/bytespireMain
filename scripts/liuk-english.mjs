// English language guides for ILR and citizenship (lifeinukready.co.uk/english/...).
// Facts checked on 3 December 2026 against GOV.UK, the Immigration Rules and each test
// provider's own site. Each page lists its sources. Re-check before changing any fact:
// providers' pages had not all been updated for the March 2027 change when checked.
export const ENGLISH_CHECKED = '3 December 2026';

const S = {
  selt: ['Prove your English language abilities with a SELT (GOV.UK)', 'https://www.gov.uk/guidance/prove-your-english-language-abilities-with-a-secure-english-language-test-selt'],
  appEL: ['Immigration Rules: Appendix English Language (GOV.UK)', 'https://www.gov.uk/guidance/immigration-rules/immigration-rules-appendix-english-language'],
  hc1691: ['Statement of changes to the Immigration Rules HC 1691, 5 March 2026 (GOV.UK)', 'https://www.gov.uk/government/publications/statement-of-changes-to-the-immigration-rules-hc-1619-5-march-2026/statement-of-changes-to-the-immigration-rules-hc-1691-5-march-2026-accessible-version'],
  koll: ['Knowledge of language and life in the UK: caseworker guidance (GOV.UK)', 'https://www.gov.uk/government/publications/knowledge-of-life-and-language-in-the-uk/knowledge-of-language-and-life-in-the-uk-caseworker-guidance-accessible'],
  formAN: ['Form AN guidance: naturalisation as a British citizen (GOV.UK)', 'https://www.gov.uk/government/publications/form-an-guidance/form-an-guidance-accessible'],
  engCit: ['Prove your knowledge of English for citizenship and settling (GOV.UK)', 'https://www.gov.uk/english-language'],
  trinity: ['Trinity College London: SELT', 'https://www.trinitycollege.com/qualifications/SELT'],
  trinity5: ['Trinity College London: B1 GESE Grade 5', 'https://www.trinitycollege.com/qualifications/SELT/B1-GESE-grade-5'],
  trinity7: ['Trinity College London: B2 GESE Grade 7', 'https://www.trinitycollege.com/qualifications/SELT/B2-GESE-grade-7'],
  trinityFaq: ['Trinity College London: SELT FAQs', 'https://trinitycollege.com/qualifications/SELT/SELT-faqs'],
  ieltsUkvi: ['IELTS: tests for UK Visas and Immigration', 'https://ielts.org/take-a-test/test-types/ielts-tests-for-uk-visas-and-immigration'],
  ieltsLsFormat: ['IELTS Life Skills: test format in detail', 'https://ielts.org/take-a-test/test-types/ielts-tests-for-uk-visas-and-immigration/ielts-life-skills-test/life-skills-test-format-in-detail'],
  ieltsLsFaq: ['IELTS Life Skills: FAQs', 'https://www.ielts.org/en-us/about-ielts/ielts-for-migration/united-kingdom/ielts-life-skills/faqs'],
  lc: ['LanguageCert SELT', 'https://selt.languagecert.org/'],
  lcB1: ['LanguageCert: B1 speaking and listening test', 'https://selt.languagecert.org/b1-speaking-and-listening-test'],
  pte: ['Pearson PTE: SELT tests', 'https://www.pearsonpte.com/selt-tests/'],
  pteB1: ['Pearson: PTE Home B1', 'https://www.pearsonpte.com/pte-home/pte-home-b1/'],
};
const sources = (...keys) => `<section class="sources" aria-labelledby="src-h"><h2 id="src-h">Sources</h2>
<p class="small muted">Checked on ${ENGLISH_CHECKED}. Rules and test details change, so always confirm on GOV.UK and the test provider's site before you book or apply.</p>
<ul class="small">${keys.map((k) => `<li><a href="${S[k][1]}" rel="noopener">${S[k][0]}</a></li>`).join('')}</ul></section>`;
const advice = '<p class="note-line">This is general information, not immigration advice. If you are unsure which rules apply to you, check GOV.UK or speak to a regulated immigration adviser.</p>';
const E = (slug) => `/life-in-the-uk-test/english/${slug}`;
export const ENGLISH_HUB = '/life-in-the-uk-test/english';

const PAGES = [
  {
    slug: 'b1-vs-b2-2027', name: 'B1 to B2 for settlement from March 2027',
    title: 'B1 to B2 English for ILR from 26 March 2027',
    desc: 'From 26 March 2027 most settlement (ILR) applications need B2 English speaking and listening, up from B1. Citizenship stays at B1. What it means for you.',
    h1: 'B1 to B2: the English requirement for settlement from 26 March 2027',
    body: `<p>The UK is raising the English level needed for settlement (indefinite leave to remain). The change was made in the Statement of Changes HC 1691, published on 5 March 2026.</p>
<h2>What changes</h2>
<ul>
  <li><strong>Settlement applications made before 26 March 2027:</strong> B1 in speaking and listening, as now.</li>
  <li><strong>Settlement applications made on or after 26 March 2027:</strong> at least B2 in speaking and listening, unless an exemption applies.</li>
  <li>What counts is the <strong>date you apply</strong>, not when you first came to the UK or when your visa started.</li>
</ul>
<p>HC 1691 applies the B2 level across many settlement routes, including Skilled Worker, Global Talent, Scale-up, UK Ancestry, Innovator Founder, Long Residence, Private Life and family settlement. Some routes keep B1: for example, Trinity College London lists BN(O), HM Armed Forces and Domestic Worker settlement as still using its B1 test.</p>
<h2>Citizenship stays at B1</h2>
<p>Naturalisation as a British citizen still needs English at B1 or above. HC 1691 did not change citizenship, which is set by separate nationality regulations.</p>
<h2>What it means for your test</h2>
<ul>
  <li>A B1 result only shows B1. If you apply for settlement on or after 26 March 2027, you will need evidence at B2, unless you are exempt or meet the requirement another way (for example, by nationality or a degree taught in English).</li>
  <li>Only one approved test checks speaking and listening at B2: <a href="${E('trinity-gese')}">Trinity GESE Grade 7</a>. IELTS, LanguageCert and Pearson stop at B1 for speaking and listening. At B2 they offer longer tests of all four skills (reading, writing, speaking and listening).</li>
  <li>Approved test results are valid for 2 years, so check that your result will still be valid on the date you apply.</li>
</ul>
<h2>Exemptions still apply</h2>
<p>You do not need to meet the English requirement if, for example, you are aged 65 or over, or you have a physical or mental condition that prevents you from meeting it. Nationals of majority English-speaking countries also meet it. See the <a href="${ENGLISH_HUB}">full list of ways to meet the requirement</a>.</p>
${advice}`,
    faqs: [
      ['Does the B2 rule apply to British citizenship?', 'No. As of December 2026, naturalisation as a British citizen still needs English at B1 or above. The B2 change is for settlement (indefinite leave to remain).'],
      ['I came to the UK before the change. Does B1 still apply to me?', 'For settlement, what counts is the date you apply. Applications made on or after 26 March 2027 need B2 unless an exemption applies, whenever you arrived.'],
      ['Which test can I take for B2 speaking and listening?', 'Trinity GESE Grade 7 is the only approved test of speaking and listening alone at B2. Other providers offer B2 only in tests of all four skills.'],
    ],
    src: ['hc1691', 'koll', 'formAN', 'trinity7', 'selt', 'appEL'],
  },
  {
    slug: 'trinity-gese', name: 'Trinity GESE (Grade 5 B1, Grade 7 B2)',
    title: 'Trinity GESE Grade 5 and 7 for UK Visas: Guide',
    desc: 'Trinity GESE for UK visas: Grade 5 (B1, 10 minutes) and Grade 7 (B2, 15 minutes). What happens in the test, where you take it and when you get results.',
    h1: 'Trinity GESE for UK visas: Grade 5 (B1) and Grade 7 (B2)',
    body: `<p>The Graded Examinations in Spoken English (GESE) from Trinity College London are approved speaking and listening tests for UK visas. They are one-to-one tests with an examiner.</p>
<h2>Which grade do I need?</h2>
<table class="cmp"><thead><tr><th scope="col">Grade</th><th scope="col">Level</th><th scope="col">Length</th><th scope="col">Used for</th></tr></thead><tbody>
<tr><th scope="row">Grade 5</th><td>B1</td><td>10 minutes</td><td>Citizenship, and settlement applied for before 26 March 2027</td></tr>
<tr><th scope="row">Grade 7</th><td>B2</td><td>15 minutes</td><td>Settlement applied for on or after 26 March 2027</td></tr>
</tbody></table>
<p class="small muted">Trinity also offers Grade 2 (A1, 6 minutes) and Grade 3 (A2, 7 minutes) for routes that need those levels.</p>
<h2>What happens in the test</h2>
<ul>
  <li><strong>Grade 5 (B1)</strong> has two parts: a <strong>Topic</strong> phase, where you talk about a subject you have prepared, and a <strong>Conversation</strong> phase on everyday subjects.</li>
  <li><strong>Grade 7 (B2)</strong> has three parts: <strong>Topic</strong>, <strong>Interactive</strong> (you lead a conversation from a prompt the examiner gives you) and <strong>Conversation</strong>.</li>
</ul>
<h2>Where and how</h2>
<ul>
  <li>You sit the test at a Trinity SELT centre, on a Trinity tablet. The examiner joins you live by video call.</li>
  <li>There is no option to take it at home. Trinity ran a short pilot of this, which has ended.</li>
  <li>Provisional results are emailed by 9am the day after the exam, and the certificate follows within 4 to 7 days.</li>
  <li>Check the current fee on <a href="https://www.trinitycollege.com/qualifications/SELT" rel="noopener">Trinity's SELT page</a> before you book.</li>
</ul>
<h2>How to prepare</h2>
<ul>
  <li>Choose a Topic you know well and can talk about for a few minutes, for example your job, a hobby or your home town.</li>
  <li>Practise answering follow-up questions out loud, not just learning a script. The examiner will ask about what you say.</li>
  <li>For Grade 7, practise asking questions and keeping a conversation going, because in the Interactive phase you lead.</li>
</ul>
${advice}`,
    faqs: [
      ['Can I take Trinity GESE at home?', 'No. Trinity says its at-home pilot has ended, so you take the test at a Trinity SELT centre.'],
      ['Is Trinity GESE Grade 7 accepted for ILR?', 'Trinity lists Grade 7 (B2) for settlement applications made on or after 26 March 2027. Check GOV.UK for the rules on your route.'],
    ],
    src: ['trinity', 'trinity5', 'trinity7', 'trinityFaq', 'selt'],
  },
  {
    slug: 'ielts-life-skills', name: 'IELTS Life Skills B1',
    title: 'IELTS Life Skills B1 for ILR and Citizenship: Guide',
    desc: 'IELTS Life Skills B1: about 20 minutes, with an examiner and one other candidate, pass or fail. What it covers and what to take if you need B2 for ILR.',
    h1: 'IELTS Life Skills B1: a guide for ILR and citizenship',
    body: `<p>IELTS Life Skills is the IELTS speaking and listening test for UK visas. It is offered at A1, A2 and B1. There is no B2 Life Skills test.</p>
<h2>What happens in the test</h2>
<ul>
  <li>You take the test with an examiner <strong>and one other test taker</strong>, so part of it is a conversation between the two of you.</li>
  <li>The test takes around 20 minutes. Tasks get harder at each level.</li>
  <li>You take it in person at an approved UKVI SELT test centre.</li>
  <li>The result is a simple <strong>Pass</strong> or <strong>Fail</strong>.</li>
  <li>Fees are set by each test centre, so check the price when you book.</li>
</ul>
<h2>Who uses B1?</h2>
<p>B1 is the level for citizenship, and for settlement applications made before 26 March 2027. For settlement applications from 26 March 2027 most routes need B2. <a href="/life-in-the-uk-test/english/b1-vs-b2-2027">See what changes</a>.</p>
<h2>If you need B2</h2>
<p>IELTS does not offer B2 Life Skills. At B2 the IELTS option is IELTS for UKVI (General Training or Academic), which tests reading, writing, speaking and listening and is a much longer test. The only approved test of speaking and listening alone at B2 is <a href="/life-in-the-uk-test/english/trinity-gese">Trinity GESE Grade 7</a>.</p>
<h2>How to prepare</h2>
<ul>
  <li>Practise talking with a partner, taking turns, agreeing and disagreeing politely and asking each other questions.</li>
  <li>Listen to short everyday recordings (announcements, conversations) and note the key facts: times, places and numbers.</li>
  <li>Speak in full sentences and give reasons: “I prefer… because…”.</li>
</ul>
<p>Practise now: <a href="/life-in-the-uk-test/english/ielts-life-skills-practice">free IELTS Life Skills A1, A2 and B1 practice</a> with listening tasks and example speaking questions.</p>
${advice}`,
    faqs: [
      ['Is there an IELTS Life Skills B2 test?', 'No. IELTS lists Life Skills at A1, A2 and B1 only. For B2, IELTS offers IELTS for UKVI, which tests all four skills.'],
      ['Do I take IELTS Life Skills alone?', 'No. You take it with an examiner and one other test taker.'],
    ],
    src: ['ieltsUkvi', 'ieltsLsFormat', 'ieltsLsFaq', 'selt'],
  },
  {
    slug: 'languagecert-selt', name: 'LanguageCert ESOL SELT B1',
    title: 'LanguageCert SELT B1 Speaking and Listening: Guide',
    desc: 'LanguageCert ESOL SELT B1: 11 to 13 minutes, one-to-one, 60 out of 100 to pass, official result in 3 working days. What the five parts involve.',
    h1: 'LanguageCert ESOL SELT B1 speaking and listening: a guide',
    body: `<p>LanguageCert's ESOL SELT speaking and listening test is offered at A1, A2 and B1. There is no B2 speaking and listening test. At B2, LanguageCert offers four-skill tests (General SELT and Academic SELT).</p>
<h2>The B1 test</h2>
<ul>
  <li>A one-to-one, computer-based test with an examiner, taken at a test centre.</li>
  <li>It lasts 11 to 13 minutes.</li>
  <li>You need at least <strong>60 out of 100</strong> to pass.</li>
  <li>You see a provisional result within minutes, and the official result in 3 working days.</li>
  <li>Check the current fee on <a href="https://selt.languagecert.org/" rel="noopener">LanguageCert's SELT site</a>.</li>
</ul>
<h2>What the five parts involve</h2>
<ol>
  <li>Questions about yourself.</li>
  <li>Everyday situations, such as asking for or giving information.</li>
  <li>Describing pictures.</li>
  <li>A listening task.</li>
  <li>A short talk.</li>
</ol>
<h2>How to prepare</h2>
<ul>
  <li>Practise describing a photo for a minute: who, where, what is happening, and what might happen next.</li>
  <li>Prepare short talks on familiar subjects with an opening, two or three points and a conclusion.</li>
  <li>Practise everyday role plays, such as booking an appointment or asking for directions.</li>
</ul>
${advice}`,
    faqs: [
      ['What is the pass mark for LanguageCert SELT B1?', 'LanguageCert says you need at least 60 out of 100 to pass.'],
      ['Does LanguageCert have a B2 speaking and listening test?', 'No. At B2, LanguageCert offers General SELT and Academic SELT, which test all four skills.'],
    ],
    src: ['lc', 'lcB1', 'selt'],
  },
  {
    slug: 'pte-home', name: 'Pearson PTE Home B1',
    title: 'PTE Home B1 for UK Visas: What to Expect',
    desc: 'Pearson PTE Home B1 is a computer-based speaking and listening test taken at a test centre, with a pass or fail result usually within 48 hours.',
    h1: 'Pearson PTE Home B1: what to expect',
    body: `<p>PTE Home is Pearson's speaking and listening test for UK visas, offered at A1, A2 and B1. Despite the name, you take it at an official PTE test centre, not at home.</p>
<h2>The B1 test</h2>
<ul>
  <li>Computer-based: you speak to the computer, not to an examiner.</li>
  <li>Tasks include <strong>Repeat Sentence</strong>, <strong>Describe Image</strong>, <strong>Retell Story</strong> and <strong>Story: Listen and Answer</strong>.</li>
  <li>You get a simple pass or fail result, usually within 48 hours.</li>
  <li>Pearson's pages give the B1 length as 22 minutes on one page and 30 minutes on another, so allow for 30.</li>
  <li>Fees vary by country. Pearson has a price finder on its site.</li>
</ul>
<h2>If you need B2</h2>
<p>PTE Home stops at B1. At B2, Pearson's option is PTE Academic UKVI, which tests reading, writing, speaking and listening. The only approved test of speaking and listening alone at B2 is <a href="/life-in-the-uk-test/english/trinity-gese">Trinity GESE Grade 7</a>.</p>
<h2>How to prepare</h2>
<ul>
  <li>Practise repeating sentences exactly after hearing them once. Memory and clear pronunciation matter.</li>
  <li>Practise describing charts and photos in a steady flow without long pauses, because the computer only listens for a set time.</li>
  <li>Retell short stories in your own words, keeping the key events in order.</li>
</ul>
${advice}`,
    faqs: [
      ['Can I take PTE Home at home?', 'No. Pearson says PTE Home is taken at an official PTE test centre.'],
      ['Is there a human examiner in PTE Home?', 'Pearson describes PTE Home as a computer-based speaking and listening test, and its task list does not mention an examiner.'],
    ],
    src: ['pte', 'pteB1', 'selt'],
  },
];

const HUB_PAGE = {
  title: 'English Test for ILR and Citizenship: B1 and B2 Guide',
  desc: 'Which English test you need for UK settlement (ILR) or citizenship: B1 and B2 levels, the approved tests compared, exemptions and how long results last.',
  h1: 'English test for ILR and citizenship: B1 and B2 guide',
  body: `<p>To settle in the UK or become a British citizen, you usually need to prove your English. For both, it is about <strong>speaking and listening</strong>. There is no reading or writing requirement.</p>
<h2>Which level do I need?</h2>
<table class="cmp"><thead><tr><th scope="col">Application</th><th scope="col">Level</th></tr></thead><tbody>
<tr><th scope="row">British citizenship (naturalisation)</th><td>B1 or above</td></tr>
<tr><th scope="row">Settlement (ILR) applied for before 26 March 2027</th><td>B1 or above</td></tr>
<tr><th scope="row">Settlement (ILR) applied for on or after 26 March 2027</th><td>B2 or above on most routes</td></tr>
</tbody></table>
<p><a href="${E('b1-vs-b2-2027')}">Read what the B2 change means for you →</a></p>
<h2>Ways to meet the requirement</h2>
<ul>
  <li><strong>Pass an approved English test</strong> (a Secure English Language Test, or SELT) at the right level, taken at an approved test centre.</li>
  <li><strong>Have a degree taught or researched in English.</strong> A degree from outside the UK needs confirmation from the UK's qualification and language assessment provider.</li>
  <li><strong>Be a national of a majority English-speaking country</strong>, such as Australia, Canada, Jamaica, Malta, New Zealand or the USA. GOV.UK has the full list, and for citizenship it also includes Ireland.</li>
  <li><strong>Be exempt</strong>: for example, if you are aged 65 or over, or have a long-term physical or mental condition that prevents you from meeting the requirement. For citizenship this needs a doctor's exemption form.</li>
</ul>
<h2>The approved speaking and listening tests compared</h2>
<table class="cmp"><thead><tr><th scope="col">Test</th><th scope="col">Levels</th><th scope="col">Format</th><th scope="col">Result</th></tr></thead><tbody>
<tr><th scope="row"><a href="${E('trinity-gese')}">Trinity GESE</a></th><td>A1, A2, B1 (Grade 5), B2 (Grade 7)</td><td>One-to-one with an examiner by video, at a centre. B1: 10 min, B2: 15 min</td><td>Provisional result next day</td></tr>
<tr><th scope="row"><a href="${E('ielts-life-skills')}">IELTS Life Skills</a></th><td>A1, A2, B1</td><td>With an examiner and one other candidate, at a centre. About 20 min</td><td>Pass or fail</td></tr>
<tr><th scope="row"><a href="${E('languagecert-selt')}">LanguageCert ESOL SELT</a></th><td>A1, A2, B1</td><td>One-to-one, computer-based, at a centre. B1: 11 to 13 min</td><td>60/100 to pass, official result in 3 working days</td></tr>
<tr><th scope="row"><a href="${E('pte-home')}">Pearson PTE Home</a></th><td>A1, A2, B1</td><td>Computer-based, no examiner, at a centre</td><td>Pass or fail, usually within 48 hours</td></tr>
</tbody></table>
<p>At B2, only Trinity offers a test of speaking and listening alone. IELTS, LanguageCert and Pearson offer B2 only in longer tests of all four skills.</p>
<h2>How long results last, and reusing a test</h2>
<ul>
  <li>Approved test results are valid for 2 years from the date of the award, and the test must have been passed in the 2 years before you apply.</li>
  <li>If your English was accepted in an earlier successful application at the level your new application needs, you may not need a new test. For example, for citizenship you can usually use a test that was accepted when you settled.</li>
  <li>A B1 result does not show B2. If you apply for settlement on or after 26 March 2027 and need B2, an old B1 result will not be enough.</li>
</ul>
${advice}`,
  faqs: [
    ['Do I need to take a reading or writing test for ILR or citizenship?', 'No. For settlement and citizenship the requirement is about speaking and listening only.'],
    ['Can I use the English test from my visa for ILR?', 'Often, if it was accepted in an earlier successful application at the level your new application needs. From 26 March 2027 most settlement routes need B2, so a B1 result will not be enough.'],
    ['How long is an English test result valid?', 'Approved test results are valid for 2 years, and there are exceptions for tests accepted in a previous application. Check GOV.UK for your case.'],
  ],
  src: ['engCit', 'appEL', 'selt', 'koll', 'formAN', 'hc1691', 'trinity', 'ieltsUkvi', 'lc', 'pte'],
};

export const ENGLISH_PAGES = PAGES.map((p) => ({ ...p, sources: sources(...p.src) }));
export const ENGLISH_HUB_PAGE = { ...HUB_PAGE, sources: sources(...HUB_PAGE.src) };
