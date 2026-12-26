// World-space wakes. Each puff leaves the worm, rolls out to the side,
// rises and disperses. Pausing the game also freezes the cloud clock.
function makeDust(scene, camera, noise, colors = []) {
  const T = THREE,
    capacity = 480;
  const geometry = new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(1, 1));
  const clouds = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const shape = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const pigment = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const palette = colors.map(() => new T.Color()),
    lastColors = [];
  geometry.setAttribute('pigment', pigment);
  geometry.setAttribute('cloud', clouds);
  geometry.setAttribute('shape', shape);
  const material = new T.ShaderMaterial({
    uniforms: { grain: { value: noise } },
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute vec4 cloud,shape,pigment;
      varying vec4 tint;
      varying vec2 point;
      varying vec4 puff;
      void main(){
        vec4 center=modelViewMatrix*vec4(cloud.xyz,1.);
        point=position.xy*2.;
        tint=pigment;
        puff=shape;
        // Fade out before a passing cloud could fill the whole view.
        puff.x*=smoothstep(.28,.91,length(center.xz));
        center.xy+=position.xy*cloud.w*vec2(1.15,1.);
        gl_Position=projectionMatrix*center;
      }`,
    fragmentShader: `
      uniform sampler2D grain;
      varying vec2 point;
      varying vec4 puff;
      varying vec4 tint;
      float n(vec2 p){return texture2D(grain,p/512.).r-.5;}
      void main(){
        float a=puff.y;
        vec2 p=mat2(cos(a),sin(a),-sin(a),cos(a))*point + puff.z;
        float eddy=n(p*3.)*.53+n(p*7.)*.31+n(p*16.)*.19+n(p*38.)*.11+n(p*88.)*.06;
        float depth=1.-length(point)+eddy;
        float alpha=smoothstep(.05,.95,depth)*puff.x*.78;
        float light=clamp(.47+point.y*.48+eddy*.68+puff.w,0.,1.);
        vec3 sand=mix(vec3(.60,.40,.235),vec3(1.,.83,.60),light);
        // Rider colours and sand are mixed in display space, then relit.
        vec3 color=mix(sand,tint.rgb,tint.a*(1.-.46*light));
        gl_FragColor=vec4(sRGBTransferEOTF(vec4(color,1.)).rgb*1.35,alpha);
      }`,
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Sand wakes';
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  scene.add(mesh);
  const pool = Array.from({ length: capacity }, () => ({ end: -1 }));
  const last = [],
    visible = [];
  let cursor = 0,
    lastClock = -1,
    lastDistance = -1,
    previewing = false,
    next = 0;
  function emit(x, z, yaw, time, id, turn, speed) {
    const player = id === 0;
    const dx = Math.sin(yaw),
      dz = -Math.cos(yaw);
    for (const sign of [-1, 1]) {
      const push = 1 + Math.max(0, -sign * turn) * 0.68;
      const front = player || Math.random() < 0.32;
      // Keep the rider's own spray low, beside the shell and out of the view ahead.
      const crest = player && Math.random() < 0.52;
      const width = player ? (crest ? 0.65 : 0.49) : 0.315;
      const lead = player ? (crest ? 0.82 : 0.65) : front ? 0.35 : -0.25 - Math.random() * 0.34;
      const spread = sign * width;
      const out = sign * (0.36 + Math.random() * 0.62) * push * speed;
      const c = pool[cursor++ % capacity];
      c.id = id;
      c.x = x + dx * lead - dz * spread;
      c.z = z + dz * lead + dx * spread;
      c.vx = -dz * out + 0.15;
      c.vz = dx * out;
      c.rise =
        (player ? (crest ? 1.15 : 0.8) : front ? 0.42 : 1.05) *
        (0.68 + Math.random() * 0.68) *
        Math.sqrt(push);
      c.size =
        (player ? (crest ? 0.55 : 0.5) : front ? 0.45 : 0.95) *
        (0.74 + Math.random() * 0.52) *
        Math.sqrt(push);
      c.seed = Math.random() * 101;
      c.spin = sign * (0.6 + Math.random());
      c.birth = time;
      c.life = (player ? 0.53 : front ? 0.68 : 1.32) * (0.8 + Math.random() * 0.39);
      c.end = time + c.life;
      c.alpha = player ? (crest ? 0.38 : 0.54) : front ? 0.58 : 0.46;
    }
  }
  return function update(worms, clock, distance, yaw, bank, pace, preview, level = 1) {
    mesh.visible = level > 0;
    if (!mesh.visible) {
      geometry.instanceCount = 0;
      lastClock = -1;
      return;
    }
    const reset = previewing !== preview || lastDistance > distance || lastClock < 0;
    if (reset) {
      pool.forEach((c) => (c.end = -1));
      next = preview ? clock - 0.9 : clock;
      last.length = 0;
    }
    // Fixed-time emission with interpolation keeps the trail continuous
    // across frame rates. Never reattach previously emitted dust to a turn.
    const interval = (preview ? 0.075 : 0.042 / Math.max(0.76, pace)) / Math.sqrt(level);
    while (next <= clock) {
      const f = reset || clock === lastClock ? 1 : (next - lastClock) / (clock - lastClock);
      for (const w of worms) {
        if (!w.g.visible || (!w.id && preview)) continue;
        const p = w.head.position,
          q = last[w.id] || p;
        const heading = w.id ? Math.PI - w.head.rotation.y : yaw;
        emit(
          q.x + (p.x - q.x) * f,
          q.z + (p.z - q.z) * f,
          heading,
          next,
          w.id,
          w.id ? 0 : bank,
          preview ? 0.55 : pace,
        );
      }
      next += interval;
    }
    for (const w of worms) {
      last[w.id] ??= new T.Vector3();
      last[w.id].copy(w.head.position);
    }
    lastClock = clock;
    lastDistance = distance;
    previewing = preview;
    visible.length = 0;
    for (let i = 1; i < colors.length; i++) {
      if (colors[i] === lastColors[i]) continue;
      palette[i].set(colors[i]).convertLinearToSRGB();
      lastColors[i] = colors[i];
    }
    const view = camera.matrixWorldInverse.elements;
    for (const c of pool) {
      if (c.end <= clock) continue;
      const age = clock - c.birth,
        f = age / c.life;
      const drift = age * (1 - 0.5 * f);
      c.px = c.x + c.vx * drift;
      c.pz = c.z + c.vz * drift;
      c.py = 0.06 + c.rise * drift;
      c.depth = view[2] * c.px + view[6] * c.py + view[10] * c.pz + view[14];
      if (c.depth > c.size * 0.5) continue;
      c.radius = c.size * (0.42 + 1.22 * Math.sqrt(f));
      c.opacity = c.alpha * Math.min(1, age * 22) * (1 - f * f) * level;
      visible.push(c);
    }
    visible.sort((a, b) => a.depth - b.depth);
    visible.forEach((c, i) => {
      clouds.setXYZW(i, c.px, c.py, c.pz, c.radius);
      shape.setXYZW(i, c.opacity, c.seed + c.spin * (clock - c.birth), c.seed, c.py * 0.24);
      const tint = palette[c.id];
      if (tint && c.id && !preview) {
        const d = Math.hypot(c.px - camera.position.x, c.pz - camera.position.z);
        pigment.setXYZW(i, tint.r, tint.g, tint.b, 0.39 * Math.max(0, Math.min(1, (4 - d) / 2.4)));
      } else pigment.setXYZW(i, 0, 0, 0, 0);
    });
    geometry.instanceCount = visible.length;
    clouds.needsUpdate = shape.needsUpdate = pigment.needsUpdate = true;
  };
}
