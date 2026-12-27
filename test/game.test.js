// Exercise the actual game loop and Three.js transforms without a GPU.
// Browser tests cover the DOM, shader compilation and rendered frames.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');
const read = (file) => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');

test('rider camera, queued turns, pause, elimination and rematch', () => {
  const noop = () => {};
  const gradient = () => ({ addColorStop: noop });
  const drawing = new Proxy(
    {
      createImageData: (w, h) => ({ data: new Uint8Array(w * h * 4) }),
      createRadialGradient: gradient,
      createLinearGradient: gradient,
    },
    { get: (object, key) => object[key] || noop },
  );
  const nodes = {},
    listeners = {},
    windowListeners = {},
    hits = [];
  function element(id) {
    return (nodes[id] ??= {
      children: [],
      dataset: {},
      style: { setProperty: noop },
      classList: { toggle: noop },
      getBoundingClientRect: () => ({ left: 0, right: 0, top: 0, bottom: 0 }),
      addEventListener: (event, listener) => (listeners[event] = listener),
      setAttribute(key, value) {
        this[key] = value;
      },
      focus: noop,
      before(node) {
        node.beforeId = id;
      },
      insertAdjacentHTML() {
        this.children.push(element(id + ' ' + this.children.length));
      },
      querySelector: (selector) => element(id + ' ' + selector),
      getContext: () => drawing,
      showModal() {
        this.open = true;
      },
      close() {
        this.open = false;
      },
    });
  }
  const html = read('index.html');
  const swatches = Array.from(html.matchAll(/data-color="(#[0-9a-f]{6})"/g), ([, color]) => {
    const button = element(color);
    button.dataset.color = color;
    return button;
  });
  const document = {
    createElement: element,
    querySelector: element,
    body: element('body'),
    querySelectorAll: (selector) =>
      selector === '#tags div'
        ? element('#tags').children
        : selector === '[data-color]'
          ? swatches
          : [],
    addEventListener: (event, listener) => (listeners[event] = listener),
  };
  element('#speed').value = html.match(/<option value="(\d+)" selected/)[1];
  assert.equal(element('#speed').value, '420');
  element('#dust').value = '1';
  element('#ruleset').value = 'standard';
  let position, fov, bank, pull, dustCount, scene3d;
  let rideCamera,
    draws = 0;
  let next,
    now = 0;
  const context = vm.createContext({
    console,
    document,
    window: {
      addEventListener: (event, callback) => (windowListeners[event] ??= []).push(callback),
      goatcounter: { count: (hit) => hits.push(hit.path) },
    },
    performance: { now: () => now },
    Image: class {
      naturalWidth = 2172;
      width = 2172;
      height = 724;
    },
    innerWidth: 1440,
    innerHeight: 900,
    devicePixelRatio: 1,
    requestAnimationFrame: (callback) => (next = callback),
  });
  const run = (source) => vm.runInContext(source, context);
  const load = (file) => run(read(file));
  // Load what the page loads, in the same order.
  const [three, ...scripts] = Array.from(
    html.matchAll(/<script src="([^"]+)"/g),
    ([, file]) => file,
  );
  load(three);
  context.THREE = {
    ...context.THREE,
    WebGLRenderer: class {
      shadowMap = {};
      setPixelRatio() {}
      setSize() {}
      setRenderTarget() {}
      render(scene, camera) {
        // The film passes draw a second, flat scene. Only inspect the world.
        if (!scene.getObjectByName('Sand')) return;
        scene.updateMatrixWorld();
        rideCamera = camera;
        draws++;
        scene3d = scene;
        position = camera.position.clone();
        fov = camera.fov;
        bank = camera.rotation.z;
        for (const side of [-1, 1]) {
          const grip = scene.getObjectByName('Grip ' + side);
          const hook = scene.getObjectByName('Hook ' + side);
          const line = scene.getObjectByName('Rein ' + side);
          const v = new context.THREE.Vector3();
          const from = line.localToWorld(v.clone().set(0, -0.5, 0));
          const to = line.localToWorld(v.clone().set(0, 0.5, 0));
          assert.ok(from.distanceTo(grip.getWorldPosition(v)) < 1e-6);
          assert.ok(to.distanceTo(hook.getWorldPosition(v)) < 1e-6);
          if (Math.abs(run('look')) > 0.0001) continue;
          const screen = grip.getWorldPosition(v).project(camera);
          const halfWidth = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
          assert.ok(
            side * screen.x > 0.38 * Math.min(1, 1.43 / halfWidth) && side * screen.x < 0.76,
          );
          assert.ok(screen.y > -0.8 && screen.y < -0.3);
        }
        pull =
          camera.getObjectByName('Grip 1').position.z -
          camera.getObjectByName('Grip -1').position.z;
        const dust = scene.getObjectByName('Sand wakes').geometry;
        dustCount = dust.instanceCount;
        assert.ok(dustCount <= dust.attributes.cloud.count);
        assert.ok(camera.matrixWorld.elements.every(Number.isFinite));
        scene.traverseVisible((o) => assert.ok(o.matrixWorld.elements.every(Number.isFinite)));
      }
    },
  };
  scripts.forEach(load);
  function frames(n, ms = 100) {
    while (n-- > 0) next((now += ms));
  }
  function key(code) {
    listeners.keydown({ code, preventDefault: noop });
  }
  frames(2);
  assert.equal(run('mode'), 'ready');
  assert.equal(element('#tags').children.length, 3);
  const surface = scene3d.getObjectByName('Riding surface');
  assert.equal(surface.material, scene3d.getObjectByName('Continuous body 0').material);
  const rivalSkin = scene3d.getObjectByName('Jaw 2').children[0].material;
  assert.equal(rivalSkin, scene3d.getObjectByName('Continuous body 2').material);
  const gold = surface.material.color.clone(),
    cyan = rivalSkin.color.clone();
  swatches[2].onclick();
  assert.equal(swatches[2]['aria-pressed'], 'true');
  frames(1);
  assert.ok(surface.material.color.equals(cyan));
  assert.ok(rivalSkin.color.equals(gold));
  element('#customColor').value = '#19dd31';
  element('#customColor').oninput();
  frames(1);
  assert.ok(surface.material.color.g > surface.material.color.r * 3);
  assert.ok(rivalSkin.color.equals(cyan));
  const settings = html.slice(
    html.indexOf('<div id="action">'),
    html.indexOf('<button id="start"'),
  );
  assert.match(settings, /<select id="speed">/);
  assert.match(settings, /<select id="dust">/);
  assert.ok(dustCount > 0);
  element('#dust').value = '0';
  frames(1);
  assert.equal(dustCount, 0);
  element('#dust').value = '1.6';
  frames(1);
  assert.ok(dustCount > 0);
  element('#speed').value = '600';
  element('#speed').onchange();
  assert.equal(run('tick()'), 600);
  element('#help').onclick();
  assert.equal(element('#settings').beforeId, '#confirm');
  element('#confirm').onclick();
  assert.equal(element('#settings').beforeId, '#start');
  assert.equal(run('tick()'), 600);
  assert.equal(element('#dust').value, '1.6');
  element('#speed').value = '420';
  element('#speed').onchange();
  const previewFov = fov;
  assert.deepEqual(hits, []);
  key('Space');
  frames(4);
  assert.equal(run('board.turn'), 0);
  assert.ok(fov > previewFov);
  frames(1, 20);
  assert.equal(run('board.turn'), 1);
  assert.ok(fov >= previewFov + 20);
  const first = position;
  frames(4);
  const nearEnd = position;
  assert.ok(dustCount > 0);
  // No dwell at the end of a straight. The last 20ms still cover 1/21 cell.
  assert.ok(Math.abs(first.z - nearEnd.z - 400 / 420) < 1e-6);
  key('KeyD');
  key('ArrowLeft');
  frames(1, 20);
  assert.ok(Math.abs(nearEnd.z - position.z - 20 / 420) < 1e-6);
  assert.equal(run('board.sandworms[0].dir'), 1);
  frames(1, 105);
  assert.ok(bank < 0);
  assert.ok(pull > 0.04);
  key('Escape');
  frames(10);
  assert.equal(run('mode'), 'paused');
  assert.equal(run('board.turn'), 2);
  const pausedTime = run('clock');
  swatches[0].onclick();
  element('#dust').value = '0';
  element('#dust').onchange();
  frames(1);
  assert.ok(surface.material.color.equals(gold));
  assert.equal(dustCount, 0);
  const beforeResize = position;
  for (const resize of windowListeners.resize) resize();
  frames(1);
  assert.notEqual(position, beforeResize);
  assert.ok(position.equals(beforeResize));
  assert.equal(run('clock'), pausedTime);
  element('#dust').value = '1';
  element('#dust').onchange();
  element('#speed').value = '280';
  element('#speed').onchange();
  assert.equal(run('elapsed'), 70);
  key('Space');
  frames(2);
  assert.equal(run('board.turn'), 2);
  frames(1, 10);
  assert.equal(run('board.turn'), 3);
  assert.equal(run('board.sandworms[0].dir'), 0);
  frames(120);
  assert.equal(run('mode'), 'over');
  assert.equal(element('#finalTurn').hidden, false);
  assert.match(element('#finalTurn figcaption').textContent, /eliminated/);
  key('Space');
  frames(2);
  // Pausing does not count as another ride, but a rematch does.
  assert.deepEqual(hits, ['play-standard', 'finished-standard', 'play-standard']);
  assert.equal(run('mode'), 'playing');
  assert.equal(run('board.turn'), 0);
  // One parallel head at the left, only the trailing body at the right.
  run(`
    board.sandworms[0].body=path([[5,5],[5,6],[5,7]]);
    board.sandworms[1].body=path([[4,5],[4,6],[4,7]]);
    board.sandworms[2].body=path([[6,3],[6,4],[6,5],[6,6]]);
    board.sandworms[3].body=path([[0,1],[0,2],[0,3]]);
    board.sandworms.forEach(s=>s.dir=0);
  `);
  run('board.turn=3');
  const before = draws;
  frames(1, 20);
  assert.equal(draws, before + 1);
  assert.ok(rideCamera.isPerspectiveCamera);
  assert.equal(surface.material.onBeforeCompile, context.THREE.Material.prototype.onBeforeCompile);
  assert.equal(surface.frustumCulled, true);
  function checkLanes(dir) {
    for (const sign of [-1, 1]) {
      const yaw = (dir * Math.PI) / 2;
      const point = new context.THREE.Vector3(
        sign * Math.cos(yaw),
        0.36,
        sign * Math.sin(yaw),
      ).project(rideCamera);
      assert.ok(sign * point.x > 0 && sign * point.x < 1 && Math.abs(point.y) < 1 && point.z < 1);
      const grip = scene3d.getObjectByName('Grip ' + sign);
      const hand = grip.getWorldPosition(new context.THREE.Vector3()).project(rideCamera);
      assert.ok(Math.hypot(point.x - hand.x, point.y - hand.y) > 0.16);
    }
  }
  checkLanes(0);
  const desktop = [context.innerWidth, context.innerHeight];
  for (const [width, height] of [
    [390, 844],
    [320, 568],
    [812, 375],
    [1024, 768],
    [1280, 720],
    [2560, 1080],
    desktop,
  ]) {
    context.innerWidth = width;
    context.innerHeight = height;
    for (const resize of windowListeners.resize) resize();
    for (const pace of [420 / 950, 1, 1.5]) {
      run(`render(board,board,.5,clock,false,${pace},0,0)`);
      checkLanes(0);
    }
  }
  for (const dir of [1, 2, 3]) {
    run(`(()=>{
      const state=Rules.create();
      state.turn=3;
      for(const s of state.sandworms){
        s.dir=${dir};
        const point=s.id===0?{x:5,y:5}:Rules.move({x:5,y:5},(s.dir+(s.id===1?3:1))%4);
        s.body=Array(3).fill(point);
      }
      state.sandworms[3].death='Out';
      render(state,state,.5,clock,false,1,0,0);
    })()`);
    checkLanes(dir);
  }
  // Midway through eating, a duplicate tail must not add a visible loop.
  const body = scene3d.getObjectByName('Continuous body 1');
  run(`{
    const next=Rules.step({...board,food:path([[4,4]])},[0,0,0,0]);
    render(next,board,.5,clock,false,1,0,0);
  }`);
  const fedCount = body.geometry.drawRange.count;
  run(`{
    const next=Rules.step({...board,food:[]},[0,0,0,0]);
    render(next,board,.5,clock,false,1,0,0);
  }`);
  assert.equal(body.geometry.drawRange.count, fedCount);
  listeners.webglcontextlost({ preventDefault: noop });
  key('Space');
  frames(6);
  assert.equal(run('mode'), 'paused');
  assert.equal(element('#graphicsError').hidden, false);
  listeners.webglcontextrestored();
  frames(1);
  assert.equal(element('#graphicsError').hidden, true);
  key('Space');
  // Force the last rival into the player's tail through the real UI loop.
  run(`
    board.food=[];
    board.sandworms[0].body=path([[4,4],[4,5],[4,6]]);
    board.sandworms[1].body=path([[3,5],[2,5],[1,5]]);
    board.sandworms[2].death=board.sandworms[3].death='Eliminated earlier';
    Rules.choose=()=>1;
  `);
  frames(1);
  assert.equal(element('h2').textContent, 'Victory');
  assert.match(element('#detail').innerHTML, /hit your tail and was eliminated/);
  assert.equal(run('board.sandworms[0].death'), undefined);

  // Each mode starts, draws and pauses through the real UI loop.
  run('Rules.choose=(b,s)=>s.dir');
  for (const [ruleset, riders] of [
    ['duels', 2],
    ['royale', 4],
    ['constrictor', 4],
    ['standard', 4],
  ]) {
    element('#ruleset').value = ruleset;
    element('#ruleset').onchange();
    key('Space');
    frames(3);
    assert.equal(run('mode'), 'playing');
    assert.equal(run('board.mode'), ruleset);
    assert.equal(run('board.sandworms.length'), riders);
    assert.equal(scene3d.getObjectByName('Continuous body 3').parent.visible, riders === 4);
    assert.equal(element('#roster').children[3].hidden, riders < 4);
    if (ruleset === 'royale') {
      run('board.storm=[2,10,0,10];board.turn=1;previous=board');
      frames(1);
      assert.equal(scene3d.getObjectByName('Storm 0').visible, true);
      assert.equal(scene3d.getObjectByName('Storm 1').visible, false);
    } else assert.equal(scene3d.getObjectByName('Storm 0').visible, false);
    key('Escape');
    assert.match(element('#detail').innerHTML, new RegExp(ruleset, 'i'));
    // Choosing another mode mid-ride must not change the match in progress.
    element('#ruleset').value = 'duels';
    element('#ruleset').onchange();
    assert.equal(run('board.mode'), ruleset);
    key('Space');
    run("board.sandworms.slice(1).forEach(s=>s.death='Out')");
    frames(8);
    assert.equal(run('mode'), 'over');
    assert.deepEqual(hits.slice(-2), ['play-' + ruleset, 'finished-' + ruleset]);
  }
  element('#ruleset').value = 'standard';
  element('#speed').value = '950';
  element('#speed').onchange();
  key('Space');
  listeners.pointermove({ pointerType: 'mouse', movementX: 240, clientX: 540 });
  frames(1);
  assert.ok(run('look') > 0.5);
  frames(7);
  assert.ok(Math.abs(run('look')) < 0.02);
  key('KeyQ');
  frames(2);
  assert.ok(run('look') < -0.9);
  listeners.keyup({ code: 'KeyQ' });
  assert.equal(run('board.sandworms[0].dir'), 0);
  assert.equal(run('queue.length'), 0);
  key('Escape');
  assert.equal(run('look'), 0);
  key('Space');
  frames(1);
  assert.equal(run('look'), 0);
});

