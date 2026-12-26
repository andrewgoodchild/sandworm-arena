// Hands stay aligned with the saddle through a sideways glance. Resolve
// the reins between the grips and moving hooks in camera coordinates.
function makeHarness(camera, rider, noise) {
  const T = THREE,
    V = T.Vector3;
  const material = (color, metalness = 0) =>
    new T.MeshStandardMaterial({
      color,
      metalness,
      roughness: metalness ? 0.39 : 0.83,
      bumpMap: noise,
      bumpScale: 0.0011,
    });
  // Saddle-leather gloves under white desert robes, with brass fittings.
  const hide = material(0x6b4a32),
    seam = material(0x3a281b),
    pad = material(0x8a6446);
  const weave = material(0xece2cc),
    steel = material(0xb9ae9c, 0.3),
    copper = material(0xd29a35, 0.3);
  const unit = new T.CylinderGeometry(1, 1, 1, 14, 4);
  const oval = new T.SphereGeometry(1, 16, 12);
  const up = new V(0, 1, 0),
    aim = new V(0, 0, -1);
  function mesh(parent, geo, mat, x = 0, y = 0, z = 0) {
    const obj = new T.Mesh(geo, mat);
    obj.position.set(x, y, z);
    parent.add(obj);
    return obj;
  }
  function part(parent) {
    const g = new T.Group();
    parent.add(g);
    return g;
  }
  function leather(parent, mat, x, y, z, w, h, d) {
    const p = mesh(parent, oval, mat, x, y, z);
    p.scale.set(w, h, d);
    return p;
  }
  function tube(parent, mat, r, points) {
    const path = new T.CatmullRomCurve3(points.map((x) => new V(...x)));
    return mesh(parent, new T.TubeGeometry(path, 18, r, 9, false), mat);
  }
  function band(parent, mat, z, r, h) {
    const ring = mesh(parent, unit, mat, 0, 0, z);
    ring.rotation.x = Math.PI / 2;
    ring.scale.set(r, h, r);
    return ring;
  }
  // The hand and sleeve articulate independently. Within each, repeated
  // pads and bands share one instance buffer per geometry and material.
  function batchDetails(parent) {
    for (const geo of [unit, oval]) {
      const groups = new Map();
      for (const child of parent.children) {
        if (child.geometry !== geo) continue;
        if (!groups.has(child.material)) groups.set(child.material, []);
        groups.get(child.material).push(child);
      }
      for (const [mat, parts] of groups) {
        if (parts.length < 2) continue;
        const batch = new T.InstancedMesh(geo, mat, parts.length);
        parts.forEach((p, i) => {
          p.updateMatrix();
          batch.setMatrixAt(i, p.matrix);
        });
        parent.remove(...parts);
        parent.add(batch);
      }
    }
  }
  const arms = [-1, 1].map((side) => {
    const hook = part(rider);
    // The worm's longitudinal axis points along local +Z.
    hook.scale.x = -side;
    tube(hook, steel, 0.021, [
      [0.193, 0.396, 0.49],
      [0.221, 0.537, 0.59],
      [0.264, 0.576, 0.59],
      [0.328, 0.508, 0.565],
      [0.39, 0.293, 0.41],
    ]);
    const eye = mesh(hook, new T.TorusGeometry(0.045, 0.012, 10, 32), copper, 0.264, 0.557, 0.555);
    eye.name = 'Hook ' + side;
    eye.rotation.y = 0.22;
    const line = mesh(camera, unit, hide);
    line.name = 'Rein ' + side;
    const grip = part(camera);
    grip.name = 'Grip ' + side;
    const hand = part(grip);
    hand.scale.x = side;
    // Grip, ferrule, winding and the line guide.
    band(hand, seam, 0, 0.019, 0.19);
    band(hand, steel, -0.109, 0.012, 0.064);
    band(hand, copper, -0.145, 0.013, 0.012);
    band(hand, hide, -0.156, 0.008, 0.016);
    for (const z of [-0.085, -0.069, 0.069, 0.082]) band(hand, copper, z, 0.021, 0.006);

    // Padded palm and four fingers curled around the shaft, thumb across the index.
    leather(hand, hide, 0.024, -0.004, 0.002, 0.038, 0.051, 0.07);
    leather(hand, seam, 0.021, -0.016, 0.049, 0.036, 0.044, 0.048);
    for (let i = 0; i < 4; i++) {
      const z = -0.045 + i * 0.029,
        r = 0.0155 - i * 0.0006;
      tube(hand, hide, r, [
        [0.028, -0.015, z],
        [0.004, -0.036, z],
        [-0.025, -0.028, z],
        [-0.034, 0.001, z],
        [-0.021, 0.025, z],
        [0.003, 0.028, z],
      ]);
      leather(hand, pad, -0.029, -0.004, z, 0.011, 0.018, 0.012);
      leather(hand, pad, 0.034, 0.031, z, 0.019, 0.017, 0.013);
    }
    tube(hand, hide, 0.021, [
      [0.029, 0.014, 0.033],
      [0.012, 0.045, 0.011],
      [-0.016, 0.046, -0.019],
      [-0.033, 0.027, -0.035],
    ]);
    leather(hand, pad, -0.007, 0.058, -0.008, 0.017, 0.011, 0.028).rotation.y = 0.78;
    leather(hand, hide, -0.032, 0.026, -0.036, 0.021, 0.02, 0.02);
    // Flexible cuff and layered sleeves taper into the wrist.
    const sleeve = part(hand);
    sleeve.position.set(0.023, -0.012, 0.046);
    sleeve.rotation.set(0.49, 0.44, -0.12, 'YXZ');
    mesh(sleeve, new T.CylinderGeometry(0.092, 0.043, 0.29, 24), weave, 0, 0, 0.155).rotation.x =
      Math.PI / 2;
    // Continue the forearm below the frame during a sideways glance.
    tube(sleeve, weave, 0.09, [
      [0, 0, 0.26],
      [0, 0, 0.32],
      [-0.08, -0.075, 0.43],
      [-0.27, -0.28, 0.53],
    ]);
    band(sleeve, weave, 0.285, 0.095, 0.036);
    band(sleeve, seam, 0.036, 0.053, 0.046);
    band(sleeve, pad, 0.036, 0.054, 0.029);
    for (const z of [0.021, 0.051]) band(sleeve, steel, z, 0.055, 0.003);
    for (let i = 0; i < 6; i++) {
      const fold = band(sleeve, weave, 0.077 + 0.027 * i, 0.063 + 0.004 * i, 0.023);
      fold.rotation.z = Math.sin(i * 3.6) * 0.12;
    }
    mesh(sleeve, new T.BoxGeometry(0.036, 0.011, 0.037), copper, 0, 0.052, 0.036);
    mesh(sleeve, new T.BoxGeometry(0.028, 0.012, 0.022), seam, 0, 0.053, 0.036);
    batchDetails(hand);
    batchDetails(sleeve);
    return { side, eye, line, grip, hand, sleeve };
  });

  const anchor = new V(),
    axis = new V();
  let lastTime = 0,
    tension = 0;
  return function brace(clock, distance, bank, rush, queued, preview, ridingFrame) {
    const dt = Math.min(0.1, clock - lastTime);
    lastTime = clock;
    const pull = bank + 0.27 * queued * (1 - Math.abs(bank));
    tension += ((preview ? 0 : pull) - tension) * (1 - Math.exp(-dt * 21));
    const halfHeight = Math.tan((camera.fov * Math.PI) / 360);
    const halfWidth = halfHeight * camera.aspect;
    const scale = Math.min(1, halfWidth / 0.94);
    // Leave the outer edges open for a worm travelling beside the rider.
    const lean = preview ? 0 : Math.min(1, distance);
    const gripWidth = Math.min(halfWidth, 1.43);
    rider.updateMatrixWorld();
    for (const { side, eye, line, grip, hand, sleeve } of arms) {
      const load = side * tension;
      const reach = 0.365 - 0.055 * load;
      const sway =
        0.014 * Math.sin(clock * 2.1 + side) + rush * 0.023 * Math.sin(distance * 4.3 + side * 0.6);
      // Pull the steering hand down and back, feeding the opposite line out.
      grip.position
        .set(
          side * (0.59 - 0.13 * lean + 0.055 * load) * reach * gripWidth,
          -(0.56 + 0.095 * lean + load * 0.1 + sway) * reach * halfHeight,
          -reach,
        )
        .applyQuaternion(ridingFrame);
      grip.scale.setScalar(scale);
      anchor.setFromMatrixPosition(eye.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      axis.subVectors(anchor, grip.position);
      const length = axis.length();
      axis.normalize();
      grip.quaternion.setFromUnitVectors(aim, axis);
      hand.rotation.z = side * (0.23 + load * 0.18);
      sleeve.rotation.x = 0.49 + load * 0.12;
      line.position.lerpVectors(grip.position, anchor, 0.5);
      line.quaternion.setFromUnitVectors(up, axis);
      line.scale.set(0.005 * scale, length, 0.005 * scale);
    }
  };
}
