// One repeating patch of hide. The distance between the two closest
// plate centres gives each scute a broad crown and a narrow bevel.
// Wrap the centres on both axes so the relief meets across the seam.
function makeScutes(T) {
  const { sin, cos, imul, floor, sqrt, min, max, round } = Math;
  const size = 512,
    cells = 16,
    tau = 2 * Math.PI;
  const pixels = new Uint8Array(size * size);
  let seed = 4817;
  function random() {
    seed = (imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  }
  const centers = Array.from({ length: cells * cells }, (_, i) => ({
    x: 0.5 + (random() - 0.5) * 0.56 + ((floor(i / cells) % 2) - 0.5) * 0.41,
    y: 0.5 + (random() - 0.5) * 0.44,
    height: 0.87 + 0.13 * random(),
  }));
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const u = (i + 0.5) / size,
        v = (j + 0.5) / size;
      // Bend the rows and break up the edges without disconnecting them.
      const x = u * cells + 0.13 * sin(tau * (3 * v + u)) + 0.038 * sin(tau * (17 * v - 4 * u));
      const y = v * cells + 0.11 * cos(tau * (4 * u - v)) + 0.037 * cos(tau * (19 * u + 7 * v));
      const ix = floor(x),
        iy = floor(y);
      let first = Infinity,
        second = Infinity,
        top = 0;
      for (let b = iy - 1; b <= iy + 1; b++)
        for (let a = ix - 1; a <= ix + 1; a++) {
          const c = centers[((b + cells) % cells) * cells + ((a + cells) % cells)];
          const dx = x - a - c.x,
            dy = y - b - c.y,
            d = dx * dx + dy * dy;
          if (d < first) {
            second = first;
            first = d;
            top = c.height - 0.13 * dy;
          } else if (d < second) second = d;
        }
      const edge = min(1, (sqrt(second) - sqrt(first)) * 4.6);
      const crown = top - 0.46 * first;
      const height = 0.07 + crown * (0.24 + 0.66 * edge * (2 - edge)) + 0.03 * (random() - 0.5);
      pixels[j * size + i] = round(255 * max(0, min(1, height)));
    }
  const relief = new T.DataTexture(pixels, size, size, T.RedFormat);
  relief.wrapS = relief.wrapT = T.RepeatWrapping;
  relief.generateMipmaps = true;
  relief.minFilter = T.LinearMipmapLinearFilter;
  relief.magFilter = T.LinearFilter;
  relief.anisotropy = 4;
  relief.needsUpdate = true;
  return relief;
}

