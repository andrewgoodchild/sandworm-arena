// The camera negative and the print. The scene is exposed into a
// high-dynamic-range buffer, bright areas bloom through the lens, heat bends
// the far distance, and the result is graded like a dye-transfer print.
function makeFilm(renderer) {
  const T = THREE;
  const buffer = (samples) =>
    new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples, depthBuffer: samples > 0 });
  const negative = buffer(4),
    glow = [buffer(0), buffer(0)];
  negative.depthTexture = new T.DepthTexture(1, 1, T.UnsignedIntType);
  const vertexShader = 'varying vec2 at;void main(){at=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const pass = (uniforms, fragmentShader) =>
    new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    });
  const blur = pass(
    { page: { value: null }, step: { value: new T.Vector2() }, knee: { value: 0 } },
    `
    uniform sampler2D page;uniform vec2 step;uniform float knee;varying vec2 at;
    vec3 take(vec2 p){
      vec3 c=min(texture2D(page,p).rgb,vec3(12.));
      if(!(c.r+c.g+c.b>=0.))c=vec3(0.);
      return c*mix(1.,smoothstep(.95,2.4,max(c.r,max(c.g,c.b))),knee);
    }
    void main(){
      vec3 sum=take(at)*.204;
      sum+=(take(at+step*1.41)+take(at-step*1.41))*.152;
      sum+=(take(at+step*3.29)+take(at-step*3.29))*.12;
      sum+=(take(at+step*5.2)+take(at-step*5.2))*.07;
      gl_FragColor=vec4(sum*1.12,1.);
    }`,
  );
  const uniforms = {
    page: { value: negative.texture },
    glow: { value: glow[1].texture },
    depth: { value: negative.depthTexture },
    time: { value: 0 },
    range: { value: new T.Vector2() },
    size: { value: new T.Vector2(1, 1) },
  };
  const print = pass(
    uniforms,
    `
    uniform sampler2D page,glow,depth;
    uniform vec2 range,size;uniform float time;
    varying vec2 at;
    float hash(vec2 p){p=fract(p*vec2(.1031,.1030));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x);}
    float away(vec2 p){return 1./mix(1./range.x,1./range.y,texture2D(depth,p).r);}
    vec3 curve(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
    void main(){
      // Rising heat only bends what lies well beyond the arena.
      float far=smoothstep(14.,60.,away(at))*step(away(at),range.y*.9);
      vec2 wave=vec2(sin(at.y*520.+time*5.)+sin(at.y*240.-time*3.1),sin(at.x*160.+at.y*300.+time*4.))*far;
      vec2 bent=at+wave*vec2(.00055,.0005);
      if(away(bent)<14.)bent=at;
      vec3 c=texture2D(page,bent).rgb+texture2D(glow,at).rgb*vec3(.20,.165,.12);
      vec2 q=at-.5;
      c*=1.-.62*dot(q,q);
      c=curve(c*.60);
      // Three-strip separation: each dye gives up what its neighbours hold.
      c=max(c*1.16-.08*(c.gbr+c.brg),0.);
      c=mix(c,c*c*(3.-2.*c),.22);
      c=sRGBTransferOETF(vec4(c,1.)).rgb;
      float grain=hash(floor(at*size)+fract(time*7.3)*911.)-.5;
      c+=grain*.034*(1.-.6*dot(c,vec3(.333)));
      gl_FragColor=vec4(c,1.);
    }`,
  );
  const sheet = new T.Mesh(new T.PlaneGeometry(2, 2), print);
  sheet.frustumCulled = false;
  const lab = new T.Scene(),
    flat = new T.Camera();
  lab.add(sheet);
  function run(material, target) {
    sheet.material = material;
    renderer.setRenderTarget(target);
    renderer.render(lab, flat);
  }
  return {
    resize(width, height, ratio) {
      const w = Math.max(1, Math.floor(width * ratio)),
        h = Math.max(1, Math.floor(height * ratio));
      negative.setSize(w, h);
      for (const g of glow) g.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
      uniforms.size.value.set(w, h);
    },
    draw(scene, camera, clock) {
      uniforms.range.value.set(camera.near, camera.far);
      uniforms.time.value = clock % 1000;
      renderer.setRenderTarget(negative);
      renderer.render(scene, camera);
      const { width, height } = glow[0];
      for (let i = 0; i < 2; i++) {
        const wide = 1 + i * 2.2;
        blur.uniforms.page.value = i ? glow[1].texture : negative.texture;
        blur.uniforms.knee.value = i ? 0 : 1;
        blur.uniforms.step.value.set(wide / width, 0);
        run(blur, glow[0]);
        blur.uniforms.page.value = glow[0].texture;
        blur.uniforms.knee.value = 0;
        blur.uniforms.step.value.set(0, wide / height);
        run(blur, glow[1]);
      }
      run(print, null);
    },
  };
}
