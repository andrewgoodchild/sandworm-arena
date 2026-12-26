// Everything standing on or blowing over the arena apart from the worms.
function canvasTexture(size, fn) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  fn(c.getContext('2d'), size);
  return new THREE.CanvasTexture(c);
}

function makeAirborneSand(scene, camera) {
  const T = THREE,
    pi = Math.PI;
  // Suspended flecks of sand catch the light as they blow across the board.
  const motesGeo = new T.BufferGeometry(),
    grains = new Float32Array(480 * 3);
  for (let i = 0; i < grains.length; i += 3) {
    grains[i] = Math.random() * 20 - 10;
    grains[i + 1] = Math.random() ** 2 * 1.5;
    grains[i + 2] = Math.random() * 18 - 9;
  }
  motesGeo.setAttribute('position', new T.BufferAttribute(grains, 3));
  const motes = new T.Points(
    motesGeo,
    new T.PointsMaterial({
      map: canvasTexture(32, (c) => {
        const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
        g.addColorStop(0, '#fff');
        g.addColorStop(1, '#ffffff00');
        c.fillStyle = g;
        c.fillRect(0, 0, 32, 32);
      }),
      color: 0xffe2b4,
      size: 0.014,
      transparent: true,
      depthWrite: false,
      opacity: 0.54,
    }),
  );
  scene.add(motes);

  // Near-field sand streams past the saddle. Projecting short 3D trails
  // makes them accelerate toward the edges without obscuring distant riders.
  const trails = new T.BufferGeometry();
  const seeds = Array.from({ length: 190 }, () => ({
    side: (Math.random() < 0.5 ? -1 : 1) * (0.28 + Math.random() * 1.65),
    height: Math.random() ** 2 * 1.32,
    phase: Math.random(),
    drift: 0.8 + Math.random() * 0.6,
  }));
  const ends = new T.BufferAttribute(new Float32Array(seeds.length * 6), 3);
  const glow = new T.BufferAttribute(new Float32Array(seeds.length * 6), 3);
  trails.setAttribute('position', ends);
  trails.setAttribute('color', glow);
  const spray = new T.LineSegments(
    trails,
    new T.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  spray.frustumCulled = false;
  scene.add(spray);
  function sandRush(distance, pace, bank, yaw) {
    spray.position.copy(camera.position);
    spray.rotation.y = -yaw;
    for (let i = 0; i < seeds.length; i++) {
      const { side, height, phase, drift } = seeds[i];
      const u = (phase + distance * drift * 0.57) % 1;
      const z = -4.2 + u * 4,
        x = side + bank * u * 0.32;
      const y = height - 0.89 + Math.sin(u * pi) * 0.065;
      const light = 0.34 * Math.sin(pi * u) * Math.min(1.25, pace);
      ends.setXYZ(2 * i, x, y, z);
      ends.setXYZ(2 * i + 1, x - bank * 0.02, y - 0.004, z - 0.105 * drift * pace);
      glow.setXYZ(2 * i, light, light * 0.78, light * 0.49);
    }
    ends.needsUpdate = glow.needsUpdate = true;
  }
  return function update(clock, { distance, pace, bank, yaw, preview, level }) {
    motes.visible = level > 0;
    spray.visible = !preview && level > 0;
    if (!level) return;
    motes.material.opacity = 0.54 * level;
    for (let i = 0; i < grains.length; i += 3) {
      const origin = ((i * 1.618) % 1) * 20;
      grains[i] = ((origin + clock * (0.35 + grains[i + 1] * 0.5)) % 20) - 10;
    }
    motesGeo.attributes.position.needsUpdate = true;
    spray.material.opacity = Math.min(1, level);
    if (spray.visible) sandRush(distance, pace, bank, yaw);
  };
}

function makeFence(scene) {
  const T = THREE,
    pi = Math.PI;
  // Crimson windbreaks strung between tent poles mark the lethal board edges.
  const mat = (color, props) => new T.MeshStandardMaterial({ color, ...props });
  const timber = mat(0x4a2c17, { roughness: 0.9 }),
    gilt = mat(0xd9a441, { roughness: 0.35, metalness: 0.3 });
  const cloth = mat(0xa80f12, { roughness: 0.88, side: T.DoubleSide, emissive: 0x3a0304 });
  const post = new T.CylinderGeometry(0.013, 0.02, 0.66, 8),
    knob = new T.SphereGeometry(0.024, 10, 8);
  const posts = new T.InstancedMesh(post, timber, 44),
    knobs = new T.InstancedMesh(knob, gilt, 44);
  const pennant = new T.PlaneGeometry(0.3, 0.13, 10, 2);
  {
    const p = pennant.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / 0.3 + 0.5;
      p.setXYZ(i, u * 0.3, p.getY(i) * (1 - 0.86 * u) - u * u * 0.035, 0.026 * Math.sin(u * 7) * u);
    }
    pennant.computeVertexNormals();
  }
  const pennants = new T.InstancedMesh(pennant, cloth, 44);
  pennants.frustumCulled = false;
  posts.castShadow = pennants.castShadow = true;
  const stamp = new T.Object3D();
  // Each length of cloth sags from its poles and bellies out in the wind.
  const screen = new T.PlaneGeometry(11, 0.25, 176, 6);
  {
    const p = screen.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        v = p.getY(i) / 0.25 + 0.5,
        u = x + 5.5,
        span = Math.sin((u % 1) * pi);
      p.setY(i, v * (0.27 - 0.045 * span) + 0.004);
      p.setZ(
        i,
        0.035 * span * Math.sin(v * pi) * (1 + 0.5 * Math.sin(u * 2.7)) +
          0.007 * Math.sin(u * 23 + v * 3) * v,
      );
    }
    screen.computeVertexNormals();
  }
  const mounts = [];
  for (let a = 0; a < 4; a++) {
    const wall = new T.Group();
    scene.add(wall);
    wall.rotation.y = (a * pi) / 2;
    for (let i = 0; i < 11; i++) {
      const n = a * 11 + i;
      stamp.position.set(i - 5.5, 0, 5.5).applyQuaternion(wall.quaternion);
      mounts.push(stamp.position.clone().setY(0.575));
      stamp.position.y = 0.33;
      stamp.updateMatrix();
      posts.setMatrixAt(n, stamp.matrix);
      stamp.position.y = 0.67;
      stamp.updateMatrix();
      knobs.setMatrixAt(n, stamp.matrix);
    }
    const curtain = new T.Mesh(screen, cloth);
    curtain.position.z = 5.5;
    wall.add(curtain);
    curtain.castShadow = curtain.receiveShadow = true;
  }
  scene.add(posts, knobs, pennants);
  return function flutter(clock) {
    for (let i = 0; i < mounts.length; i++) {
      stamp.position.copy(mounts[i]);
      stamp.scale.setScalar(1);
      stamp.rotation.set(
        0,
        0.35 + 0.28 * Math.sin(clock * 3.1 + i * 1.7) + 0.12 * Math.sin(clock * 8.3 + i),
        0.07 * Math.sin(clock * 5 + i * 2.3),
      );
      stamp.updateMatrix();
      pennants.setMatrixAt(i, stamp.matrix);
    }
    pennants.instanceMatrix.needsUpdate = true;
  };
}

