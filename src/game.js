'use strict';
const $ = (s) => document.querySelector(s);
const colors = ['#ffda83', '#ff6356', '#53e2e9', '#ce90ff'];
const roster = Rules.names();
const sound = makeSound(colors.length - 1);
const ruleset = $('#ruleset'),
  dialog = $('dialog'),
  speed = $('#speed'),
  dustLevel = $('#dust');
let mode = 'ready',
  board = Rules.create(roster, false),
  previous = board;
let elapsed = 0,
  clock = 0,
  queue = [],
  noticeUntil = 0,
  priorMode,
  modal,
  remaining;
let look = 0,
  mouseLook = 0,
  lastMotion = -1,
  lastMouseX;
const glanceKeys = new Set();
let redraw = true,
  graphicsLost = false;
function invalidate() {
  redraw = true;
}
const tick = () => Number(speed.value);
const pace = () => 420 / tick();

// A staged formation for the title screen only. Matches always start coiled.
const path = (points) => points.map(([x, y]) => ({ x, y }));
function arrangePreview() {
  const narrow = innerWidth / innerHeight < 1.22;
  if (board.mode === 'royale') board.storm = [2, 8, 0, 10];
  if (board.mode === 'duels') {
    board.sandworms[0].dir = 0;
    board.sandworms[1].dir = 2;
    board.sandworms[0].body = path([
      [5, 8],
      [5, 9],
      [4, 9],
    ]);
    board.sandworms[1].body = path([
      [5, 3],
      [5, 2],
      [6, 2],
    ]);
    board.food = path([
      [5, 6],
      [3, 6],
      [7, 4],
    ]);
    return;
  }
  board.sandworms.forEach((s, i) => (s.dir = i));
  board.sandworms[0].body = path([
    [5, 8],
    [5, 9],
    [4, 9],
  ]);
  board.sandworms[1].body = path(
    narrow
      ? [
          [4, 4],
          [3, 4],
          [3, 3],
        ]
      : [
          [3, 5],
          [2, 5],
          [2, 4],
        ],
  );
  board.sandworms[2].body = path([
    [5, 1],
    [5, 0],
    [6, 0],
  ]);
  board.sandworms[3].body = path(
    narrow
      ? [
          [6, 4],
          [7, 4],
          [7, 3],
        ]
      : [
          [7, 5],
          [8, 5],
          [8, 4],
        ],
  );
  board.food = path(
    narrow
      ? [
          [5, 6],
          [2, 6],
          [7, 2],
          [3, 2],
          [8, 6],
        ]
      : [
          [5, 6],
          [3, 6],
          [7, 3],
          [3, 2],
          [7, 6],
        ],
  );
  if (board.mode === 'constrictor') board.food = [];
}
arrangePreview();
window.addEventListener('resize', () => {
  if (mode === 'ready') {
    arrangePreview();
    radar();
  }
  invalidate();
});
for (const [i, c] of colors.entries()) {
  $('#roster').insertAdjacentHTML(
    'beforeend',
    '<div class="rider" style="--c:' +
      c +
      '"><svg><use href="#head"/></svg><span></span><b></b></div>',
  );
  if (i) $('#tags').insertAdjacentHTML('beforeend', '<div style="--c:' + c + '"></div>');
}
const worldCanvas = $('#world');
const render = makeScene(colors, invalidate);
if (!render) {
  graphicsLost = true;
  document.body.dataset.mode = 'unsupported';
  $('#graphicsError').hidden = false;
}
worldCanvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  graphicsLost = true;
  if (mode === 'playing') pause();
  if (dialog.open) $('#confirm').before($('#graphicsError'));
  $('#graphicsError').textContent =
    'Graphics interrupted. Waiting for the browser to restore WebGL…';
  $('#graphicsError').hidden = false;
});
worldCanvas.addEventListener('webglcontextrestored', () => {
  graphicsLost = false;
  $('#graphicsError').hidden = true;
  worldCanvas.before($('#graphicsError'));
  invalidate();
});
const presets = colors.slice();
const swatches = document.querySelectorAll('[data-color]');
const customColor = $('#customColor');
function chooseColor(hex) {
  // Keep rival colours distinct even when a custom shade is close to a preset.
  const rgb = new THREE.Color(hex);
  colors[0] = hex;
  for (let i = 1; i < colors.length; i++) {
    const diff = new THREE.Color(presets[i]);
    const close = Math.hypot(rgb.r - diff.r, rgb.g - diff.g, rgb.b - diff.b) < 0.24;
    colors[i] = close ? presets[0] : presets[i];
  }
  colors.forEach((color, i) => {
    $('#roster').children[i].style.setProperty('--c', color);
    if (i) $('#tags').children[i - 1].style.setProperty('--c', color);
  });
  swatches.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.color === hex)));
  customColor.classList.toggle('selected', !presets.includes(hex));
  if (customColor.value !== hex) customColor.value = hex;
  radar();
  if (mode === 'over') finalMap();
  invalidate();
}
function focusAction() {
  $(dialog.open ? '#confirm' : '#start').focus({ preventScroll: true });
}
swatches.forEach((b) => {
  b.style.setProperty('--swatch', b.dataset.color);
  b.onclick = () => {
    chooseColor(b.dataset.color);
    focusAction();
  };
});
customColor.oninput = () => chooseColor(customColor.value);
customColor.onchange = () => {
  chooseColor(customColor.value);
  focusAction();
};
if (customColor.value) chooseColor(customColor.value);

