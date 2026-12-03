# Brief: Life in the UK Test practice (Bytespire product 2)

Paste this into Claude Code in the `bytespireMain` repo. It builds on the existing site, quiz flow, Stripe Checkout, report/PDF and email code from the Fitness Age Report. Reuse those pieces; do not start a new app.

## 1. Why this product

- About 98,000 Life in the UK tests a quarter; roughly 1 in 4 fail (Apr–Jun 2026: 75.4% pass).
- Every attempt costs the candidate £50, so a cheap, good practice pack is easy to justify.
- Competitors are mostly phone apps with weekly/monthly subscriptions. Our angle: **web-based, one price, no subscription**, matching the Bytespire promise.

## 2. The real test (match it exactly)

- 24 questions, 45 minutes, pass mark 18/24 (75%). No negative marking.
- Question styles to support: single answer from four options; true/false; "which TWO of these are correct" (select two of four).
- The real test is based on the official handbook *Life in the United Kingdom: A Guide for New Residents*, 3rd edition. We don't have it yet (see 4a), so we cover the same topics using verified public sources.
- **Do not write questions on** the UK's EU membership/institutions or on Queen Elizabeth II-specific monarchy facts. These sections were removed from later prints and are not tested.
- Questions are spread across the handbook's chapters: values and principles of the UK; what is the UK; a long and illustrious history; a modern, thriving society; the UK government, the law and your role.

## 3. Offer and pricing

| | Free | Full access, **£6.99 one-off** (incl. VAT) |
|---|---|---|
| Mock tests (24 Q, 45-min timer) | 1 full mock | 30+ full mocks, randomised, no repeats until the bank is used |
| Topic practice | — | Practise by chapter, plus "my weak topics" mode |
| Explanations | Score and pass/fail only | Every answer explained in plain English |
| Readiness | — | Readiness score (% of last 3 mocks passed), progress chart |
| Report | — | "Your weak topics" PDF study sheet, emailed |
| Access | — | 12 months, any device, via emailed link |

- Free-retake promise: "Keep practising free until your test date". This is **not** a money-back pass guarantee. Never promise or imply a pass.
- Stripe: new Price `£6.99` GBP, one-off, same consent tickbox for immediate digital delivery as the fitness report.

## 4. Content: the question bank

- Target: **500+ original questions** (phase 1 can launch with 300), tagged by chapter, topic, difficulty and question style.
- Write questions **in our own words** on the topics the test covers (section 2), using facts verified as described in section 4a. Do not copy any third-party or "official practice" question banks or published practice books. Explanations must also be in our own words.
- Store as data, e.g. `content/liuk/questions.json`:
  `{id, chapter, topic, style: "single"|"truefalse"|"multi2", question, options[], correct[], explanation, difficulty}`
- Add a script that validates the bank: every question has the right number of correct answers, no duplicate ids, no duplicate question text, chapter balance report.
- Generate a review sheet (CSV) so any human reviewers (the owner, plus anyone who has taken the test) can mark each question OK / wrong / unclear and leave a comment. Fix everything flagged before going live. If few reviewers are available, the accuracy pipeline in section 4a is mandatory.

## 4a. Content accuracy (must pass before any question goes live)

The owner does **not** have the official handbook yet, so phase 1 verifies against free, authoritative public sources. The pipeline is built so a handbook check can be added later (see "Phase 2" below).

**Allowed sources (in order of preference)**
1. GOV.UK and other official UK government sites (gov.uk, parliament.uk, legislation.gov.uk, gov.scot, gov.wales, nidirect.gov.uk)
2. Official institutions: royal.uk, Supreme Court, UK Parliament education pages, national museums/galleries, National Trust, English Heritage, Historic Environment Scotland, Cadw, BBC Bitesize/BBC History
3. Established reference works (Encyclopaedia Britannica). Wikipedia is only for finding a primary source, **never as one of the two confirming sources**.

**Source record:** every question stores `sources: [{url, title, quote, accessed}]` with **at least two independent allowed sources** that support the correct answer. The quote is a short supporting excerpt, under 25 words, stored for checking only and never shown on the site.

**Step 1: write.** Draft questions in our own words on test topics, filling in two sources each.

**Step 2: blind check (independent).** A separate checking pass (a fresh subagent with no access to the drafting context or the stored correct answers) gets only the question and options, and must research the answer itself using allowed sources. It must:
- pick its answer(s) and give its own supporting source links
- flag the question if more than one option could be right, if sources disagree, if it can't confirm from two allowed sources, or if the wording is ambiguous