function makeCrystals(scene) {
  const T = THREE,
    pi = Math.PI,
    stamp = new T.Object3D();
  // Cobalt glass: the one cold colour on the ground.
  function shardGeometry() {
    const solid = new T.CylinderGeometry(0.044, 0.07, 1, 5, 2);
    // Separate the faces so each facet takes a single tone.
    const geo = solid.toNonIndexed();
    const pos = geo.attributes.position,
      cols = [];
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y > 0.49) pos.setXYZ(i, 0.012, 0.5, 0);
      const tint = new T.Color(y > 0.4 ? 0xd6f4ff : y < -0.4 ? 0x0b2a66 : 0x3c86d8);
      cols.push(tint.r, tint.g, tint.b);
    }
    geo.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    return geo;
  }
  const crystal = new T.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.16,
    emissive: 0x0b3f9c,
    emissiveIntensity: 0.5,
  });
  const twinkle = new T.MeshBasicMaterial({
    color: 0xeafcff,
    transparent: true,
    depthWrite: false,
  });
  const shard = shardGeometry();
  const sparkGeo = new T.OctahedronGeometry(0.009),
    crystals = [];
  function makeCrystal() {
    const g = new T.Group();
    scene.add(g);
    const pile = new T.InstancedMesh(shard, crystal, 7);
    g.add(pile);
    pile.castShadow = true;
    pile.scale.y = 1.32;
    for (let i = 0; i < 7; i++) {
      const a = i * 2.4,
        h = i ? 0.17 + (0.17 * (i % 3)) / 2 : 0.48;
      stamp.rotation.set(i ? 0.45 + i * 0.08 : 0.06, a, 0, 'YXZ');
      stamp.position.set(i ? Math.sin(a) * 0.095 : 0, h * 0.36, i ? Math.cos(a) * 0.095 : 0);
      stamp.scale.set(1, h, 1);
      stamp.updateMatrix();
      pile.setMatrixAt(i, stamp.matrix);
    }
    const flecks = new T.InstancedMesh(sparkGeo, twinkle, 14);
    flecks.boundingSphere = new T.Sphere(new T.Vector3(0, 0.36, 0), 0.5);
    flecks.instanceMatrix.setUsage(T.DynamicDrawUsage);
    g.add(flecks);
    return { g, pile, flecks };
  }
  return function update(food, clock) {
    while (crystals.length < food.length) crystals.push(makeCrystal());
    crystals.forEach(({ g, pile, flecks }, i) => {
      const f = food[i];
      g.visible = !!f;
      if (!f) return;
      g.position.set(f.x - 5, 0.006, f.y - 5);
      pile.rotation.y = clock * 0.28 + i;
      for (let k = 0; k < flecks.count; k++) {
        const u = (clock * 0.55 + k * 0.77) % 1;
        const size = Math.sin(pi * u) * 1.24;
        stamp.matrix.makeScale(size, size, size);
        stamp.matrix.setPosition(
          Math.sin(k * 42 + u) * 0.21,
          0.05 + u * 0.63,
          Math.cos(k * 56 + u) * 0.21,
        );
        flecks.setMatrixAt(k, stamp.matrix);
      }
      flecks.instanceMatrix.needsUpdate = true;
    });
  };
}