function radar() {
  drawMap($('#map canvas'), { board, previous, colors });
}
function finalMap() {
  drawMap($('#finalTurn canvas'), { board, previous, colors, final: true });
}
let compassYaw;
function compass(yaw) {
  if (yaw === compassYaw) return;
  compassYaw = yaw;
  drawCompass($('#compass canvas'), yaw);
}
function hud() {
  const s = board.sandworms[0];
  document.body.dataset.ruleset = board.mode;
  for (let i = 0; i < colors.length; i++)
    $('#roster').children[i].hidden = i >= board.sandworms.length;
  $('#health').textContent = s.health;
  $('#bar').style.width = s.health + '%';
  $('#bar').style.background = s.health < 20 ? '#ff5a3c' : '';
  $('#length').textContent = s.body.length;
  $('#food').textContent = s.eaten;
  $('#turn').textContent = String(board.turn).padStart(3, '0');
  $('#alive').textContent = Rules.live(board).length + ' alive';
  board.sandworms.forEach((worm, i) => {
    const el = $('#roster').children[i];
    el.querySelector('span').textContent = worm.name;
    el.querySelector('b').textContent = worm.death ? '×' : worm.body.length;
    el.classList.toggle('out', !!worm.death);
    if (i) $('#tags').children[i - 1].textContent = worm.name;
  });
  radar();
}
function message(text, duration = 1) {
  $('#notice').textContent = text;
  noticeUntil = clock + duration;
}
function setMode(m) {
  glanceKeys.clear();
  mouseLook = look = 0;
  lastMouseX = undefined;
  mode = m;
  document.body.dataset.mode = m;
  sound.update(mode === 'playing', pace());
}
function start() {
  if (graphicsLost) return;
  if (dialog.open) dialog.close();
  remaining = null;
  board = Rules.create(mode === 'ready' ? roster : Rules.names(), undefined, ruleset.value);
  previous = board;
  elapsed = 0;
  queue = [];
  last = performance.now();
  setMode('playing');
  sound.unlock();
  sound.note(55, 120, 0.62, 0.45, 'triangle');
  sound.note(165, 110, 0.61, 0.2, 'triangle', 0.12);
  hud();
  queued();
  message(modes[board.mode].goal, 1.4);
  trackEvent('play-' + board.mode);
}
function queued() {
  document
    .querySelectorAll('[data-turn]')
    .forEach((b) => b.classList.toggle('queued', queue[0] === Number(b.dataset.turn)));
}
function steer(d) {
  if (mode === 'ready') start();
  if (mode !== 'playing') return;
  if (queue.length < 2) queue.push(d);
  queued();
  sound.note(190, 120, 0.105, 0.14, 'triangle');
}
function tailHits() {
  return board.sandworms
    .filter((t) => t.hit?.id === 0 && !previous.sandworms[t.id].death)
    .map((t) => t.name + ' hit your ' + t.hit.part);
}
// Finish bot-only matches in small slices so the loss screen and replay
// button respond immediately, even during a lengthy duel.
function finishMatch() {
  const deadline = performance.now() + 4;
  do {
    remaining = Rules.step(
      remaining,
      remaining.sandworms.map((t) => (t.death ? t.dir : Rules.choose(remaining, t))),
    );
    const alive = Rules.live(remaining);
    if (alive.length <= 1) {
      $('#winner').textContent =
        (alive.length ? alive[0].name + ' won' : 'The remaining riders drew') +
        ' on turn ' +
        remaining.turn +
        '.';
      remaining = null;
      return;
    }
  } while (performance.now() < deadline);
}
function advance() {
  const s = board.sandworms[0];
  const moves = board.sandworms.map((t) =>
    t.death ? t.dir : t.id ? Rules.choose(board, t) : (s.dir + (queue.shift() || 0) + 4) % 4,
  );
  previous = board;
  board = Rules.step(board, moves);
  hud();
  queued();
  const me = board.sandworms[0],
    alive = Rules.live(board);
  if (me.death || alive.length <= 1) {
    const win = !me.death;
    const title = win ? 'Victory' : alive.length ? 'Eliminated' : 'Draw';
    const cause = win ? 'You are the last rider standing.' : me.death + '.';
    if (win)
      [220, 330, 440, 660].forEach((hz, i) => sound.note(hz, hz, 0.64, 0.4, 'triangle', i * 0.12));
    else sound.note(140, 31, 1.4, 0.9, 'triangle');
    let winner = '';
    if (alive.length > 1) {
      remaining = board;
      winner = '<p id="winner">Resolving the remaining turns…</p>';
    } else if (me.death && alive.length) winner = '<p>' + alive[0].name + ' won.</p>';
    const hits = tailHits()
      .map((hit) => '<p>' + hit + ' and was eliminated.</p>')
      .join('');
    finalMap();
    $('#finalTurn figcaption').textContent = 'Turn ' + board.turn + ' · × eliminated';
    setMode('over');
    trackEvent('finished-' + board.mode);
    show(
      'over',
      title,
      cause +
        hits +
        '<p>Length ' +
        me.body.length +
        (board.mode === 'constrictor' ? '' : ' &nbsp; · &nbsp; Food ' + me.eaten) +
        '</p>' +
        winner,
    );
    return;
  }
  if (me.dir !== s.dir) sound.gust((me.dir - s.dir + 4) % 4 === 1 ? 1 : -1, tick() / 1000);
  if (me.eaten > s.eaten) {
    message('Food! Health restored', 0.8);
    [440, 660, 880].forEach((hz, i) => sound.note(hz, hz * 1.02, 0.46, 0.24, 'sine', i * 0.08));
  } else {
    sound.note(80, 34, 0.32, 0.32, 'sine');
    const lost = board.sandworms.find((t) => t.death && !previous.sandworms[t.id].death);
    if (lost) {
      message(lost.name + ' eliminated', 1.2);
      sound.note(170, 46, 0.5, 0.3, 'triangle');
    }
  }
  if (board.storm) {
    const wait = Rules.stormEvery - (board.turn % Rules.stormEvery);
    if (wait === Rules.stormEvery) {
      const side = board.storm.findIndex((x, i) => x !== previous.storm[i]);
      message('The storm closes in from the ' + ['west', 'east', 'north', 'south'][side], 1.6);
      sound.note(90, 210, 0.9, 0.3, 'triangle');
    } else if (Rules.inStorm(board, me.body[0]) && me.eaten === s.eaten)
      message('In the sandstorm: health draining', 1);
    else if (wait === 3) message('Sandstorm moves in 3 turns', 1.2);
  }
  const hits = tailHits();
  if (hits.length) message(hits.join(' · '), 1.2);
  if (!Rules.inside(Rules.move(me.body[0], me.dir))) {
    message('Boundary ahead. Turn now!', tick() / 1000);
    sound.note(295, 205, 0.24, 0.22, 'triangle');
  }
}
// Before a ride the instructions follow the selected mode. During one they
// describe the match in progress.
const currentRules = () => (mode === 'ready' ? ruleset.value : board.mode);
function mute() {
  const muted = sound.toggleMute(),
    button = $('#audio');
  button.querySelector('use').setAttribute('href', muted ? '#mute' : '#sound');
  button.title = muted ? 'Enable sound (M)' : 'Mute sound (M)';
  button.setAttribute('aria-label', button.title);
}
function show(type, title, html) {
  priorMode = mode;
  modal = type;
  if (mode === 'playing') setMode('paused');
  $('#confirm').before($('#settings'));
  $('#finalTurn').hidden = type !== 'over';
  $('h2').textContent = title;
  $('#detail').innerHTML = html;
  $('#confirm').textContent =
    type === 'over' ? 'Ride again' : mode === 'ready' ? 'Got it' : 'Resume ride';
  $('#restart').hidden = mode !== 'paused';
  $('#restart').textContent = 'New ' + modes[ruleset.value].name + ' match';
  $('#close').hidden = type === 'over';
  dialog.showModal();
  $('#confirm').focus({ preventScroll: true });
}
function closePanel() {
  if (graphicsLost && mode !== 'ready') return;
  if (modal === 'over') return start();
  dialog.close();
  resume();
}
function resume() {
  last = performance.now();
  setMode(priorMode);
  if (mode === 'ready') $('#start').before($('#settings'));
}
// A second Escape can close a dialog without asking first. Bring the result
// back, since it holds the only way on, and treat the others as dismissed.
dialog.addEventListener('close', () => {
  if (dialog.open) return;
  if (mode === 'over' || (graphicsLost && mode === 'paused')) {
    dialog.showModal();
    focusAction();
  } else if (mode === 'paused' || (mode === 'ready' && dialog.contains($('#settings')))) resume();
});
function pause() {
  if (dialog.open) closePanel();
  else if (mode === 'playing') show('pause', 'Ride paused', instructions(currentRules()));
  else if (mode === 'ready') start();
}
function fullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else
    document.documentElement.requestFullscreen?.().catch(() => message('Fullscreen unavailable'));
}
$('#start').onclick = start;
$('#stop').onclick = pause;
$('#help').onclick = () => show('help', 'How to play', instructions(currentRules()));
$('#confirm').onclick = closePanel;
$('#restart').onclick = start;
$('#close').onclick = (e) => {
  e.preventDefault();
  closePanel();
};
dialog.oncancel = (e) => {
  e.preventDefault();
  if (modal !== 'over') closePanel();
};
$('#full').onclick = fullscreen;
$('#audio').onclick = mute;
if (!document.fullscreenEnabled) $('#full').hidden = true;
ruleset.onchange = () => {
  // Before a ride the scene previews the mode. During one, the current match
  // keeps its rules and the choice applies to the next.
  $('#restart').textContent = 'New ' + modes[ruleset.value].name + ' match';
  if (mode === 'ready') {
    board = Rules.create(roster, false, ruleset.value);
    arrangePreview();
    previous = board;
    hud();
    if (dialog.open) $('#detail').innerHTML = instructions(currentRules());
  }
  invalidate();
  focusAction();
};
let oldTick = tick();
speed.onchange = () => {
  elapsed *= tick() / oldTick;
  oldTick = tick();
  invalidate();
  focusAction();
};
dustLevel.onchange = () => {
  invalidate();
  focusAction();
};
document
  .querySelectorAll('[data-turn]')
  .forEach((b) => (b.onclick = () => steer(Number(b.dataset.turn))));
