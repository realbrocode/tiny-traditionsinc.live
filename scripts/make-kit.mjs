// Renders the Murder at the North Pole printable kit to PDF (US Letter and A4).
// Run: npm run kit            (both formats)
//      npm run kit -- --a4     (one format)
// Only public story fields are printed. The script fails if any private text reaches the page.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';
import QRCode from 'qrcode';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = resolve(ROOT, 'kit/out');
const UNLOCK_URL = 'https://tinytraditionsinc.fun/r/NOIR-5X2K';
const CODE = 'NOIR-5X2K';

const story = JSON.parse(readFileSync(resolve(ROOT, 'content/murder-mystery.json'), 'utf8'));
const svgSrc = readFileSync(resolve(ROOT, 'lib/svg.generated.ts'), 'utf8');
const SVG = Object.fromEntries([...svgSrc.matchAll(/^\s+"([a-z0-9-]+)": ("(?:[^"\\]|\\.)*"),?$/gm)].map(([, k, v]) => [k, JSON.parse(v)]));

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const av = (name) => `<span class="av"><svg viewBox="0 0 100 100">${SVG[name] ?? ''}</svg></span>`;
const foot = (n) => `<div class="foot"><span>Murder at the North Pole · Tiny Traditions</span><span>${n}</span></div>`;

// Public fields only. Nothing private is even read into these objects.
const cast = story.characters.map(({ id, name, role, teaser, costume, avatar, core }) => ({ id, name, role, teaser, costume, avatar, core }));
const exhibits = story.exhibits.map(({ id, title, text, art, round }) => ({ id, title, text, art, round }));
const chunk = (arr, n) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

function pages(qrSvg) {
  const out = [];
  let n = 0;
  const page = (cls, body) => out.push(`<section class="page ${cls}">${body}${foot(++n)}</section>`);

  // 1. Cover and quick start
  page('dark cover', `
    <div class="frame"></div>
    <span class="sub">A Christmas murder mystery party · 6 to 12 guests</span>
    <h1>Murder at the<br>North Pole</h1>
    <p class="lede">${esc(story.setting)}</p>
    <div class="cast">${['eggnog', 'gingerbread', 'holly', 'wreath', 'icicle', 'sleigh'].map(av).join('')}</div>
    <div class="qrbox">
      <div class="qr">${qrSvg}</div>
      <div>
        <span class="label">Start here</span>
        <h3>Scan with your phone or TV browser</h3>
        <p>or go to <b>tinytraditionsinc.fun</b> and enter</p>
        <div class="code">${CODE}</div>
      </div>
    </div>
    <div class="need">
      <div><b>A TV or laptop</b>It hosts: narration, evidence, the vote and the reveal.</div>
      <div><b>A phone each</b>Every player needs a phone. Your secret dossier lives there.</div>
      <div><b>2 to 3 hours</b>Three rounds of mingling, then the accusation.</div>
    </div>`);

  // 2. Host guide (no solution)
  page('cream guide', `
    <span class="label">For the host only · there is no solution in this kit</span>
    <h2>Host guide</h2>
    <div class="cols">
      <div>
        <h3>How many players</h3>
        <ul>
          <li><b>6 guests minimum.</b> The six main characters are dealt first: ${cast.filter((c) => c.core).map((c) => esc(c.name)).join(', ')}.</li>
          <li><b>Up to 12 characters.</b> Extra guests get ${cast.filter((c) => !c.core).map((c) => esc(c.name)).join(', ')}.</li>
          <li><b>More than 12?</b> They join as witnesses: they watch, ask questions and vote.</li>
          <li>Characters are dealt at random by the TV, so <b>you get to play too</b>. Nobody, not even the host, knows who did it.</li>
        </ul>
        <h3>Setting the room</h3>
        <ul>
          <li>Open the game on the TV (scan the cover QR or type the code) and leave it on the lobby.</li>
          <li>Fold Exhibits A to D in half and keep them sealed. Lay each one out when the TV opens it.</li>
          <li>Put out the name tags, the menu card and a few pens for the detective notes.</li>
          <li>Dim the lights, put on some 1940s jazz and chill the eggnog.</li>
        </ul>
        <div class="note"><b>Keep the mystery safe.</b> Secrets and clues only ever appear on each guest’s own phone. Guests can tap <b>Hide</b> to blank their screen.</div>
      </div>
      <div>
        <h3>Before the party</h3>
        <table class="timeline">
          <tr><td>2 weeks before</td><td>Send the invitations. Characters are dealt on the night, so the invitations are a taste of the cast and a dress code.</td></tr>
          <tr><td>1 week before</td><td>Ask everyone to bring a charged phone and come in 1947 party dress.</td></tr>
          <tr><td>The day</td><td>Print the exhibits, name tags, menu and notes. Test the TV link.</td></tr>
        </table>
        <h3>The evening</h3>
        <table class="timeline">
          <tr><td>0:00 · Arrive</td><td>Everyone scans the QR on the TV and types a name. Tap <b>Cast the suspects</b>.</td></tr>
          <tr><td>0:15 · Dossiers</td><td>Guests read their character, write it on a name tag and get into role.</td></tr>
          <tr><td>0:25 · The body</td><td>Tap <b>Read aloud</b> on the TV for the opening narration.</td></tr>
          <tr><td>0:30 · Round 1</td><td>New clues arrive on the phones. Open Exhibit A. Mingle for about 30 minutes.</td></tr>
          <tr><td>1:00 · Round 2</td><td>More clues. Open Exhibits B and C.</td></tr>
          <tr><td>1:30 · Round 3</td><td>Last call. Open Exhibit D.</td></tr>
          <tr><td>2:00 · Accuse</td><td>Everyone votes on their phone. Close the vote when you’re ready.</td></tr>
          <tr><td>2:10 · Reveal</td><td>The TV counts the votes and reveals the truth. Then vote for the awards.</td></tr>
        </table>
        <p style="margin-top:0.1in">A guest has to leave, or arrives late? Use <b>Reassign</b> on the TV to hand their dossier to someone else. Late arrivals get a spare character.</p>
      </div>
    </div>`);

  // 3. Invitations, 4 per page
  for (const group of chunk(cast, 4)) {
    page('cream', `
      <p class="cutnote">Invitations · cut along the dashed lines, or photograph one to send</p>
      <div class="grid g2x2">${group.map((c) => `
        <div class="invite">
          <span class="head">You are invited to the Silver Bell Lounge · Christmas Eve, 1947</span>
          <div class="top">${av(c.avatar)}<div><h3>${esc(c.name)}</h3><div class="role">${esc(c.role)}</div></div></div>
          <p class="teaser">${esc(c.teaser)}</p>
          <p class="wear"><b>Dress the part:</b> ${esc(c.costume)}</p>
          <div class="fill"><span>Date</span><span>Time</span><span>Place</span></div>
        </div>`).join('')}
      </div>`);
  }

  // 4. Name tags, 12 on one page
  page('cream', `
    <p class="cutnote">Name tags · cut out and pin on once the TV has cast you</p>
    <div class="grid g3x4">${cast.map((c) => `
      <div class="tag"><span class="hello">Hello, I’m</span>${av(c.avatar)}<h3>${esc(c.name)}</h3><small>${esc(c.role)}</small></div>`).join('')}
    </div>`);

  // 5. Exhibits A–D, 2 per page
  for (const group of chunk(exhibits, 2)) {
    page('cream', `
      <p class="cutnote">Evidence · fold in half and keep sealed until the TV opens it</p>
      <div class="grid g1x2">${group.map((e) => `
        <div class="exhibit">
          <span class="stamp">Exhibit ${e.id}</span>
          ${av(e.art)}
          <span class="label">Evidence · opened in round ${e.round}</span>
          <h2>${esc(e.title)}</h2>
          <p>${esc(e.text)}</p>
          <span class="seal">Silver Bell Lounge · Christmas Eve, 1947</span>
        </div>`).join('')}
      </div>`);
  }

  // 6. Menu card
  const MENU = {
    'Cocktails & cups': [
      ['The Silver Bell', 'Eggnog with nutmeg and a cinnamon stick. Ask the bartender how fresh it is.', 'Nutmeg’s pour'],
      ['Frostbite Fizz', 'Sparkling cranberry over a lot of ice. Courtesy of Frost Ice Co.', 'on ice'],
      ['The Peppermint Room', 'Hot cocoa with a candy cane. Don’t tell Tinsel it’s Candy’s recipe.', 'warm'],
      ['Last Call', 'Mulled cider, cloves and orange. For the third round.', 'warm'],
    ],
    'Bites': [
      ['Ledger Squares', 'Cheese and crackers, neatly balanced.', 'savoury'],
      ['Coat-Check Canapés', 'Little toasts with whatever’s left behind.', 'savoury'],
      ['Gingersnap Alibis', 'Crisp ginger cookies. Suspiciously sweet.', 'sweet'],
      ['Snow Business Meringues', 'Light, white and printed before they happen.', 'sweet'],
    ],
  };
  page('dark menu', `
    <span class="label">Christmas Eve, 1947 · Toast to the Season</span>
    <h1>The Silver Bell<br>Lounge</h1>
    <div class="rule" style="width:2in"></div>
    <div class="items">${Object.entries(MENU).map(([sec, items]) => `
      <div class="section">${esc(sec)}</div>${items.map(([b, s, i]) => `
      <div class="item"><b>${esc(b)}</b><i>${esc(i)}</i><span>${esc(s)}</span></div>`).join('')}`).join('')}
    </div>
    <p class="label" style="margin-top:auto">Made-up names for your own food and drinks · No eggnog was harmed</p>`);

  // 7. Detective notes
  page('cream', `
    <span class="label">One per guest · scribble as you mingle</span>
    <h2>Detective notes</h2>
    <table class="notes">
      <tr><th>Suspect</th><th>Motive</th><th>Where at 11:30–midnight?</th><th>Notes</th><th class="sus">Suspect?</th></tr>
      ${cast.map((c) => `<tr><td><b>${esc(c.name)}</b><small>${esc(c.role)}</small></td><td></td><td></td><td></td><td class="sus">☐</td></tr>`).join('')}
    </table>
    <div class="verdict"><span>I accuse:</span><span>Because:</span></div>`);

  // 8. Award certificates
  const AWARDS = [
    ['Sharpest Detective', 'For seeing through every lie at the Silver Bell Lounge', 'snowglobe'],
    ['Best Performance', 'For a performance worthy of the Silver Bell stage', 'holly'],
    ['Best Dressed', 'For the sharpest outfit of Christmas Eve, 1947', 'wreath'],
  ];
  for (const [title, why, art] of AWARDS) {
    page('cream cert', `
      <div class="frame"></div>
      <span class="label">Murder at the North Pole · Certificate</span>
      ${av(art)}
      <h1>${esc(title)}</h1>
      <p class="type">This certifies that</p>
      <div class="line"></div>
      <p class="type">${esc(why)}</p>
      <div class="sign"><span>Date</span><span>Signed, the Host</span></div>`);
  }
  return out.join('\n');
}

/** Every private string in the story. None may appear in the kit. */
function privateStrings() {
  const s = [story.solution.how, story.solution.confession, story.solution.gotAway];
  for (const c of story.characters) {
    s.push(c.secret, c.bio, ...c.hide, ...c.knows.map((k) => k.text), ...c.clues[1], ...c.clues[2], ...c.clues[3]);
  }
  for (const r of [1, 2, 3]) s.push(story.narration.rounds[r]);
  return s.filter((x) => x && x.length > 12);
}

const SIZES = { letter: { css: 'Letter', w: '8.5in', h: '11in', pw: 'Letter' }, a4: { css: 'A4', w: '210mm', h: '297mm', pw: 'A4' } };
const want = process.argv.slice(2).map((a) => a.replace(/^--/, '')).filter((a) => a in SIZES);
const formats = want.length ? want : Object.keys(SIZES);

mkdirSync(OUT, { recursive: true });
const qrSvg = await QRCode.toString(UNLOCK_URL, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0E0D0C', light: '#EFE6D2' } });
const template = readFileSync(resolve(ROOT, 'kit/murder-mystery/kit.html'), 'utf8');
const body = pages(qrSvg);

// The privacy gate runs on the generated page before anything is rendered.
const leaks = privateStrings().filter((x) => body.includes(esc(x)) || body.includes(x));
if (/killer|confess/i.test(body)) leaks.push('the word killer/confess');
if (leaks.length) { console.error('Private story text reached the kit:\n' + leaks.map((l) => ' - ' + l.slice(0, 80)).join('\n')); process.exit(1); }

const browser = await chromium.launch();
try {
  for (const f of formats) {
    const z = SIZES[f];
    const html = template.replace('{{PAGE_SIZE}}', z.css).replace('{{PAGES}}', body)
      .replace(':root {', `:root { --pw: ${z.w}; --ph: ${z.h};`);
    // Written into kit/murder-mystery/ so the relative font URLs resolve.
    const tmp = resolve(ROOT, 'kit/murder-mystery/.render.html');
    writeFileSync(tmp, html);
    const page = await browser.newPage();
    await page.goto(pathToFileURL(tmp).href);
    await page.evaluate(() => document.fonts.ready);
    const text = await page.locator('body').innerText();
    for (const x of privateStrings()) if (text.includes(x)) throw new Error(`private text rendered: ${x.slice(0, 60)}`);
    const file = resolve(OUT, `murder-mystery-${f}.pdf`);
    await page.pdf({ path: file, format: z.pw, printBackground: true, preferCSSPageSize: true });
    await page.close();
    console.log(`kit: ${file}`);
  }
} finally {
  await browser.close();
}