test('the play counter loads only when the server supplies a site code', () => {
  const source = read('src/analytics.js');
  const slot = '{{env "GOATCOUNTER_CODE"}}';
  assert.equal(source.split(slot).length, 2);
  for (const [code, expected] of [
    [slot, []],
    ['', []],
    ['example', ['https://example.goatcounter.com/count']],
  ]) {
    const added = [];
    const context = vm.createContext({
      window: {},
      document: {
        createElement: () => ({ dataset: {} }),
        head: { append: (script) => added.push(script.dataset.goatcounter) },
      },
    });
    vm.runInContext(source.replace(slot, code), context);
    assert.deepEqual(added, expected);
    // A blocked or missing counter must never stop a ride.
    vm.runInContext("trackEvent('play-standard')", context);
  }
});

test('hide detail preserves the pigment, and long bodies resize and shrink safely', () => {
  let loaded;
  const context = vm.createContext({
    console,
    Image: class {
      set src(url) {
        assert.match(url, /^data:image\/jpeg;base64,\/9j/);
        loaded = this.onload;
      }
    },
  });
  for (const name of ['assets/three.js', 'assets/worm-hide.js', 'src/worms.js']) {
    vm.runInContext(read(name), context);
  }
  const T = context.THREE,
    colors = ['#ff6356', '#53e2e9'];
  let redraw = false;
  const skins = context.makeWormSkins(colors, () => (redraw = true));
  const material = skins.materials[1],
    before = material.color.clone();
  assert.equal(material.map, null);
  loaded();
  assert.ok(redraw && material.map && material.bumpMap);
  assert.notEqual(material.map, material.bumpMap);
  assert.equal(material.bumpMap, skins.materials[0].bumpMap);
  assert.equal(material.aoMap, material.bumpMap);
  const heights = material.bumpMap.image.data;
  assert.ok(heights.some((h) => h < 60) && heights.some((h) => h > 225));
  const surface = skins.ridingSurface();
  for (const attr of Object.values(surface.attributes))
    assert.ok(attr.array.every(Number.isFinite));
  assert.ok(before.equals(material.color) && before.g > before.r * 3);
  const parent = new T.Group(),
    bend = skins.makeBody(parent, 1);
  let shortCount;
  for (const length of [2, 18, 2]) {
    const points = Array.from(
      { length: length + 1 },
      (_, i) => new T.Vector3(i % 2, 0.23, Math.floor(i / 2)),
    );
    const curve = new T.CatmullRomCurve3(points);
    bend(curve, curve.getLength());
    const geo = parent.children[0].geometry;
    if (!shortCount) shortCount = geo.drawRange.count;
    assert.ok(geo.drawRange.count > 0 && geo.drawRange.count <= geo.index.count);
    if (length === 2) assert.equal(geo.drawRange.count, shortCount);
    else assert.ok(geo.drawRange.count > shortCount);
    for (const attr of Object.values(geo.attributes)) assert.ok(attr.array.every(Number.isFinite));
    for (let i = 0; i < geo.attributes.position.updateRanges[0].count / 3; i++) {
      const point = new T.Vector3().fromBufferAttribute(geo.attributes.position, i);
      assert.ok(geo.boundingSphere.containsPoint(point));
    }
  }
});

