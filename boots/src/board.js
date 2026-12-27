// The button is the fourth official's board: a dot matrix that says what you get when you press it. Changing the word sweeps the lamps over, column by column.
const FONT = { S: ['01110', '10001', '10000', '01110', '00001', '10001', '01110'], O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'], L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'], E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'], U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'], P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'], R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'] };
const COLS = 41, ROWS = 13, PX = 12, W = COLS * PX + 20, H = ROWS * PX + 20;
const bits = word => { const g = new Uint8Array(COLS * ROWS), x0 = Math.floor((COLS - (word.length * 6 - 1)) / 2); [...word].forEach((c, k) => FONT[c].forEach((row, y) => [...row].forEach((b, x) => { if (b === '1') g[(y + 3) * COLS + x0 + k * 6 + x] = 1; }))); return g; };
export function makeBoard(button, calm) {
  const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = W; c.height = H; c.setAttribute('aria-hidden', 'true'); button.append(c);
  let now = bits('SOLES'), was = now, t0 = -1e9;
  function draw(t) {
    const front = calm ? 99 : (t - t0) / 420 * (COLS + 8); x.fillStyle = '#07090d'; x.fillRect(0, 0, W, H);
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(255,255,255,.07)'); g.addColorStop(.45, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (const lit of [0, 1]) { x.shadowColor = '#ffd98a'; x.shadowBlur = lit ? 11 : 0; for (let i = 0; i < COLS * ROWS; i++) { const cx = i % COLS, cy = i / COLS | 0, d = front - cx - cy * .3, edge = d > 0 && d < 3, on = edge || (d > 0 ? now : was)[i]; if (!!on !== !!lit) continue; x.fillStyle = on ? '#fff1cf' : '#1b2028'; x.beginPath(); x.arc(10 + (cx + .5) * PX, 10 + (cy + .5) * PX, on ? 4.5 : 3.6, 0, 7); x.fill(); } }
    x.shadowBlur = 0; if (front < COLS + 8) requestAnimationFrame(draw);
  }
  draw(performance.now()); return word => { was = now; now = bits(word); t0 = performance.now(); requestAnimationFrame(draw); };
}
