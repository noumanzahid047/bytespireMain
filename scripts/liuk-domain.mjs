// Two domains, one deployment. Life in the UK practice lives on lifeinukready.co.uk with short
// paths (/history, /questions/tudors-and-stuarts); the files stay under public/life-in-the-uk-test/
// and vercel.json rewrites the short paths to them. Bytespire keeps the home page, Fitness Age
// and the company pages. These helpers turn a page written with Bytespire paths into either form.
export const BYTESPIRE = 'https://bytespire.store';
export const LIUK = 'https://lifeinukready.co.uk';
export const LIUK_NAME = 'Life in UK Ready';
const P = '/life-in-the-uk-test';

export const isLiukPath = (path) => path === P || path.startsWith(`${P}/`) || path.startsWith(`${P}#`);
/** Public URL for a site path written in Bytespire form. */
export const publicUrl = (path) => (isLiukPath(path) ? `${LIUK}/${path.slice(P.length).replace(/^\//, '')}` : `${BYTESPIRE}${path === '/' ? '/' : path}`);

// Brand mark: a navy tick on a yellow rounded square ("ready / passed").
export const LIUK_MARK = '<rect width="32" height="32" rx="8" fill="#ffd84a"/><path d="M9 16.5l4.6 4.6L23.5 11" fill="none" stroke="#0b1f4d" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>';
const OLD_MARKS = [
  '<rect width="32" height="32" rx="8" fill="#101418"/><path d="M9 22h4V14H9zm5 0h4V9h-4zm5 0h4v-5h-4z" fill="#ffd84a"/>',
  '<rect width="32" height="32" rx="8" fill="#1d4ed8"/><path d="M9 16.5l4.6 4.6L23.5 11" fill="none" stroke="#ffd84a" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>',
];
const HEAD_ICONS = '<link rel="icon" href="/liuk/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/liuk/apple-touch-icon.png"><link rel="manifest" href="/liuk/site.webmanifest"><meta name="theme-color" content="#1d4ed8">';

/** A Life in the UK page: short links, new domain, Life in UK Ready branding. Idempotent. */
export function liukify(html) {
  return html
    .replaceAll(`${BYTESPIRE}${P}/`, `${LIUK}/`).replaceAll(`${BYTESPIRE}${P}`, `${LIUK}/`)
    .replaceAll(`${BYTESPIRE}/og/`, `${LIUK}/og/`)
    .replaceAll(`"${P}/`, '"/').replaceAll(`"${P}#`, '"/#').replaceAll(`"${P}?`, '"/?').replaceAll(`"${P}"`, '"/"')
    .replace(/<link rel="icon" href="\/(?:liuk\/)?favicon\.svg" type="image\/svg\+xml">(?!<link rel="apple)/g, HEAD_ICONS)
    .replace(new RegExp(OLD_MARKS.map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g'), LIUK_MARK)
    .replace(/aria-label="Bytespire home"/g, `aria-label="${LIUK_NAME} home"`)
    .replace(/(<a class="brand" href="\/"[^>]*>(?:<svg[\s\S]*?<\/svg>)?)Bytespire<\/a>/g, `$1${LIUK_NAME}</a>`)
    .replace(/(<title>[^<]*?)\s[|–]\sBytespire<\/title>/, `$1 | ${LIUK_NAME}</title>`)
    .replace(/<meta property="og:site_name" content="Bytespire">/, `<meta property="og:site_name" content="${LIUK_NAME}">`)
    .replace(/<strong>Bytespire is an independent practice resource\./g, `<strong>${LIUK_NAME} is an independent practice resource by Bytespire Ltd.`)
    .replace(/Bytespire is a trading name of Bytespire Ltd/g, `${LIUK_NAME} is a trading name of Bytespire Ltd`);
}

/** A Bytespire page: links into Life in the UK go to the new domain. */
export const bytespirify = (html) => html
  .replaceAll(`${BYTESPIRE}${P}/`, `${LIUK}/`).replaceAll(`${BYTESPIRE}${P}`, `${LIUK}/`)
  .replace(/"\/life-in-the-uk-test(\/[^"]*|#[^"]*)?"/g, (_, rest = '') => `"${LIUK}/${rest.replace(/^\//, '')}"`);
