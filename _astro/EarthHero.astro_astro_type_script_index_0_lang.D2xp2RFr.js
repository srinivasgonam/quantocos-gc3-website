function e(e){let t=e.querySelector(`[data-earth-canvas]`);if(!t)return;let n=t.getContext(`webgl`,{antialias:!1,alpha:!1,powerPreference:`low-power`});if(!n)return;let r=(e,t)=>{let r=n.createShader(e);return n.shaderSource(r,t),n.compileShader(r),n.getShaderParameter(r,n.COMPILE_STATUS)?r:(console.warn(`[earth]`,n.getShaderInfoLog(r)),null)},i=r(n.VERTEX_SHADER,`attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}`),a=r(n.FRAGMENT_SHADER,`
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
  vec2 C=vec2(0., -.5-R+.36);                         // planet top sits 36% up the hero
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
}`);if(!i||!a)return;let o=n.createProgram();if(n.attachShader(o,i),n.attachShader(o,a),n.linkProgram(o),!n.getProgramParameter(o,n.LINK_STATUS))return;n.useProgram(o);let s=n.createBuffer();n.bindBuffer(n.ARRAY_BUFFER,s),n.bufferData(n.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),n.STATIC_DRAW);let c=n.getAttribLocation(o,`p`);n.enableVertexAttribArray(c),n.vertexAttribPointer(c,2,n.FLOAT,!1,0,0);let l=n.getUniformLocation(o,`uRes`),u=n.getUniformLocation(o,`uTime`),d=window.matchMedia(`(prefers-reduced-motion: reduce)`),f=performance.now()-4e4,p=0,m=!0,h=()=>{let e=Math.min(window.devicePixelRatio||1,1.5),r=Math.max(1,Math.round(t.clientWidth*e)),i=Math.max(1,Math.round(t.clientHeight*e));(t.width!==r||t.height!==i)&&(t.width=r,t.height=i),n.viewport(0,0,r,i),n.uniform2f(l,r,i)},g=e=>{n.uniform1f(u,(e-f)/1e3),n.drawArrays(n.TRIANGLES,0,3)},_=e=>{g(e),p=requestAnimationFrame(_)},v=()=>{cancelAnimationFrame(p),h(),d.matches||!m||document.hidden?g(performance.now()):p=requestAnimationFrame(_)};new ResizeObserver(v).observe(t),new IntersectionObserver(([e])=>{m=e.isIntersecting,v()}).observe(e),document.addEventListener(`visibilitychange`,v),d.addEventListener?.(`change`,v),v(),e.classList.add(`is-live`)}document.querySelectorAll(`[data-earth]`).forEach(e);