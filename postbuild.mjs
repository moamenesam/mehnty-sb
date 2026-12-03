import { readFileSync, writeFileSync, copyFileSync, readdirSync } from 'fs';

const dist = 'dist';
const files = readdirSync(dist + '/assets');
const js = files.find((f) => f.startsWith('index-') && f.endsWith('.js'));
const css = files.find((f) => f.startsWith('index-') && f.endsWith('.css'));
if (!js) throw new Error('no js bundle found in dist/assets');

const jsHash = (js.match(/index-(.*)\.js/) || [])[1] || '';
const cssHash = css ? (css.match(/index-(.*)\.css/) || [])[1] || '' : '';

copyFileSync(`${dist}/assets/${js}`, `${dist}/assets/app.js`);
if (css) copyFileSync(`${dist}/assets/${css}`, `${dist}/assets/app.css`);

let html = readFileSync(`${dist}/index.html`, 'utf8');
html = html.split(`assets/${js}`).join(`assets/app.js?v=${jsHash}`);
if (css) html = html.split(`assets/${css}`).join(`assets/app.css?v=${cssHash}`);
writeFileSync(`${dist}/index.html`, html);
copyFileSync(`${dist}/index.html`, `${dist}/404.html`);
console.log('stable asset names written for', js, css || '');

// deploy trigger
