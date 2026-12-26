function makeScene(colors, invalidate = () => {}) {
  const T = THREE,
    V = T.Vector3,
    pi = Math.PI;
  const world = document.querySelector('#world');
  let renderer;
  try {
    renderer = new T.WebGLRenderer({
      canvas: world,
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: 'high-performance',
    });
  } catch (error) {
    console.error('WebGL renderer unavailable', error);
    return null;
  }
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(62, 1, 0.018, 400);
  const ridingFrame = new T.Quaternion(),
    heading = new T.Quaternion(),
    straight = new T.Euler();
  scene.add(camera);
  // The film buffer does the antialiasing and depth testing. The canvas only
  // ever receives the finished print.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const film = makeFilm(renderer);
  // One low sun. Open sky fills the shadows blue, and sand bounces warm.
  const sun = new T.DirectionalLight(0xffdfb0, 4.3);
  sun.position.set(...SUN_AT);
  sun.castShadow = true;
  sun.shadow.mapSize.set(3072, 3072);
  Object.assign(sun.shadow.camera, {
    left: -8.5,
    right: 8.5,
    top: 6.5,
    bottom: -6.5,
    near: 0.5,
    far: 24,
  });
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 2.2;
  scene.add(new T.HemisphereLight(0x9fc0f0, 0xd08a4c, 1.55), sun);
  scene.fog = new T.FogExp2(0xdac9b4, 0.012);
  function put(parent, geometry, material, x = 0, y = 0, z = 0) {
    const obj = new T.Mesh(geometry, material);
    obj.position.set(x, y, z);
    parent.add(obj);
    return obj;
  }
  function group(parent) {
    const g = new T.Group();
    parent.add(g);
    return g;
  }
  let baseFov, rideFov, rideLag, hudBounds;
  function resize() {
    const w = Math.max(1, innerWidth),
      h = Math.max(1, innerHeight);
    const ratio = Math.min(devicePixelRatio, 1.6, Math.sqrt(2600000 / (w * h)));
    renderer.setPixelRatio(ratio);
    film.resize(w, h, ratio);
    renderer.setSize(w, h, false);
    hudBounds = null;
    camera.aspect = w / h;
    baseFov = camera.fov = Math.max(
      65,
      Math.min(90, (2 * Math.atan(0.85 / camera.aspect) * 180) / pi),
    );
    // Keep adjacent lanes in the main view. On narrow screens increase
    // the eye distance instead of using an extreme vertical field of view.
    rideFov = baseFov + 15 + 5 * Math.max(0, 1.25 - camera.aspect);
    const halfWidth = camera.aspect * Math.tan(((rideFov + 2) * pi) / 360);
    rideLag = Math.max(0.91, Math.min(1.5, 1.12 / halfWidth - 0.08));
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  const noise = canvasTexture(512, (c, n) => {
    const pixels = c.createImageData(n, n);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const v = Math.random() * 255;
      pixels.data.set([v, v, v, 255], i);
    }
    c.putImageData(pixels, 0, 0);
  });
  noise.wrapS = noise.wrapT = T.RepeatWrapping;
  const tracks = colors.map(() => new T.Vector4(0, 0, 0, 0));
  const drift = makeSky(scene),
    blow = makeSand(scene, noise, tracks);
  const rage = makeStorm(scene, noise);
  const airborne = makeAirborneSand(scene, camera),
    flutter = makeFence(scene),
    showFood = makeCrystals(scene);

  const rider = group(scene);
  const skins = makeWormSkins(colors, invalidate);
  const hide = skins.materials[0];
  const back = put(rider, skins.ridingSurface(), hide, 0, 0.06, 0.08);
  back.name = 'Riding surface';
  back.scale.set(0.62, 0.53, 1.32);
  back.castShadow = true;
  const brace = makeHarness(camera, rider, noise);
  const dust = makeDust(scene, camera, noise, colors);

  const worms = colors.map((_, id) => {
    const g = group(scene),
      head = group(g);
    head.name = 'Jaw ' + id;
    skins.addHead(head, id);
    const curve = new T.CatmullRomCurve3();
    return { g, head, id, curve, pool: [], bend: skins.makeBody(g, id) };
  });
  const dir = new V();
  function animateWorm(s, old, t, clock, preview) {
    const w = worms[s.id],
      { head, curve, pool } = w;
    w.g.visible = !s.death;
    tracks[s.id].set(0, 0, 0, 0);
    if (s.death) return;
    const points = curve.points;
    points.length = 0;
    for (let i = 0; i < s.body.length; i++) {
      // Both copies of a newly stacked tail travel together. Starting
      // one at the destination folds the tube back on itself mid-step.
      const p = s.body[i],
        q = old.body[i] || old.body.at(-1);
      const pos = (pool[i] ??= new V());
      pos.set(
        q.x + (p.x - q.x) * t - 5,
        0.135 + 0.095 * Math.sin(i * 2 - clock * 2 + s.id),
        q.y + (p.y - q.y) * t - 5,
      );
      if (i === 0) pos.y = 0.36 + 0.05 * Math.sin(clock * 3 + s.id);
      if (!points.length || Math.hypot(pos.x - points.at(-1).x, pos.z - points.at(-1).z) > 0.02)
        points.push(pos);
    }
    const start = points[0];
    head.visible = !!s.id;
    head.position.copy(start);
    const turn = angleBetween(old.dir, s.dir);
    head.rotation.order = 'YXZ';
    head.rotation.y =
      pi - ((old.dir + turn * t) * pi) / 2 + (preview ? [0, -0.86, 0, 0.88][s.id] : 0);
    head.rotation.x = -0.24 + 0.045 * Math.cos(clock * 1.9);
    if (!preview)
      tracks[s.id].set(start.x, start.z, Math.sin(head.rotation.y), Math.cos(head.rotation.y));
    dir.set(0, 0, -0.23).applyQuaternion(head.quaternion);
    w.neck ??= new V();
    w.tail ??= new V();
    // Ease the coiled tail out of the ground as the first cell opens up.
    // A tiny first segment would double back through the jaw.
    if (points.length <= 2) {
      const tail = points[1];
      const gap = tail ? Math.hypot(start.x - tail.x, start.z - tail.z) : 0;
      if (gap < 0.75) {
        w.tail.copy(start).addScaledVector(dir, 1.85).setY(-0.12);
        if (tail) w.tail.lerp(tail, gap / 0.75);
        points[1] = w.tail;
      }
    }
    points.splice(1, 0, w.neck.copy(start).add(dir));
    // Sample by length, with precision proportional to the number of bends.
    curve.arcLengthDivisions = Math.max(16, points.length * 8);
    curve.updateArcLengths();
    const length = curve.getLength();
    w.bend(curve, length);
  }
  function angleBetween(a, b) {
    return ((b - a + 6) % 4) - 2;
  }
  const tags = Array.from(document.querySelectorAll('#tags div'));
  // Reserve room for the radar and rider list, and combine overlapping
  // projections by showing the nearer opponent's label.
  const radar = document.querySelector('#map'),
    roster = document.querySelector('#roster');
  const labels = tags.map((tag, i) => ({ tag, v: new V(), worm: worms[i + 1] }));
  let riders;
  function placeTags(state) {
    // The rider list is shorter in a duel.
    if (riders !== state.sandworms.length) {
      riders = state.sandworms.length;
      hudBounds = null;
    }
    hudBounds ??= [radar.getBoundingClientRect(), roster.getBoundingClientRect()];
    const placed = hudBounds.slice();
    for (const { v, worm } of labels) {
      v.copy(worm.head.position);
      v.y += 0.61;
      v.project(camera);
    }
    labels.sort((a, b) => a.v.z - b.v.z);
    for (const { tag, v, worm } of labels) {
      let x = ((v.x + 1) * innerWidth) / 2;
      const y = ((1 - v.y) * innerHeight) / 2;
      const half = innerWidth < 710 ? 44 : 62;
      if (
        y - 29 < placed[0].bottom &&
        x > placed[0].left - half - 5 &&
        x < placed[0].left - half + 35
      )
        x = placed[0].left - half - 5;
      const rect = { left: x - half, right: x + half, top: y - 29, bottom: y + 9 };
      const hidden =
        !state.sandworms[worm.id] ||
        !!state.sandworms[worm.id].death ||
        v.z >= 1 ||
        v.z < 0 ||
        rect.left < 0 ||
        rect.right > innerWidth ||
        rect.top < 0 ||
        placed.some(
          (p) =>
            rect.left < p.right &&
            rect.right > p.left &&
            rect.top < p.bottom &&
            rect.bottom > p.top,
        );
      if (tag.hidden !== hidden) tag.hidden = hidden;
      if (!hidden) {
        tag.style.transform =
          'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px) translate(-50%,-100%)';
        placed.push(rect);
      }
    }
  }
  function render(state, prev, t, clock, preview, pace, queued, dustLevel = 1, look = 0) {
    drift(clock);
    blow(clock, rage(state, clock));
    flutter(clock);
    const s = state.sandworms[0],
      old = prev.sandworms[0],
      p = s.body[0],
      q = old.body[0];
    const turn = angleBetween(old.dir, s.dir);
    const spin = Math.min(1, t * 1.6),
      eased = spin * spin * (3 - 2 * spin);
    const yaw = ((old.dir + turn * eased) * pi) / 2;
    const distance = state.turn + t;
    const launch = preview ? 0 : Math.min(1, distance);
    const rush = pace * launch;
    const bank = turn * Math.sin(spin * pi);
    // Widen the riding view while preserving the opening composition.
    const fov = baseFov + (rideFov + 5 * pace - baseFov) * launch + Math.abs(bank) * 1.8;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const pitch =
      0.18 + 0.068 * launch + 0.003 * Math.cos(clock * 2) + rush * 0.004 * Math.sin(distance * 5);
    const roll = -bank * (0.042 + 0.036 * pace);
    const dx = Math.sin(yaw),
      dz = -Math.cos(yaw);
    const x = q.x + (p.x - q.x) * t - 5,
      z = q.y + (p.y - q.y) * t - 5;
    const bob =
      Math.sin(clock * 2.7) * 0.009 +
      rush * (0.012 * Math.sin(distance * 4) + 0.003 * Math.sin(distance * 19));
    // Launch from behind the saddle while the first move is being chosen.
    const surge = Math.sin(distance * 2.35) * launch;
    const lag = preview ? 0.67 : 1.18 + (rideLag - 1.18) * launch + 0.09 * Math.abs(bank);
    camera.position.set(x - lag * dx, 1.07 + bob + 0.028 * surge, z - lag * dz);
    // The rider leans out as the carapace rolls into the turn.
    camera.position.x += dz * bank * 0.072;
    camera.position.z -= dx * bank * 0.072;
    const gaze = yaw + look;
    camera.rotation.set(-pitch, -gaze, roll, 'YXZ');
    camera.updateMatrixWorld();
    ridingFrame
      .copy(camera.quaternion)
      .invert()
      .multiply(heading.setFromEuler(straight.set(-pitch, -yaw, roll, 'YXZ')));
    // Keep the hooks and back within reach as the eye moves rearward.
    const offset = preview ? 0 : lag - 0.66;
    rider.position.set(x - offset * dx, 0.038 + bob * 0.48 + 0.044 * surge, z - offset * dz);
    rider.rotation.set(
      -0.043 - 0.069 * surge,
      pi - yaw,
      0.012 * Math.sin(clock * 1.7) - roll * 1.85,
      'YXZ',
    );
    brace(clock, distance, bank, rush, queued, preview, ridingFrame);
    airborne(clock, { distance, pace, bank, yaw, preview, level: dustLevel });
    showFood(t < 0.65 ? prev.food : state.food, clock);
    skins.tint();
    for (const w of worms.slice(state.sandworms.length)) {
      w.g.visible = false;
      tracks[w.id].set(0, 0, 0, 0);
    }
    for (const s of state.sandworms) animateWorm(s, prev.sandworms[s.id], t, clock, preview);
    dust(worms, clock, distance, yaw, bank, pace, preview, dustLevel);
    placeTags(state);
    film.draw(scene, camera, clock);
    return gaze;
  }
  return render;
}