test('a sand wake lingers at the last position and dissipates after the worm leaves', () => {
  const context = vm.createContext({ console });
  for (const file of ['assets/three.js', 'src/dust.js']) vm.runInContext(read(file), context);
  const T = context.THREE,
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera();
  const update = context.makeDust(scene, camera, null);
  const worm = {
    id: 1,
    g: { visible: true },
    head: { position: new T.Vector3(0, 0, -5), rotation: { y: 0 } },
  };
  const trail = scene.getObjectByName('Sand wakes').geometry;
  const step = (time) => update([worm], time, time * 2, 0, 0, 1, false);
  step(0);
  step(0.1);
  assert.ok(trail.instanceCount > 0);
  worm.head.position.x = 5;
  step(0.2);
  step(0.25);
  const xs = Array.from({ length: trail.instanceCount }, (_, i) => trail.attributes.cloud.getX(i));
  assert.ok(xs.some((x) => x < 1) && xs.some((x) => x > 4));
  worm.g.visible = false;
  step(0.3);
  assert.ok(trail.instanceCount > 0);
  step(2);
  assert.equal(trail.instanceCount, 0);
});

test('nearby sand carries the rival colour and respects distance and dust settings', () => {
  const context = vm.createContext({ console });
  for (const file of ['assets/three.js', 'src/dust.js']) vm.runInContext(read(file), context);
  const T = context.THREE,
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera();
  const palette = ['#ffda83', '#ff6356'];
  const dust = context.makeDust(scene, camera, null, palette);
  const worm = {
    id: 1,
    g: { visible: true },
    head: { position: new T.Vector3(1, 0, -1), rotation: { y: 0 } },
  };
  const trail = scene.getObjectByName('Sand wakes').geometry,
    colors = trail.attributes.pigment;
  dust([worm], 0, 0, 0, 0, 1, false);
  assert.ok(trail.instanceCount > 0 && colors.getW(0) > 0 && colors.getX(0) > colors.getZ(0));
  palette[1] = '#53e2e9';
  dust([worm], 0.05, 0.1, 0, 0, 1, false);
  assert.ok(colors.getZ(0) > colors.getX(0));
  camera.position.z = 6;
  camera.updateMatrixWorld();
  dust([worm], 0.1, 0.2, 0, 0, 1, false);
  assert.equal(colors.getW(0), 0);
  dust([worm], 0.15, 0.3, 0, 0, 1, false, 0);
  assert.equal(trail.instanceCount, 0);
});

