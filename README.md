# Bytespire

Static site for bytespire.store plus Vercel Functions for the Fitness Age Report.

## Layout

- `public/` – static pages (home, legal pages, `fitness-age` test, `fitness-age-report` page). Served with clean URLs.
- `api/` – Vercel Functions:
  - `POST /api/fitness/preview` – validates answers, returns the free headline fitness age and an encrypted answers token.
  - `POST /api/checkout` – creates a £3.99 GBP Stripe Checkout Session (one-off, VAT inclusive) with the required "immediate delivery / lose 14-day cancellation right" tickbox.
  - `GET /api/report?session_id=` – full report for a paid session; sends the email if the webhook hasn't yet.
  - `GET /api/report-pdf?session_id=` – PDF download.
  - `POST /api/stripe-webhook` – on `checkout.session.completed`, emails the PDF via Resend (once per order).
  - `GET /api/cron/purge` – weekly; deletes stored answers older than 12 months.
- `lib/` – scoring model (`fitness.js`), PDF, email, Stripe and encryption helpers.

## Data handling

No database. Answers are never stored unless the customer pays. At checkout the answers travel as an AES-256-GCM token (key: `REPORT_SECRET`) and are kept only on the Stripe PaymentIntent metadata, so Stripe holds ciphertext it can't read. The report is regenerated from that token on demand. **Do not change `REPORT_SECRET` once live** or existing report links stop working.

## Environment variables

See `.env.example`. Set them in Vercel → Project → Settings → Environment Variables (Preview and Production).

## Local development

```bash
cp .env.example .env.local   # fill in test keys
npm install
npm run dev                  # http://localhost:3000
npm test
```

For webhooks locally: `stripe listen --forward-to localhost:3000/api/stripe-webhook`.