**Step 3: reconcile.** Compare the checker's answer with the stored answer.
- Match plus at least two allowed sources agreeing → status `verified`.
- Any mismatch, source disagreement, ambiguity or weak sourcing → rewrite and re-run step 2, or **delete**. **Never guess.**
- **Avoid fragile questions:** skip exact figures that change over time (populations, numbers of MPs, current office holders), contested dates, and very specific details likely to depend on the handbook's particular wording. Prefer stable, well-documented facts.

**Third check: unofficial handbook copy (available now)**
- The owner has supplied an **unofficial PDF** of the handbook, produced by a third party ("Britizen"). It is based on the 2013 3rd edition but has **third-party edits and additions** (Brexit, King Charles III, 2024 government, Commonwealth lists) and **known errors**. Examples: the summary attributes the Act for the Government of Wales to Henry VII (the main text correctly says Henry VIII); "George and Robert Stevenson" (should be Stephenson); it says St Columba led missionaries from Rome (he came from Ireland; St Augustine came from Rome); and the Commonwealth is given as both 54 and 56 members.
- Store it at `content/liuk/reference/unofficial-handbook.pdf`, **gitignored, never deployed, never quoted or reproduced on the site** (Crown copyright text; the copy may not be authorised).
- Use it only as a **topic-coverage and phrasing cross-check** for the original 2013 narrative sections (history, culture, sport, places, religion, law, courts, government structure, values). Record `unofficialHandbookRef: {section}` where it agrees.
- **Ignore it entirely** for the sections the third party added or edited, and for anything time-sensitive: EU/Brexit, the current monarch and royal family, governments after 2013, Commonwealth membership counts, EU member lists, population figures, fees, phone numbers and URLs.
- Never treat its summary pages (section 6) as a source: that is where most of the errors are.
- If the PDF disagrees with the two official public sources, **drop the question** (don't pick a side).
- A question is `verified` only when the blind check passes **and** two allowed public sources agree. PDF agreement is a bonus confidence signal, never a substitute.
- Wording: this does **not** permit saying "checked against the official handbook".

**Phase 2 (later, when the owner buys the official handbook):** add `content/liuk/reference/` (gitignored, never deployed), run every question through a handbook blind check, store `handbookSource: {chapter, section}`, and where the handbook differs from other sources, follow the handbook. Only after phase 2 may the site say "checked against the official handbook".

**Step 4: automated rules** (`npm run check:liuk`, which must pass in CI before deploy):
- correct-answer count matches the style (1, true/false, or exactly 2 for `multi2`)
- no duplicate ids or near-duplicate question text
- banned topics absent: EU membership/institutions, Queen Elizabeth II-specific monarchy facts
- every question has `status: "verified"` and a `source`
- chapter balance report, with no chapter under 10% of the bank

**Launch size:** go live with **≥ 300 verified questions**. Quality over count; grow the bank later through the same pipeline.

**Step 5: owner spot-check.** Produce `content/liuk/review/spot-check.csv` with 60 random verified questions (stratified by chapter), showing question, answer and the two source links with quotes. The owner reviews it before launch.

**Step 6: after launch, the safety net**
- A "Report this question" link on every question and explanation, which emails info@bytespire.store with the question id and the user's comment.
- Auto-hide any question that gets 2+ reports until it is reviewed. Target fixing reports within 48 hours.
- Visible line on the landing page and in the app: "Questions are written by Bytespire and checked against official public sources. Spot a mistake? Report it and we'll fix it."
- Keep an `errata.md` log of fixes.

**Wording rules:** never call questions "official", "real exam questions" or "verified by test-takers". Until phase 2, the accurate wording is "covers the topics tested in the Life in the UK test" and "checked against official public sources". Do **not** say "written from" or "checked against" the official handbook until phase 2 is done.

## 5. User flow

1. `/life-in-the-uk-test`: landing page. Headline: "Pass your Life in the UK test first time". Explain format, £50 retake cost, what's free, what's paid. CTA: "Take a free mock test".
2. Free mock: 24 questions, 45-min timer (pausable for accessibility, with a note that the real test isn't), one question per screen, flag-for-review, progress dots.
3. Result: score `x/24`, pass/fail against 18, time taken, and a topic breakdown with **topic names shown but answers hidden**. Then:
   - Primary CTA: "Unlock 30+ mocks and explanations, £6.99 once"
   - Secondary: email capture "Email me my result and a free 7-day study plan" (stored with consent; double opt-in not required but an unsubscribe link is)
   - Share card: "I scored 21/24 on a Life in the UK practice test" with a bytespire.store link (Open Graph image generated per score band, no personal data)
4. After payment: magic-link access via Supabase Auth (see section 6). Access lasts 12 months from purchase (`entitlements.expires_at`); "email me a sign-in link" form on `/liuk/login`. No passwords.
5. App: dashboard (readiness, mocks taken, weak topics), Start mock, Practise a topic, Review mistakes.

## 6. Data and accounts

- **Use Supabase** (owner will create the project; choose the **London (eu-west-2)** region so data stays in the UK).
  - Tables: `customers` (email), `entitlements` (customer_id, product, stripe_session_id, created_at, expires_at), `liuk_attempts` (customer_id, mode, question_ids, answers, score, duration, created_at), `email_subscribers` (email, consent_at, source, unsubscribed_at), `question_reports` (question_id, comment, created_at).
  - **Row Level Security on every table**; customers can read only their own rows. Stripe webhooks and admin jobs use the service role key **server-side only** (Vercel env var, never shipped to the browser).
  - **Auth: Supabase magic-link email login** replaces the custom signed-token links in section 5. After payment, the Stripe webhook creates or links the customer and entitlement, then sends the magic link. Set Supabase's email sender to Resend with `reports@bytespire.store` (SMTP), branded "Bytespire".
  - Migrations kept in the repo (`supabase/migrations`), so the schema is reproducible.
- Progress is stored per customer server-side so it works across devices; keep only answers, scores and timestamps. No sensitive data is collected for this product.
- Keep the fitness report on its current storage unless moving it to Supabase is trivial; don't block this launch on a migration.
- Update the privacy policy: purpose (practice and progress), retention (delete 24 months after access ends), email marketing opt-in.

## 7. Legal and wording guardrails

- Footer and landing page: "Bytespire is an independent practice resource. Not affiliated with or endorsed by the Home Office or the UK Government. Book the official test at gov.uk/life-in-the-uk-test."
- **No immigration advice.** Do not tell anyone whether they need the test, whether they are exempt, or anything about visa, ILR or citizenship eligibility. Link to GOV.UK instead. (Giving individual immigration advice without IAA regulation is a criminal offence.)
- No claims like "official questions", "real exam questions" or "guaranteed pass". Do not claim to be based on or checked against the official handbook until phase 2 (see 4a).
- Update the terms with the product description, 12-month access, free-retake promise wording, and the existing digital-content cancellation clause.

## 8. SEO pages (static, fast, indexable)

- `/life-in-the-uk-test`: hub
- `/life-in-the-uk-test/free-practice-test`
- `/life-in-the-uk-test/format-and-pass-mark`
- `/life-in-the-uk-test/how-to-pass`: study tips
- One page per chapter: `/life-in-the-uk-test/history`, `/values-and-principles`, `/government-and-law`, `/modern-society`, `/what-is-the-uk`. Each has a 10-question mini quiz (free) and a CTA.
- Proper titles and meta descriptions, JSON-LD `FAQPage` on the hub, a sitemap.xml entry for each page, and internal links from the homepage.
- Homepage: add "Life in the UK test practice, £6.99" as a live product card, first in the list.

## 8a. Google search and AI search (main sales channels, treat as a requirement)

Most buyers will arrive from Google (including AI Overviews and AI Mode) or from AI assistants (ChatGPT search, Claude, Perplexity, Copilot, Gemini) answering "best Life in the UK practice test". Build for both. Apply this sitewide, including the fitness pages.

**Crawl access**
- Every public page is server-rendered or static HTML: the main text, headings, prices and FAQs must be in the initial HTML, not injected by JavaScript. Quiz *interactivity* can be JS, but each page's explanatory content must not be.
- `robots.txt`: allow everything public (`User-agent: * Allow: /`) and explicitly allow AI search/retrieval bots: `OAI-SearchBot`, `ChatGPT-User`, `Claude-SearchBot`, `Claude-User`, `PerplexityBot`, `Perplexity-User`, `Bingbot`, `Googlebot`. Training bots (`GPTBot`, `ClaudeBot`, `Google-Extended`, `CCBot`): allow by default. This is the owner's choice, so leave a commented block to change it. Disallow only `/api/`, `/liuk/app`, `/liuk/login`, `/auth/` callback routes and report pages.
- Paid content (full question bank, explanations, reports) stays behind access, and those URLs carry `noindex`. Free mock, chapter mini-quizzes and guides are indexable.
- `sitemap.xml` with `lastmod`, linked from robots.txt. Canonical tag on every page. Clean URLs, with no duplicate `.html` variants (redirect them).
- Add an `/llms.txt` listing the key public pages with one-line descriptions (cheap and harmless).
- IndexNow ping on deploy (Bing/Copilot and others). Owner will verify the site in Google Search Console and Bing Webmaster Tools; add the verification meta tags or DNS records when asked.

**Content that gets cited (non-commodity, people-first)**
- Each guide page answers its main question in the **first 2–3 sentences** (for example "The Life in the UK test has 24 questions, you need 18 to pass, and it costs £50 per attempt"), then goes deeper. Use question-style H2s that match real searches ("How many questions are in the Life in the UK test?", "What happens if you fail?", "Hardest topics").
- Add things a generic summary can't: **our own anonymised data** once we have users ("most-missed topics in our mocks this month", average first-mock score), owner and tester tips, worked examples, comparison tables (format, pass mark, fee, retakes). Cite official sources (GOV.UK) with links.
- "Last updated" date on every guide, plus a short "How we write our questions" page (own-words questions, two official sources per answer, independent check, report-an-error) linked from guides and the footer. Add an About page saying who runs Bytespire (Bytespire Ltd, UK company), with contact details.
- **No mass-produced thin pages.** Every page must be genuinely useful on its own. No keyword stuffing, no near-duplicate city or variant pages. Quality over page count.

**Structured data (must match visible text exactly)**
- `Organization` (name, url, logo, contactPoint email, sameAs for social profiles when they exist) sitewide.
- `BreadcrumbList` on all nested pages.
- `FAQPage` on the hub and guides, with the same Q&As visible on the page.
- `Product` + `Offer` (price 6.99, GBP, availability InStock, url) on the landing/pricing page.
- `Quiz` or `LearningResource` on free practice pages where appropriate.
- Validate with Google's Rich Results Test; add a CI check that JSON-LD parses.

**Page quality**
- Core Web Vitals green on mobile (LCP < 2.5s, CLS < 0.1, INP < 200ms). Self-host or preload fonts, no layout shift from the timer or banners.
- Semantic HTML (one H1, ordered headings, real `<button>`, `<label>`, `<nav>`, `<main>`), descriptive link text, alt text on images. This helps screen readers and machines alike.
- Unique `<title>` (≤ 60 chars) and meta description (≤ 155 chars) per page. Open Graph and Twitter cards with a per-page image.

**Measurement**
- Privacy-friendly analytics with no cookie banner needed (Vercel Web Analytics or Plausible). Track: landing views by source (including `chatgpt.com`, `perplexity.ai`, `copilot`, `gemini` referrers), free mock starts, completions, checkout starts and purchases.
- A simple `/admin` stats page or weekly email to the owner with these numbers.

## 9. Also add across the site (reusable)

- Share-card component (used by fitness and LIUK).
- Email-capture component with consent checkbox, sent to Resend audience; unsubscribe link in every email.
- Fitness: add the share card and email capture to the fitness result page.

## 10. Testing before launch

- Stripe test mode end to end: free mock → pay → magic link email → app → mock → weak-topics PDF email.
- Timer edge cases (tab hidden, refresh mid-test, time runs out).
- Mobile at 360px width, keyboard-only use, screen reader labels on every option (use real radio/checkbox inputs with labels).
- `npm run check:liuk` passes; every live question is `verified`; owner spot-check CSV reviewed; any reviewer CSV comments resolved.
- "Report this question" sends a test email and auto-hide works after 2 reports.
- Lighthouse: performance, accessibility and SEO ≥ 90 on the landing page and every guide.
- `curl` each public page with JavaScript off: main content, prices and FAQs are present in the HTML.
- robots.txt, sitemap.xml and llms.txt served correctly; paid/app URLs return `noindex`; Rich Results Test passes for Product, FAQPage, Breadcrumb and Organization.

## 11. Definition of done

- Live at `bytespire.store/life-in-the-uk-test` with ≥ 300 verified questions (section 4a), 1 free mock, paid access working in **live** mode, and one real £6.99 test purchase refunded afterwards.
- Homepage, terms and privacy updated; sitemap submitted in Google Search Console.