document.addEventListener('pointermove', (e) => {
  if (mode !== 'playing' || e.pointerType !== 'mouse' || dialog.open) return;
  const delta = lastMouseX === undefined ? e.movementX || 0 : e.clientX - lastMouseX;
  lastMouseX = e.clientX;
  if (!delta || e.target?.closest?.('button,nav')) return;
  mouseLook = Math.max(-1, Math.min(1, mouseLook + delta / Math.min(285, innerWidth * 0.31)));
  lastMotion = clock;
});
document.addEventListener('keyup', (e) => glanceKeys.delete(e.code));
function updateLook(dt) {
  if (clock - lastMotion > 0.18) mouseLook *= Math.exp(-dt / 105);
  const held = Number(glanceKeys.has('KeyE')) - Number(glanceKeys.has('KeyQ'));
  const target = ((held || mouseLook) * Math.PI) / 3;
  look += (target - look) * (1 - Math.exp(-dt / (held ? 62 : 78)));
  if (Math.abs(look) < 0.0005 && Math.abs(target) < 0.0005) look = 0;
}
document.addEventListener('keydown', (e) => {
  if (
    graphicsLost ||
    e.repeat ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey ||
    e.target === speed ||
    e.target === ruleset ||
    e.target === dustLevel ||
    e.target === customColor
  )
    return;
  if (e.code === 'KeyM') return mute();
  if (e.code === 'KeyF') return fullscreen();
  if (e.code === 'Space' || e.code === 'KeyP') {
    e.preventDefault();
    return pause();
  }
  if (dialog.open) return;
  if (mode === 'playing' && (e.code === 'KeyQ' || e.code === 'KeyE')) {
    glanceKeys.add(e.code);
    mouseLook = 0;
    return;
  }
  if (e.code === 'Escape' && mode === 'playing') {
    e.preventDefault();
    return pause();
  }
  if (['KeyA', 'ArrowLeft'].includes(e.code)) steer(-1);
  if (['KeyD', 'ArrowRight'].includes(e.code)) steer(1);
});
window.addEventListener('blur', () => {
  if (mode === 'playing') pause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'playing') pause();
});
let last = performance.now();
const timerBar = $('#timer div');
function frame(now) {
  requestAnimationFrame(frame);
  if (graphicsLost || (mode === 'ready' && !redraw && now - last < 32)) return;
  const dt = Math.max(0, Math.min(120, now - last));
  last = now;
  if (remaining) finishMatch();
  const running = !dialog.open;
  if (running) {
    clock += dt / 1000;
    if (mode === 'playing') {
      updateLook(dt);
      elapsed += dt;
      if (elapsed >= tick()) {
        elapsed -= tick();
        advance();
      }
      timerBar.style.transform = 'scaleX(' + (1 - elapsed / tick()) + ')';
    }
    if (noticeUntil && clock > noticeUntil) {
      $('#notice').textContent = '';
      noticeUntil = 0;
    }
  }
  // Settings, image loads and resizes can change the paused frame without
  // advancing either the turn timer or the animation clock.
  if (running || redraw) {
    redraw = false;
    const yaw = render(
      board,
      previous,
      elapsed / tick(),
      clock,
      mode === 'ready',
      pace(),
      queue[0] || 0,
      Number(dustLevel.value),
      look,
    );
    sound.rumble(board, previous, elapsed / tick(), yaw);
    compass(yaw);
  }
}
if (ruleset.value !== 'standard') ruleset.onchange();
hud();
// The compass is painted once per heading, so repaint when its font arrives.
document.fonts?.load('35px Marcellus').then(
  () => {
    compassYaw = undefined;
    invalidate();
  },
  () => {},
);
if (render) requestAnimationFrame(frame);