// All dimensions are in board cells. The mouth faces local +Z and the
// flexible hide follows a spline from the back of the jaw into the sand.
function makeWormSkins(colors, invalidate = () => {}) {
  const T = THREE,
    V = T.Vector3,
    tau = 2 * Math.PI;
  const image = new Image(),
    texture = new T.Texture(image);
  texture.wrapS = texture.wrapT = T.MirroredRepeatWrapping;
  texture.anisotropy = 4;
  const relief = makeScutes(T);
  const materials = colors.map(
    () =>
      new T.MeshStandardMaterial({
        vertexColors: true,
        bumpMap: relief,
        bumpScale: 0.02,
        aoMap: relief,
        aoMapIntensity: 0.91,
        roughness: 0.77,
        side: T.DoubleSide,
      }),
  );
  // Always render the pigment, including before the detail map has decoded.
  image.onload = () => {
    texture.needsUpdate = true;
    for (const material of materials) {
      material.map = texture;
      material.needsUpdate = true;
    }
    invalidate();
  };
  image.src = wormTexture;
  const last = [];
  function tint() {
    colors.forEach((hex, id) => {
      if (last[id] === hex) return;
      // A warm mineral undertone keeps even bright map colours earthy.
      const material = materials[id];
      material.color.set(hex).lerp(new T.Color(0xab9470), 0.13);
      // Evening sun: hold back green so golds stay amber, not olive.
      material.color.r *= 1.04;
      material.color.g *= 0.8;
      material.color.b *= 0.84;
      material.emissive.copy(material.color).multiplyScalar(0.014);
      last[id] = hex;
    });
  }
  tint();

  // A deep crease, a rolled leading edge, then a gradual slope down
  // to the next crease. All meshes fit four rows of plates per fold.
  function foldDepth(phase) {
    const f = phase - Math.floor(phase);
    return Math.exp(-146 * f * f) + Math.exp(-65 * (1 - f) * (1 - f));
  }
  function ridingSurface() {
    const rows = 150,
      cols = 256,
      geo = new T.BufferGeometry();
    const vertices = [],
      uv = [],
      tones = [],
      indices = [];
    const { data, width } = relief.image;
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= cols; j++) {
        const v = i / rows,
          angle = (j / cols - 0.5) * tau;
        // Concentrate samples on the exposed crown, with the seam underneath.
        const a = angle - 0.46 * Math.sin(angle);
        const phase =
          v * 3.8 + 0.22 + 0.065 * Math.sin(4 * a + v * 6) + 0.028 * Math.sin(9 * a - v * 4);
        const groove = foldDepth(phase);
        const s = 3 * (a / tau + 0.5) + 0.23,
          t = phase / 4;
        const plate =
          data[(Math.floor(t * width) % width) * width + (Math.floor(s * width) % width)] / 255;
        const r =
          (0.97 + 0.032 * plate - 0.102 * groove + 0.011 * Math.sin(7 * a + phase * 3)) *
          (1 - 0.1 * v);
        const overhang = 0.012 * Math.sin(phase * tau) * groove;
        vertices.push(r * Math.sin(a), r * Math.cos(a), v - 0.5 - overhang);
        uv.push(s, t);
        const light = (0.18 + 0.9 * plate) * (1 - 0.91 * groove);
        tones.push(light, light * (0.97 - 0.12 * groove), light * (0.94 - 0.19 * groove));
        if (i && j) {
          const k = i * (cols + 1) + j,
            l = k - cols - 1;
          indices.push(k, l, l - 1, k, l - 1, k - 1);
        }
      }
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    geo.setAttribute('color', new T.Float32BufferAttribute(tones, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // Turn the outside of the jaw continuously over a scalloped lip and
  // down into the throat. Darken the folds and recesses in the wall.
  function jawGeometry() {
    const vertices = [],
      indices = [],
      uv = [],
      tones = [];
    const cols = 128;
    const profile = [
      [-0.245, 0.27, 0.45],
      [-0.15, 0.304, 0.76],
      [-0.045, 0.327, 0.9],
      [0.07, 0.353, 0.86],
      [0.21, 0.368, 0.91],
      [0.285, 0.363, 0.86],
      [0.34, 0.349, 0.98],
      [0.376, 0.321, 0.93],
      [0.37, 0.292, 0.67],
      [0.331, 0.273, 0.35],
      [0.242, 0.239, 0.19],
      [0.145, 0.197, 0.1],
      [0.025, 0.145, 0.045],
      [-0.06, 0.098, 0.016],
      [-0.102, 0.04, 0.006],
      [-0.12, 0, 0.001],
    ];
    const steps = 6,
      rows = (profile.length - 1) * steps;
    for (let i = 0; i <= rows; i++) {
      const a = Math.min(profile.length - 2, Math.floor(i / steps)),
        f = i / steps - a;
      const [z, r, light] = profile[a].map((v, k) => v + (profile[a + 1][k] - v) * f);
      for (let j = 0; j <= cols; j++) {
        const angle = (j * tau) / cols;
        const fold =
          Math.sin(3 * angle + 0.65) * 0.061 +
          Math.sin(5 * angle) * 0.026 +
          Math.sin(11 * angle - 0.47) * 0.014;
        const wrinkle = Math.cos(39 * angle + Math.sin(angle * 13) + z * 4);
        const phase = (z + 0.23) * 3.8 + fold + 0.018 * wrinkle;
        const ridge = foldDepth(phase);
        const edge = Math.exp(-Math.pow((i / steps - 7) / 3, 2));
        const radius =
          r *
          (1 + fold * (0.48 + edge) + wrinkle * (0.004 + 0.018 * edge) - 0.08 * ridge * (1 - edge));
        const depth = z + edge * (0.86 * fold + 0.009 * wrinkle);
        vertices.push(radius * Math.cos(angle), radius * Math.sin(angle), depth);
        uv.push((j * 2) / cols, (i / rows) * 1.08 + fold * 0.25);
        const value = light * (0.93 + wrinkle * 0.048 - 0.49 * ridge * (1 - edge));
        tones.push(value, value, value);
        if (i && j) {
          const k = i * (cols + 1) + j,
            b = k - cols - 1;
          indices.push(b - 1, b, k, k, k - 1, b - 1);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(tones, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  const jaw = jawGeometry();
  // Needle teeth follow the irregular lip, curve toward the dark centre,
  // and vary in length, lean and colour. One shared mesh for all rows.
  function teethGeometry() {
    const positions = [],
      colors = [],
      indices = [];
    const layers = [
      [0.278, 0.323, 116],
      [0.245, 0.244, 96],
      [0.201, 0.148, 74],
      [0.15, 0.04, 53],
    ];
    layers.forEach(([radius, z, count], layer) => {
      for (let j = 0; j < count; j++) {
        const a = ((j + Math.random() * 0.55) * tau) / count;
        const root =
          radius *
          (1 + 0.077 * Math.sin(3 * a + 0.65) + 0.034 * Math.sin(5 * a) + 0.016 * Math.sin(11 * a));
        const length = root * (0.31 + Math.random() * 0.32),
          lean = Math.random() * 0.13 - 0.065;
        const base =
          z + 0.038 * Math.sin(3 * a + 0.65) + 0.015 * Math.sin(5 * a) + 0.01 * Math.random();
        const thickness = 0.003 + Math.random() * 0.004;
        const bone = (0.46 + Math.random() * 0.46) * Math.pow(0.6, layer);
        for (let m = 0; m <= 4; m++) {
          const t = m / 4,
            r = root + 0.008 - length * t,
            angle = a + lean * t;
          const h = base + 0.019 * Math.sin(t * Math.PI) - 0.113 * t * t;
          for (let k = 0; k < 4; k++) {
            const width = thickness * (1 - t);
            const cross = width * Math.cos((k * tau) / 4);
            const i = positions.length / 3,
              next = k === 3 ? i - 3 : i + 1;
            positions.push(
              r * Math.cos(angle) - cross * Math.sin(angle),
              r * Math.sin(angle) + cross * Math.cos(angle),
              h + width * Math.sin((k * tau) / 4),
            );
            const light = bone * (0.28 + 0.72 * Math.sin(Math.PI * t * 0.86));
            colors.push(light, light * 0.89, light * 0.72);
            if (m) indices.push(i - 4, next - 4, i, i, next - 4, next);
          }
        }
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    return g;
  }
  const teeth = teethGeometry();
  const enamel = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.57,
  });
  function addHead(head, id) {
    const lips = new T.Mesh(jaw, materials[id]);
    lips.castShadow = lips.receiveShadow = true;
    head.add(lips, new T.Mesh(teeth, enamel));
  }

  // Connected cross-sections replace overlapping round links. Cache
  // ridges and creases so each frame only has to bend the tube.
  const sides = 28,
    stride = sides + 1,
    period = 28,
    spacing = 0.044;
  const rings = Array.from({ length: period }, (_, i) =>
    Array.from({ length: stride }, (_, j) => {
      const a = (j * tau) / sides;
      const warp = 0.055 * Math.cos(a * 3 + (i * tau) / period) + 0.026 * Math.sin(a * 7);
      const phase = i / 7 + warp,
        groove = foldDepth(phase);
      const r =
        1 - 0.126 * groove + 0.019 * Math.cos(5 * a + (i * tau) / period) + 0.01 * Math.sin(a * 11);
      const slope = 0.53 * (foldDepth(phase + 0.11) - foldDepth(phase - 0.11));
      return {
        x: Math.cos(a) * r,
        y: Math.sin(a) * r * 0.94,
        slope,
        warp,
        light: (1 - 0.68 * groove) * (0.83 + 0.17 * Math.sin(a)),
      };
    }),
  );
  function makeBody(parent, id) {
    const mesh = new T.Mesh(new T.BufferGeometry(), materials[id]);
    mesh.name = 'Continuous body ' + id;
    mesh.castShadow = mesh.receiveShadow = true;
    const bounds = new T.Box3();
    parent.add(mesh);
    let capacity = 0;
    function reserve(rows) {
      if (rows <= capacity) return;
      capacity = Math.max(96, 2 ** Math.ceil(Math.log2(rows)));
      const geo = new T.BufferGeometry(),
        n = capacity * stride;
      const position = new T.BufferAttribute(new Float32Array(n * 3), 3);
      const normal = new T.BufferAttribute(new Float32Array(n * 3), 3);
      geo.setAttribute('position', position.setUsage(T.DynamicDrawUsage));
      geo.setAttribute('normal', normal.setUsage(T.DynamicDrawUsage));
      const uv = new T.BufferAttribute(new Float32Array(n * 2), 2);
      const color = new T.BufferAttribute(new Float32Array(n * 3), 3);
      // Fill a typed array: a long worm needs hundreds of thousands of indices
      // and grows in the middle of a match.
      const indices = new Uint32Array((capacity - 1) * sides * 6);
      let n6 = 0;
      for (let i = 0; i < capacity; i++)
        for (let j = 0; j < stride; j++) {
          const index = i * stride + j,
            { light, warp } = rings[i % period][j];
          uv.setXY(index, (j * 2) / sides, i / period + warp / 4);
          color.setXYZ(index, light, light * 0.96, light * 0.89);
          if (i && j) {
            const b = index - stride;
            indices[n6++] = b - 1;
            indices[n6++] = b;
            indices[n6++] = index;
            indices[n6++] = index;
            indices[n6++] = index - 1;
            indices[n6++] = b - 1;
          }
        }
      geo.setAttribute('color', color);
      geo.setAttribute('uv', uv);
      geo.setIndex(new T.BufferAttribute(indices, 1));
      mesh.geometry.dispose();
      mesh.geometry = geo;
    }
    const center = new V(),
      next = new V(),
      prev = new V(),
      tangent = new V(),
      right = new V(),
      up = new V();
    return function bend(curve, length) {
      const offset = id === 0 ? 0.72 : 0.085;
      mesh.visible = length > offset + 0.04;
      if (!mesh.visible) return;
      const rows = Math.ceil((length - offset) / spacing) + 1;
      reserve(rows);
      const geo = mesh.geometry,
        { position, normal } = geo.attributes;
      // Only the active spline moves with the worm. Spare buffer capacity
      // can still contain vertices from a longer sandworm in a previous match.
      geo.boundingSphere ??= new T.Sphere();
      bounds.setFromPoints(curve.points).expandByScalar(0.65).getBoundingSphere(geo.boundingSphere);
      const step = (length - offset) / (rows - 1);
      // Rows advance steadily along the curve, so walk the length table once
      // instead of searching it again for every row.
      const lengths = curve.getLengths(),
        last = lengths.length - 1;
      let cell = 0;
      function pointAt(d, target) {
        while (cell < last - 1 && lengths[cell + 1] < d) cell++;
        const gap = lengths[cell + 1] - lengths[cell];
        return curve.getPoint(
          Math.min(1, (cell + (gap ? (d - lengths[cell]) / gap : 0)) / last),
          target,
        );
      }
      pointAt(offset, center);
      const xyz = position.array,
        normals = normal.array;
      let o = 0;
      prev.copy(center);
      for (let i = 0; i < rows; i++) {
        const d = offset + i * step;
        pointAt(Math.min(length, d + step), next);
        tangent.subVectors(next, prev).normalize();
        right.set(tangent.z, 0, -tangent.x).normalize();
        up.crossVectors(tangent, right);
        const u = i / (rows - 1),
          taper = Math.pow(u, 4);
        const radius =
          (0.291 + 0.014 * Math.cos(4 * d) + 0.024 * Math.exp(-d * 4)) * (1 - 0.985 * taper);
        const ring = rings[i % period];
        for (let j = 0; j < stride; j++) {
          const { x, y, slope } = ring[j];
          const nx = x * right.x + y * up.x,
            ny = y * up.y,
            nz = x * right.z + y * up.z;
          xyz[o] = center.x + radius * nx;
          normals[o++] = nx + tangent.x * slope;
          xyz[o] = center.y + radius * ny - 0.18 * taper;
          normals[o++] = ny + tangent.y * slope;
          xyz[o] = center.z + radius * nz;
          normals[o++] = nz + tangent.z * slope;
        }
        prev.copy(center);
        center.copy(next);
      }
      geo.setDrawRange(0, (rows - 1) * sides * 6);
      for (const attribute of [position, normal]) {
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, rows * stride * 3);
        attribute.needsUpdate = true;
      }
    };
  }
  return { materials, tint, addHead, makeBody, ridingSurface };
}
