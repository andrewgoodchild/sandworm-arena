// The location: a gravel-flat arena ringed by dunes, with sandstone massifs
// on the horizon. Everything is lit by one low sun. Shader colours are linear.
const SUN_AT = [9, 5.1, 3];
const HAZE = 'vec3(.70,.63,.55)';

function makeSky(scene) {
  const T = THREE;
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { time: { value: 0 }, sun: { value: new T.Vector3(...SUN_AT).normalize() } },
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
      }`,
    fragmentShader: `
      uniform float time;uniform vec3 sun;
      varying vec3 ray;
      float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+1.),f.x),f.y);
      }
      float fbm(vec2 p){
        float a=.5,s=0.;
        for(int i=0;i<6;i++){s+=a*noise(p);p=mat2(1.6,1.2,-1.2,1.6)*p+7.3;a*=.5;}
        return s;
      }
      void main(){
        vec3 d=normalize(ray);
        float up=max(d.y,0.);
        // Polarised cobalt overhead, falling to dust-white at the horizon.
        vec3 c=mix(${HAZE},vec3(.30,.47,.70),smoothstep(0.,.15,up));
        c=mix(c,vec3(.085,.235,.56),smoothstep(.09,.36,up));
        c=mix(c,vec3(.022,.085,.30),smoothstep(.3,.9,up));
        float toward=max(dot(d,sun),0.);
        c+=vec3(1.,.72,.40)*(.26*pow(toward,7.)+.55*pow(toward,60.));
        // Combed cirrus at great height.
        vec2 p=d.xz/(up+.16);
        vec2 q=mat2(.82,.57,-.57,.82)*p*vec2(1.,1.);
        q=vec2(q.x*.55,q.y*2.1)+vec2(time*.004,0.);
        float warp=fbm(q*.8+3.);
        float wisps=fbm(q*1.7+warp*2.2);
        float veil=smoothstep(.50,.86,wisps)*smoothstep(.42,.66,fbm(p*.55+11.))*smoothstep(.03,.2,up);
        c=mix(c,vec3(1.,.93,.84)*1.05,veil*.72);
        c+=vec3(1.,.90,.68)*14.*smoothstep(.99958,.99972,dot(d,sun));
        gl_FragColor=vec4(c,1.);
      }`,
  });
  const dome = new T.Mesh(new T.SphereGeometry(20, 48, 32), material);
  dome.name = 'Sky';
  dome.frustumCulled = false;
  // Drawn at the far plane after the land, so hidden sky costs nothing.
  dome.renderOrder = 3;
  scene.add(dome);
  return (clock) => (material.uniforms.time.value = clock);
}

// Heights of the surrounding country, in board cells.
function makeLandforms() {
  const { floor, sin, cos, min, max, abs, hypot, pow } = Math;
  const table = new Float32Array(65536);
  let seed = 1962;
  for (let i = 0; i < table.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    table[i] = (seed >>> 0) / 4294967296;
  }
  const at = (x, y) => table[((y & 255) << 8) | (x & 255)];
  function noise(x, y) {
    const i = floor(x),
      j = floor(y);
    let f = x - i,
      g = y - j;
    f = f * f * (3 - 2 * f);
    g = g * g * (3 - 2 * g);
    const a = at(i, j),
      b = at(i + 1, j),
      c = at(i, j + 1),
      d = at(i + 1, j + 1);
    return a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g;
  }
  const fbm = (x, y, n) => {
    let s = 0,
      a = 0.5;
    while (n--) {
      s += a * noise(x, y);
      const t = x * 1.6 + y * 1.2 + 5.1;
      y = y * 1.6 - x * 1.2 + 9.7;
      x = t;
      a *= 0.5;
    }
    return s;
  };
  const ease = (a, b, x) => {
    x = max(0, min(1, (x - a) / (b - a)));
    return x * x * (3 - 2 * x);
  };
  // A long windward slope up to a sharp crest, then a steep slip face.
  function dune(phase) {
    const t = phase - floor(phase);
    return t < 0.7 ? pow(t / 0.7, 1.35) : pow(1 - (t - 0.7) / 0.3, 1.12);
  }
  return function land(x, z) {
    const r = hypot(x, z),
      edge = max(abs(x), abs(z));
    const swell = noise(x * 0.045 + 3, z * 0.045);
    const big = dune((x * 0.83 + z * 0.3) * 0.056 + 2.1 * fbm(x * 0.028 + 9, z * 0.028, 3));
    const small = dune((x * 0.62 - z * 0.5) * 0.15 + 1.7 * fbm(x * 0.07, z * 0.07 + 4, 3));
    let y =
      (0.5 + 4.1 * swell) * big * ease(12, 34, r) + 0.42 * small * (0.3 + swell) * ease(9.6, 17, r);
    y *= ease(9.4, 15, edge);
    // Massifs: near-vertical walls, domed tops, a talus apron of sand.
    let rock = 0;
    if (r > 44) {
      const turn = Math.atan2(x, -z);
      const place =
        fbm(x * 0.021 + 31, z * 0.021 + 17, 3) + 0.1 * sin(turn * 3 + 1.2) + 0.05 * cos(turn * 5);
      const flute = 0.05 * (fbm(x * 0.19, z * 0.19, 3) - 0.44) + 0.018 * noise(x * 0.8, z * 0.8);
      const m = place + flute - 0.5;
      const wall =
        ease(0, 0.035, m) * 0.62 + ease(0.05, 0.085, m) * 0.26 + ease(0.1, 0.24, m) * 0.22;
      const reach = ease(48, 62, r) * (1 - ease(142, 165, r));
      const tall = (13 + 15 * noise(x * 0.03 + 50, z * 0.03)) * reach;
      const crown = 1 + 0.12 * (fbm(x * 0.16 + 3, z * 0.16, 3) - 0.4);
      rock = ease(-0.012, 0.006, m) * reach;
      y = y * (1 - rock) + tall * wall * crown + 3.2 * ease(-0.11, 0.01, m) * reach * (1 - rock);
    }
    return { y, rock };
  };
}

function makeSand(scene, noise, tracks) {
  const { floor, hypot, log, exp, atan2, min, max, abs, sin, cos } = Math;
  const T = THREE,
    tau = 2 * Math.PI,
    land = makeLandforms();
  const uniforms = T.UniformsUtils.merge([
    T.UniformsLib.lights,
    {
      storm: { value: new T.Vector4(-99, 99, -99, 99) },
      grain: { value: null },
      time: { value: 0 },
      tracks: { value: null },
      sun: { value: new T.Vector3(...SUN_AT).normalize() },
    },
  ]);
  uniforms.grain.value = noise;
  uniforms.tracks.value = tracks;
  const material = new T.ShaderMaterial({
    uniforms,
    lights: true,
    vertexShader: `
    #include <common>
    #include <shadowmap_pars_vertex>
    uniform vec4 tracks[4];
    attribute vec2 cover;
    varying vec3 ground,face;
    varying vec2 kind;
    // Low, spreading banks pushed up alongside each passing jaw.
    float banks(vec2 p){
      float y=0.;
      for(int i=0;i<4;i++){
        vec2 heading=tracks[i].zw,delta=p-tracks[i].xy;
        float along=dot(delta,heading);
        float side=abs(dot(delta,vec2(-heading.y,heading.x)));
        float bank=side-.36+.19*along;
        y+=.115*dot(heading,heading)*exp(-42.*bank*bank-2.6*(along+.28)*(along+.28));
      }
      return y;
    }
    void main(){
      vec4 worldPosition=vec4(position,1.);
      vec3 up=normal;
      if(max(abs(position.x),abs(position.z))<8.){
        float y=banks(position.xz);
        up=normalize(vec3(y-banks(position.xz+vec2(.05,0.)),.05,y-banks(position.xz+vec2(0.,.05))));
        worldPosition.y+=y;
      }
      ground=worldPosition.xyz;face=up;kind=cover;
      vec4 mvPosition=viewMatrix*worldPosition;
      vec3 transformedNormal=normalMatrix*up;
      #include <shadowmap_vertex>
      gl_Position=projectionMatrix*mvPosition;
    }`,
    fragmentShader: `
    #include <common>
    #include <packing>
    #include <lights_pars_begin>
    #include <shadowmap_pars_fragment>
    #include <shadowmask_pars_fragment>
    uniform sampler2D grain;
    uniform float time;
    uniform vec3 sun;
    uniform vec4 storm;
    varying vec3 ground,face;
    varying vec2 kind;
    float n(vec2 p){return texture2D(grain,p/512.).r-.5;}
    float soft(vec2 p){return n(p)*.55+n(p*2.13+7.)*.28+n(p*4.4+3.)*.17;}
    // Wind ripples fork and wander; height in cells.
    float ripple(vec2 p,float fine){
      float r=p.y*8.3+p.x*1.1+2.6*soft(p*.8)+.55*n(p*vec2(2.6,5.));
      float s=fract(r);
      float crest=s<.68?s/.68:(1.-s)/.32;
      crest=crest*crest*(3.-2.*crest);
      return crest*.0125*fine*(.55+1.1*clamp(soft(p*.42+20.)+.5,0.,1.));
    }
    void main(){
      vec2 p=ground.xz;
      float d=distance(ground,cameraPosition);
      vec3 view=normalize(cameraPosition-ground);
      vec3 up=normalize(face);
      float rock=smoothstep(.35,.65,kind.y+.35*n(p*2.+ground.y*3.));
      vec2 q=mat2(.89,.46,-.46,.89)*p;
      float pixel=length(fwidth(q));
      float fine=(1.-smoothstep(.02,.085,pixel))*(1.-rock);
      vec2 e=vec2(max(.006,pixel*.6),0.);
      float h=ripple(q,fine);
      vec2 slope=vec2(h-ripple(q+e.xy,fine),h-ripple(q+e.yx,fine))/e.x;
      slope=slope*mat2(.89,.46,-.46,.89);
      // Loose grain and shallow scoops between the ripples.
      float close=1.-smoothstep(1.,7.,d);
      slope+=vec2(n(p*210.),n(p*210.+91.))*.34*close;
      slope+=vec2(n(p*13.),n(p*13.+40.))*.10*(1.-smoothstep(4.,18.,d));
      float edge=max(abs(p.x),abs(p.y)),line=0.;
      if(edge<5.52){
        // Squares are furrows drawn in the sand: one lip lit, one in shade.
        vec2 g=fract(p)-.5;
        vec2 w=fwidth(p)*1.1+.011;
        vec2 groove=exp(-g*g/(w*w));
        slope+=-g/w*groove*.55;
        line=max(groove.x,groove.y);
      }
      vec3 normal=normalize(up+vec3(slope.x,0.,slope.y));
      vec3 tone=mix(vec3(.60,.245,.088),vec3(.85,.395,.155),clamp(.5+1.25*soft(q*.5)+h*22.,0.,1.));
      tone*=1.+.55*n(p*330.)*close+.2*n(p*47.)*(1.-smoothstep(3.,14.,d));
      tone=mix(tone,vec3(.92,.66,.40),line*.40);
      if(edge<5.5)tone*=mix(1.,1.075,mod(floor(p.x+.5)+floor(p.y+.5),2.));
      if(edge<5.5){
        // Squares lost to the storm are scoured dark, with sand racing over them.
        float out1=max(max(storm.x-p.x,p.x-storm.y),max(storm.z-p.y,p.y-storm.w));
        float lost=smoothstep(-.03,.05,out1);
        float race=smoothstep(-.05,.28,soft(vec2(p.x*.9-time*3.4,p.y*4.2+p.x*.7)));
        tone=mix(tone,mix(vec3(.17,.035,.014),vec3(.46,.13,.045),race*.7),lost*.90);
        tone=mix(tone,vec3(1.,.72,.42),.75*(1.-smoothstep(.015,.035+fwidth(out1),abs(out1))));
      }
      if(rock>0.){
        // Red Nubian sandstone in level beds, streaked with desert varnish.
        float bed=ground.y*.9+1.3*soft(p*.12)+.25*n(p*.9);
        float strata=n(vec2(bed*3.1,4.))+.6*n(vec2(bed*9.,19.));
        float along=p.x*.7-p.y*.7;
        float streak=smoothstep(.05,.3,n(vec2(along*1.7,ground.y*.13))+.5*n(vec2(along*4.9,ground.y*.2+8.)));
        vec3 stone=mix(vec3(.33,.10,.045),vec3(.60,.225,.095),clamp(.5+strata,0.,1.));
        stone*=1.-.5*streak*(1.-up.y);
        stone*=1.+.5*n(vec2(along*6.,ground.y*5.));
        tone=mix(tone,stone,rock);
        normal=normalize(normal+rock*vec3(n(vec2(along*2.3,ground.y*.35)),.35*strata,n(vec2(along*2.3+60.,ground.y*.35)))*.95);
      }
      float shade=mix(1.,getShadowMask(),smoothstep(8.4,7.2,edge))*kind.x;
      float lit=max(dot(normal,sun),0.)*smoothstep(-.02,.12,dot(up,sun));
      vec3 light=vec3(3.15,2.52,1.72)*lit*shade;
      light+=vec3(.235,.325,.52)*(.6+.4*normal.y)+vec3(.24,.13,.06)*(1.-.5*normal.y);
      vec3 c=tone*light;
      // Sand throws light forward, and a few grains flash like mica.
      float glance=pow(max(dot(reflect(-sun,normal),view),0.),9.);
      c+=vec3(1.,.66,.33)*glance*.16*shade*(1.-rock);
      float mica=step(.488,n(floor(p*150.)+.5))*pow(max(dot(reflect(-sun,normalize(up+vec3(n(floor(p*150.)+9.),0.,n(floor(p*150.)+31.))*1.3)),view),0.),40.);
      c+=vec3(1.,.85,.6)*mica*2.2*shade*(1.-smoothstep(1.5,5.,d));
      // Low sand streams across the flats in the wind.
      float drift=smoothstep(.10,.34,soft(vec2(p.x*.5+p.y*.1-time*.9,p.y*2.3-p.x*.5)));
      c=mix(c,vec3(1.1,.62,.30),drift*.11*(1.-rock)*smoothstep(2.,9.,d)*(1.-smoothstep(1.5,4.,ground.y)));
      // Distance: warm dust close to the ground, cool air above it.
      float air=1.-exp(-d*.0062);
      float low=(1.-exp(-d*.018))*exp(-max(ground.y,0.)*.42);
      c=mix(c,vec3(.42,.42,.52),air*.60);
      c=mix(c,${HAZE},low*.42);
      gl_FragColor=vec4(c,1.);
    }`,
  });
  function surface(name, geo, cover) {
    if (cover) geo.setAttribute('cover', new T.Float32BufferAttribute(cover, 2));
    const mesh = new T.Mesh(geo, material);
    mesh.name = name;
    mesh.receiveShadow = true;
    scene.add(mesh);
    // Sand is the costliest surface. Draw it after everything standing on it
    // so covered pixels are rejected before they are shaded.
    mesh.renderOrder = 2;
    return mesh;
  }
  // Keep the moving sand ridges smooth inside the playable board.
  const board = new T.PlaneGeometry(18.4, 18.4, 196, 196);
  board.rotateX(-Math.PI / 2);
  surface(
    'Sand',
    board,
    new Float32Array(board.attributes.position.count * 2).map((_, i) => (i % 2 ? 0 : 1)),
  );

  // The country beyond is a polar grid: dense nearby, coarser with distance.
  const spokes = 1024,
    rings = 168,
    inner = 8.6,
    outer = 172,
    stride = spokes + 1;
  const heights = new Float32Array(rings * stride),
    position = new Float32Array(rings * stride * 3),
    cover = new Float32Array(rings * stride * 2);
  const growth = log(outer / inner) / (rings - 1);
  for (let i = 0; i < rings; i++)
    for (let j = 0; j <= spokes; j++) {
      const r = inner * exp(growth * i),
        a = ((j % spokes) / spokes) * tau,
        k = i * stride + j;
      const x = sin(a) * r,
        z = -cos(a) * r,
        { y, rock } = land(x, z);
      const edge = max(abs(x), abs(z));
      heights[k] = y;
      position[k * 3] = x;
      position[k * 3 + 1] = edge < 9.2 ? -0.03 : y;
      position[k * 3 + 2] = z;
      cover[k * 2 + 1] = rock;
    }
  function height(x, z) {
    const r = hypot(x, z);
    if (r < inner || r >= outer) return 0;
    const u = log(r / inner) / growth,
      v = ((atan2(x, -z) / tau + 1) % 1) * spokes;
    const i = min(rings - 2, floor(u)),
      j = floor(v),
      f = u - i,
      g = v - j,
      k = i * stride + j;
    return (
      (heights[k] * (1 - g) + heights[k + 1] * g) * (1 - f) +
      (heights[k + stride] * (1 - g) + heights[k + stride + 1] * g) * f
    );
  }
  // Walk toward the sun once per vertex to lay the long evening shadows.
  const run = hypot(SUN_AT[0], SUN_AT[2]),
    sx = SUN_AT[0] / run,
    sz = SUN_AT[2] / run,
    rise = SUN_AT[1] / run;
  for (let k = 0; k < heights.length; k++) {
    const x = position[k * 3],
      z = position[k * 3 + 2],
      y = heights[k] + 0.04;
    let open = 1;
    for (let s = 0.5; s < 62 && open > 0; s *= 1.23) {
      const gap = y + s * rise - height(x + sx * s, z + sz * s);
      open = min(open, 0.5 + gap / (0.05 * s + 0.06));
    }
    cover[k * 2] = max(0, open);
  }
  const country = new T.BufferGeometry();
  country.setAttribute('position', new T.BufferAttribute(position, 3));
  // Index one wedge at a time, so each can be drawn on its own.
  const wedges = 16,
    columns = spokes / wedges,
    span = (rings - 1) * columns * 6;
  const index = new Uint32Array(span * wedges);
  let n = 0;
  for (let w = 0; w < wedges; w++)
    for (let i = 1; i < rings; i++)
      for (let j = w * columns + 1; j <= (w + 1) * columns; j++) {
        const k = i * stride + j,
          b = k - stride;
        index[n++] = b - 1;
        index[n++] = b;
        index[n++] = k;
        index[n++] = k;
        index[n++] = k - 1;
        index[n++] = b - 1;
      }
  country.setIndex(new T.BufferAttribute(index, 1));
  country.computeVertexNormals();
  // Join the normals across the seam due north.
  const normals = country.attributes.normal,
    a = new T.Vector3(),
    b = new T.Vector3();
  for (let i = 0; i < rings; i++) {
    a.fromBufferAttribute(normals, i * stride)
      .add(b.fromBufferAttribute(normals, i * stride + spokes))
      .normalize();
    normals.setXYZ(i * stride, a.x, a.y, a.z);
    normals.setXYZ(i * stride + spokes, a.x, a.y, a.z);
  }
  country.setAttribute('cover', new T.BufferAttribute(cover, 2));
  // The wedges share their vertices. Those behind the rider are skipped.
  for (let w = 0; w < wedges; w++) {
    const wedge = new T.BufferGeometry(),
      bounds = new T.Box3(),
      v = new T.Vector3();
    for (const [name, attribute] of Object.entries(country.attributes))
      wedge.setAttribute(name, attribute);
    const part = index.subarray(w * span, (w + 1) * span);
    wedge.setIndex(new T.BufferAttribute(part.slice(), 1));
    for (const k of part) bounds.expandByPoint(v.fromArray(position, k * 3));
    wedge.boundingBox = bounds;
    wedge.boundingSphere = bounds.getBoundingSphere(new T.Sphere());
    surface('Country ' + w, wedge);
  }
  return (clock, box) => {
    uniforms.time.value = clock;
    uniforms.storm.value.copy(box);
  };
}

// Royale. A thin curtain of blown sand hangs along each lost side of the
// arena. It stays low and translucent so riders and food show through it.
function makeStorm(scene, noise) {
  const T = THREE,
    box = new T.Vector4(),
    target = new T.Vector4();
  const material = new T.ShaderMaterial({
    uniforms: { grain: { value: noise }, time: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    vertexShader: `
      varying vec3 spot;varying float high;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        spot=p.xyz;high=uv.y;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader: `
      uniform sampler2D grain;uniform float time;
      varying vec3 spot;varying float high;
      float n(vec2 p){return texture2D(grain,p/512.).r-.5;}
      void main(){
        float along=spot.x+spot.z;
        vec2 p=vec2(along*1.1-time*2.6,spot.y*2.6-time*.35);
        float body=n(p)*.55+n(p*2.3+9.)*.3+n(p*5.1+3.)*.16;
        float top=1.-smoothstep(.05,.70,high+body*.75);
        float away=smoothstep(.5,2.,distance(spot,cameraPosition));
        float alpha=top*(.20+.42*body)*away;
        gl_FragColor=vec4(mix(vec3(.42,.13,.04),vec3(.85,.38,.14),clamp(high+.5+body,0.,1.)),clamp(alpha,0.,.30));
      }`,
  });
  const sides = Array.from({ length: 4 }, (_, i) => {
    const wall = new T.Mesh(new T.PlaneGeometry(1, 1), material);
    wall.name = 'Storm ' + i;
    wall.rotation.y = i < 2 ? Math.PI / 2 : 0;
    wall.renderOrder = 2;
    wall.visible = false;
    scene.add(wall);
    return wall;
  });
  let last = 0;
  return function update(state, clock) {
    // Cell centres are whole numbers from -5 to 5, so edges fall on halves.
    const s = state.storm || [0, 10, 0, 10];
    target.set(s[0] - 5.5, s[1] - 4.5, s[2] - 5.5, s[3] - 4.5);
    const dt = Math.max(0, Math.min(0.1, clock - last));
    last = clock;
    if (!state.storm || !state.turn) box.copy(target);
    else box.lerp(target, 1 - Math.exp(-dt * 3.5));
    material.uniforms.time.value = clock;
    const wide = box.y - box.x,
      deep = box.w - box.z,
      open = !!state.storm && wide > 0.05 && deep > 0.05;
    sides.forEach((wall, i) => {
      const at = box.getComponent(i);
      wall.visible = open && Math.abs(at) < 5.45;
      if (!wall.visible) return;
      if (i < 2) wall.position.set(at, 0.5, (box.z + box.w) / 2);
      else wall.position.set((box.x + box.y) / 2, 0.5, at);
      wall.scale.set(i < 2 ? deep : wide, 1, 1);
    });
    return box;
  };
}
