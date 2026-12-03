/* Photos + motion ported from the Quantocos Astro site.
   1) Photo reveal (fade up + zoom settle)  2) Delivery marquee pause button
   3) EarthHero: procedural Earth-from-space WebGL backdrop (no textures, no video).
      Reduced motion -> one still frame; pauses off-screen / hidden tab. */
(function () {
  'use strict';
  // 1) Photo reveal
  var photos = document.querySelectorAll('[data-qp-reveal]');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting || e.boundingClientRect.top < 0) { e.target.classList.add('qp-in'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    photos.forEach(function (p) { io.observe(p); });
  } else { photos.forEach(function (p) { p.classList.add('qp-in'); }); }

  // 2) Marquee pause / play
  document.querySelectorAll('.dm-band').forEach(function (band) {
    var btn = band.querySelector('[data-dm-toggle]'), strip = band.querySelector('[data-dm]');
    if (!btn || !strip) return;
    btn.addEventListener('click', function () {
      var paused = btn.getAttribute('aria-pressed') !== 'true';
      btn.setAttribute('aria-pressed', String(paused));
      strip.classList.toggle('is-paused', paused);
    });
  });

  // 3) Earth hero
  const VERT = `attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`;

  const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;

float h31(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }

float vnoise(vec3 x){
  vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);
}
float fbm(vec3 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return s; }
float fbm3(vec3 p){ float a=.5, s=0.; for(int i=0;i<3;i++){ s+=a*vnoise(p); p=p*2.11+vec3(4.3,1.1,7.7); a*=.5; } return s; }

mat3 rotX(float a){ float c=cos(a), s=sin(a); return mat3(1,0,0, 0,c,s, 0,-s,c); }
mat3 rotY(float a){ float c=cos(a), s=sin(a); return mat3(c,0,-s, 0,1,0, s,0,c); }

void main(){
  vec2 uv=(gl_FragCoord.xy-.5*uRes)/uRes.y;          // y up, height-normalised
  float aspect=uRes.x/uRes.y;
  float R=max(1.2, aspect*.78);                       // keep the arc wide on any screen
  vec2 C=vec2(0., -.5-R+.33);                         // planet top sits 33% up the hero
  vec2 d=uv-C;
  float r=length(d);
  vec3 L=normalize(vec3(.8,.5,-.08));                 // sun: right, near the limb
  vec3 col=vec3(0.);

  // --- stars (outside the planet only)
  if(r>R){
    vec2 g=gl_FragCoord.xy/3.2;
    vec2 cell=floor(g);
    float h=h21(cell);
    if(h>.985){
      vec2 o=fract(g)-.5-(vec2(h21(cell+3.1),h21(cell+7.7))-.5)*.6;
      float tw=.55+.45*sin(uTime*(1.+h*3.)+h*40.);
      col+=vec3(.85,.88,1.)*smoothstep(.18,0.,length(o))*tw*(h-.985)*60.;
    }
  }

  vec3 atm=vec3(.33,.62,1.);
  vec3 warm=vec3(1.,.78,.45);

  if(r<R){
    vec3 n=vec3(d/R, sqrt(max(0.,1.-dot(d,d)/(R*R))));
    vec3 q=rotY(uTime*.05)*rotX(-1.05)*n;             // tilt so we look at mid-latitudes
    float ndl=dot(n,L);
    float day=smoothstep(-.12,.3,ndl);

    float e=fbm(q*2.3);
    float land=smoothstep(.5,.53,e);
    float coast=smoothstep(.44,.5,e)*(1.-land);
    float ice=smoothstep(.8,.9,abs(q.y)+ (e-.5)*.3);

    vec3 ocean=mix(vec3(.015,.07,.18), vec3(.05,.22,.38), coast);
    vec3 ground=mix(vec3(.16,.26,.10), vec3(.48,.40,.24), smoothstep(.55,.7,e));
    vec3 surf=mix(ocean, ground, land);
    surf=mix(surf, vec3(.85,.9,.95), ice);

    vec3 cq=rotY(uTime*.016)*q;
    float cl=smoothstep(.52,.78, fbm3(cq*4.2+vec3(0.,uTime*.02,0.)));

    float diff=max(ndl,0.);
    vec3 dayc=surf*(.12+1.45*diff);
    float spec=pow(max(dot(reflect(-L,n),vec3(0,0,1)),0.),48.)*(1.-land)*(1.-cl);
    dayc+=warm*spec*.9;
    dayc=mix(dayc, vec3(.92,.94,1.)*(.15+.95*diff), cl*.85);

    // night side: gold city lights clustered on land, under thin cloud
    float city=pow(vnoise(q*90.),7.)*smoothstep(.52,.62,e)*(1.-ice);
    city*=.4+.6*fbm3(q*12.);
    vec3 nightc=surf*.035 + vec3(.89,.74,.43)*city*6.*(1.-cl*.6);

    col=mix(nightc, dayc, day);

    // atmosphere rim inside the disc
    float fres=pow(1.-n.z, 2.6);
    col+=atm*fres*(.08+.9*day);
    col+=warm*pow(1.-n.z,6.)*smoothstep(-.2,.2,ndl)*smoothstep(.4,-.05,ndl)*1.2; // terminator glow
    col*=smoothstep(R, R-.004, r);                     // antialiased limb
  }

  // atmosphere halo outside the disc, brighter toward the sun
  float k=max(r-R,0.);
  vec2 dir=d/max(r,1e-4);
  float toward=clamp(dot(dir, normalize(L.xy))*.5+.5,0.,1.);
  float halo=exp(-k*18.)*(.25+.9*pow(toward,3.)) + exp(-k*5.)*.12;
  float breathe=.9+.1*sin(uTime*.7);                    // slow atmosphere pulse
  col+=mix(atm, warm, pow(toward,6.))*halo*smoothstep(R-.02, R+.001, r)*breathe;

  // sunrise flare on the limb
  vec2 sp=C+normalize(L.xy)*R;
  float fd=length((uv-sp)*vec2(.35,1.));
  col+=warm*(exp(-fd*fd*900.)*.9 + exp(-fd*20.)*.18);

  col=1.-exp(-col*1.25);                               // soft tone map
  col=pow(col, vec3(.95));
  gl_FragColor=vec4(col,1.);
}`;

  function start(root) {
    const canvas = root.querySelector('[data-earth-canvas]');
    if (!canvas) return;
    const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
    if (!gl) return; // CSS fallback stays visible

    const sh = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.warn('[earth]', gl.getShaderInfoLog(s)); return null; }
      return s;
    };
    const vs = sh(gl.VERTEX_SHADER, VERT), fs = sh(gl.FRAGMENT_SHADER, FRAG);
    if (!vs || !fs) return;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(prog, 'uRes');
    const uTime = gl.getUniformLocation(prog, 'uTime');

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const t0 = performance.now() - 40000; // start mid-rotation so the first frame looks settled
    let raf = 0, visible = true;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uRes, w, h);
    };
    const draw = (now) => {
      gl.uniform1f(uTime, (now - t0) / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const loop = (now) => { draw(now); raf = requestAnimationFrame(loop); };
    const run = () => {
      cancelAnimationFrame(raf);
      resize();
      if (reduce.matches || !visible || document.hidden) { draw(performance.now()); return; }
      raf = requestAnimationFrame(loop);
    };

    new ResizeObserver(run).observe(canvas);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); }).observe(root);
    document.addEventListener('visibilitychange', run);
    reduce.addEventListener?.('change', run);
    run();
    root.classList.add('is-live');
  }

  document.querySelectorAll('[data-earth]').forEach(start);
})();