test('each nearby rival rumbles from its own side, and mute and pause silence it', () => {
  // Record the audio automation without opening an audio device.
  const param = () => ({
    value: 0,
    setTargetAtTime(value) {
      this.value = value;
    },
    cancelScheduledValues() {},
    setValueAtTime() {},
    exponentialRampToValueAtTime() {},
  });
  const gains = [],
    panners = [];
  const node = () => ({
    gain: param(),
    pan: param(),
    frequency: param(),
    Q: param(),
    connect: (target) => target,
    start() {},
    stop() {},
  });
  const keep = (list) => () => {
    const n = node();
    list.push(n);
    return n;
  };
  const context = vm.createContext({
    console,
    window: {
      AudioContext: class {
        currentTime = 1;
        sampleRate = 8;
        destination = {};
        createGain = keep(gains);
        createStereoPanner = keep(panners);
        createBufferSource = node;
        createBiquadFilter = node;
        createOscillator = node;
        createBuffer(channels, length) {
          return { getChannelData: () => new Float32Array(length) };
        }
        resume() {
          return Promise.resolve();
        }
      },
    },
  });
  vm.runInContext(read('src/sound.js'), context);
  const sound = context.makeSound(3);
  const body = (cells) => ({ body: cells.map(([x, y]) => ({ x, y })) });
  // One parallel head at the left, only a trailing body at the right.
  const board = {
    sandworms: [
      body([
        [5, 5],
        [5, 6],
        [5, 7],
      ]),
      body([
        [4, 5],
        [4, 6],
        [4, 7],
      ]),
      body([
        [6, 3],
        [6, 4],
        [6, 5],
        [6, 6],
      ]),
      body([
        [0, 1],
        [0, 2],
        [0, 3],
      ]),
    ],
  };
  sound.rumble(board, board, 0.5, 0);
  sound.update(true, 1);
  sound.unlock();
  const voices = panners.slice(1).map((p) => p.pan);
  // Each rival adds one voice gain, followed by a gain for each of its two tones.
  const levels = [0, 1, 2].map((i) => gains.at(-9 + i * 3).gain);
  sound.rumble(board, board, 0.5, 0);
  assert.ok(voices[0].value < -0.6 && voices[1].value > 0.4);
  assert.ok(levels[0].value > levels[1].value && levels[1].value > 0);
  assert.equal(levels[2].value, 0);
  sound.rumble(board, board, 0.5, Math.PI);
  assert.ok(voices[0].value > 0.6 && voices[1].value < -0.4);
  assert.equal(sound.toggleMute(), true);
  assert.equal(levels[0].value, 0);
  assert.equal(sound.toggleMute(), false);
  sound.rumble(board, board, 0.5, 0);
  assert.ok(levels[0].value > 0);
  sound.update(false, 1);
  assert.equal(levels[0].value, 0);
  sound.update(true, 1);
  board.sandworms[1].death = 'Out';
  sound.rumble(board, board, 0.5, 0);
  assert.equal(levels[0].value, 0);
});
