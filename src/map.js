// The two flat drawings on the HUD: the north-up arena map and the compass.
const INK = '#1d1209';

// The final map keeps the riders who fell this turn and crosses them out.
function drawMap(canvas, { board, previous, colors, final = false }) {
  const ctx = canvas.getContext('2d'),
    n = 48;
  ctx.fillStyle = '#2a1a0e';
  ctx.fillRect(0, 0, 528, 528);
  ctx.fillStyle = '#382415';
  for (let i = 0; i < 121; i += 2) ctx.fillRect((i % 11) * n, Math.floor(i / 11) * n, n, n);
  if (board.storm)
    for (let i = 0; i < 121; i++) {
      const x = i % 11,
        y = Math.floor(i / 11);
      if (!Rules.inStorm(board, { x, y })) continue;
      ctx.fillStyle = '#a8481c';
      ctx.fillRect(x * n, y * n, n, n);
      ctx.strokeStyle = '#e08a45';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x * n + 6, y * n + 30);
      ctx.lineTo(x * n + 30, y * n + 6);
      ctx.moveTo(x * n + 20, y * n + 42);
      ctx.lineTo(x * n + 42, y * n + 20);
      ctx.stroke();
    }
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  for (const p of board.food) {
    ctx.save();
    ctx.translate(p.x * n + 24, p.y * n + 24);
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(12, 0);
    ctx.lineTo(0, 18);
    ctx.lineTo(-12, 0);
    ctx.closePath();
    ctx.fillStyle = '#4da3ff';
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  for (const s of board.sandworms) {
    if (s.death && (!final || previous.sandworms[s.id].death)) continue;
    const p = s.body[0],
      x = p.x * n + 24,
      y = p.y * n + 24;
    ctx.save();
    ctx.strokeStyle = ctx.fillStyle = colors[s.id];
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.beginPath();
    for (const q of s.body) ctx.lineTo(q.x * n + 24, q.y * n + 24);
    // An ink stroke underneath leaves an outline around the colour.
    ctx.strokeStyle = INK;
    ctx.lineWidth = 36;
    ctx.stroke();
    ctx.strokeStyle = colors[s.id];
    ctx.lineWidth = 27;
    ctx.stroke();
    ctx.translate(x, y);
    ctx.rotate((s.dir * Math.PI) / 2);
    if (s.id) {
      ctx.beginPath();
      ctx.roundRect(-20, -20, 40, 40, 12);
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.fillStyle = INK;
      for (const sign of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(sign * 9, -7, 4.5, 0, 7);
        ctx.fill();
      }
    } else {
      ctx.lineWidth = 15;
      ctx.strokeStyle = INK;
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.lineTo(23, 22);
      ctx.lineTo(0, 13);
      ctx.lineTo(-23, 22);
      ctx.closePath();
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#f7ead0';
      ctx.stroke();
      ctx.fill();
    }
    ctx.restore();
  }
  if (final) {
    // Draw impacts last so a surviving body cannot cover a defeated head.
    for (const s of board.sandworms) {
      if (!s.death || previous.sandworms[s.id].death) continue;
      const clamp = (x) => Math.max(0, Math.min(10, x)) * n + 24;
      const x = clamp(s.body[0].x),
        y = clamp(s.body[0].y);
      ctx.beginPath();
      ctx.moveTo(x - 18, y - 18);
      ctx.lineTo(x + 18, y + 18);
      ctx.moveTo(x + 18, y - 18);
      ctx.lineTo(x - 18, y + 18);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 19;
      ctx.stroke();
      ctx.strokeStyle = '#f7ead0';
      ctx.lineWidth = 10;
      ctx.stroke();
    }
  }
}

function drawCompass(canvas, yaw) {
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, 680, 88);
  c.textAlign = 'center';
  for (let i = -12; i <= 12; i++) {
    const j = Math.round((yaw / Math.PI) * 24) + i;
    const x = 340 + 29 * (j - (yaw / Math.PI) * 24);
    c.globalAlpha = Math.min(1, Math.max(0, (340 - Math.abs(x - 340)) / 150));
    const wide = j % 6 ? 2 : 3,
      tall = j % 6 ? (j % 3 ? 10 : 16) : 22;
    c.fillStyle = '#fff3da';
    c.fillRect(x - wide / 2, 61, wide, tall);
    if (j % 6 === 0) {
      c.font = j % 12 ? '23px Marcellus, serif' : '35px Marcellus, serif';
      const point = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][(j / 6 + 16) % 8];
      c.fillText(point, x, 41);
    }
  }
}
