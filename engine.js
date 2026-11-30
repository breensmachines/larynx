// Minimal WebGL2 engine: meshes, optional 4-bone skinning, orbit + endoscope cameras.
const M4 = {
  id() { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
  mul(a, b) { const o = new Float32Array(16); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + j] * b[i * 4 + k]; o[i * 4 + j] = s; } return o; },
  persp(fov, asp, n, f) { const t = 1 / Math.tan(fov / 2), m = new Float32Array(16); m[0] = t / asp; m[5] = t; m[10] = (f + n) / (n - f); m[11] = -1; m[14] = 2 * f * n / (n - f); return m; },
  lookAt(e, c, u) {
    let z = norm(sub(e, c)), x = norm(cross(u, z)), y = cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]);
  },
  trans(t) { const m = M4.id(); m[12] = t[0]; m[13] = t[1]; m[14] = t[2]; return m; },
  rot(axis, ang) { const [x, y, z] = norm(axis), c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
    return new Float32Array([t*x*x+c, t*x*y+s*z, t*x*z-s*y, 0, t*x*y-s*z, t*y*y+c, t*y*z+s*x, 0, t*x*z+s*y, t*y*z-s*x, t*z*z+c, 0, 0, 0, 0, 1]); },
  // rotate about a pivot point
  rotAbout(p, axis, ang) { return M4.mul(M4.trans(p), M4.mul(M4.rot(axis, ang), M4.trans([-p[0], -p[1], -p[2]]))); },
  apply(m, v) { return [m[0]*v[0]+m[4]*v[1]+m[8]*v[2]+m[12], m[1]*v[0]+m[5]*v[1]+m[9]*v[2]+m[13], m[2]*v[0]+m[6]*v[1]+m[10]*v[2]+m[14]]; },
  applyDir(m, v) { return [m[0]*v[0]+m[4]*v[1]+m[8]*v[2], m[1]*v[0]+m[5]*v[1]+m[9]*v[2], m[2]*v[0]+m[6]*v[1]+m[10]*v[2]]; },
};
function sub(a, b) { return [a[0]-b[0], a[1]-b[1], a[2]-b[2]]; }
function add(a, b) { return [a[0]+b[0], a[1]+b[1], a[2]+b[2]]; }
function scl(a, s) { return [a[0]*s, a[1]*s, a[2]*s]; }
function dot(a, b) { return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]; }
function cross(a, b) { return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; }
function norm(a) { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; }
function lerp3(a, b, t) { return [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t, a[2]+(b[2]-a[2])*t]; }

const VS = `#version 300 es
in vec3 aPos; in vec3 aNor; in vec4 aJ; in vec4 aW; in float aT;
uniform mat4 uP, uV; uniform mat4 uB[8]; uniform int uSkin; uniform int uBone;
out vec3 vPos; out vec3 vNor; out vec3 vWorld; out float vT;
void main(){
  vT = aT;
  mat4 S;
  if(uSkin==1){ S = aW.x*uB[int(aJ.x)] + aW.y*uB[int(aJ.y)] + aW.z*uB[int(aJ.z)] + aW.w*uB[int(aJ.w)]; }
  else { S = uB[uBone]; }
  vec4 w = S*vec4(aPos,1.0);
  vWorld = w.xyz;
  vec4 e = uV*w; vPos = e.xyz;
  vNor = mat3(uV)*mat3(S)*aNor;
  gl_Position = uP*e;
}`;
const FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNor; in vec3 vWorld; in float vT;
uniform vec3 uTint; uniform vec3 uFog; uniform vec3 uCirc; uniform vec3 uSpot;
uniform vec3 uCol; uniform float uA; uniform int uEndo; uniform float uSpec; uniform float uGloss; uniform float uFall;
uniform vec3 uClipP; uniform vec3 uClipN; uniform int uClip; uniform float uFresnel;
out vec4 o;
void main(){
  if(uClip==1 && dot(vWorld-uClipP,uClipN)>0.0) discard;
  if(uCirc.z>0.0 && length(gl_FragCoord.xy-uCirc.xy)>uCirc.z) discard;
  vec3 n = normalize(vNor);
  vec3 vd = normalize(-vPos);
  if(!gl_FrontFacing) n = -n;
  vec3 L = vd; // headlight
  float d = max(dot(n,L),0.0);
  vec3 h = normalize(L+vd);
  float s = pow(max(dot(n,h),0.0), uGloss)*uSpec;
  float att = 1.0;
  if(uEndo==1){
    float r=length(vPos); att = 1.0/(1.0+ (r*r)/(uFall*uFall));
    float ca = -normalize(vPos).z;                       // angle from the scope axis
    float spot = mix(uSpot.z, 1.0, smoothstep(uSpot.y, uSpot.x, ca));
    att *= spot;
  }
  vec3 base = mix(uCol, uTint, clamp(vT,0.0,1.0));
  vec3 col = base*(0.16+0.84*d)*att + vec3(s)*att;
  if(uEndo==1){ float r=length(vPos); col = mix(col, uFog, clamp((r-uFall*0.6)/(uFall*3.0),0.0,0.85)); }
  float a = uA;
  if(uFresnel>0.0){ a = clamp(uA + uFresnel*pow(1.0-abs(dot(n,vd)),2.0),0.0,1.0); }
  o = vec4(col, a);
}`;

class Engine {
  constructor(canvas) {
    this.c = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, preserveDrawingBuffer: true, premultipliedAlpha: false });
    if (!gl) throw new Error('WebGL2 unavailable');
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    const p = this.prog = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(p, 0, 'aPos'); gl.bindAttribLocation(p, 1, 'aNor'); gl.bindAttribLocation(p, 2, 'aJ'); gl.bindAttribLocation(p, 3, 'aW'); gl.bindAttribLocation(p, 4, 'aT');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    this.u = {};
    for (const n of ['uP', 'uV', 'uB', 'uSkin', 'uBone', 'uCol', 'uA', 'uEndo', 'uSpec', 'uGloss', 'uFall', 'uClipP', 'uClipN', 'uClip', 'uFresnel', 'uTint', 'uFog', 'uCirc', 'uSpot']) this.u[n] = gl.getUniformLocation(p, n);
    this.meshes = [];
    this.bones = []; for (let i = 0; i < 8; i++) this.bones.push(M4.id());
    this.bg = [0.06, 0.06, 0.07];
  }
  addMesh(o) {
    // o: {pos Float32Array, idx Uint32Array, nor?, joints?, weights?, color, alpha, bone, name}
    const gl = this.gl, vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const buf = (data, loc, size, type = gl.FLOAT) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, type, false, 0, 0); return b; };
    const nor = o.nor || computeNormals(o.pos, o.idx);
    const posBuf = buf(o.pos, 0, 3), norBuf = buf(nor, 1, 3);
    if (o.tint) buf(o.tint, 4, 1); else { gl.disableVertexAttribArray(4); gl.vertexAttrib1f(4, 0); }
    if (o.joints) { buf(o.joints, 2, 4); buf(o.weights, 3, 4); }
    else { gl.disableVertexAttribArray(2); gl.disableVertexAttribArray(3); gl.vertexAttrib4f(2, 0, 0, 0, 0); gl.vertexAttrib4f(3, 1, 0, 0, 0); }
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, o.idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const m = Object.assign({ vao, posBuf, norBuf, n: o.idx.length, visible: true, alpha: 1, spec: 0.25, gloss: 30, bone: 0, fresnel: 0, order: 0 }, o, { nor });
    this.meshes.push(m); return m;
  }
  resize() {
    const c = this.c, r = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, c.clientWidth * r | 0), h = Math.max(1, c.clientHeight * r | 0);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  }
  render(P, V, opt = {}) {
    const gl = this.gl, c = this.c;
    const vp = opt.vp || [0, 0, c.width, c.height];
    gl.viewport(...vp); gl.enable(gl.SCISSOR_TEST); gl.scissor(...vp);
    gl.clearColor(...(opt.bg || this.bg), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.SCISSOR_TEST);
    gl.useProgram(this.prog); gl.enable(gl.DEPTH_TEST);
    gl.uniformMatrix4fv(this.u.uP, false, P); gl.uniformMatrix4fv(this.u.uV, false, V);
    const B = new Float32Array(16 * 8); this.bones.forEach((b, i) => B.set(b, i * 16)); gl.uniformMatrix4fv(this.u.uB, false, B);
    gl.uniform1i(this.u.uEndo, opt.endo ? 1 : 0); gl.uniform3fv(this.u.uFog, opt.fog || [0,0,0]); gl.uniform3fv(this.u.uCirc, opt.circ || [0,0,0]); gl.uniform3fv(this.u.uSpot, opt.spot || [1,0,1]); gl.uniform1f(this.u.uFall, opt.fall || 40);
    gl.uniform1i(this.u.uClip, opt.clip ? 1 : 0);
    if (opt.clip) { gl.uniform3fv(this.u.uClipP, opt.clip.p); gl.uniform3fv(this.u.uClipN, opt.clip.n); }
    const vis = this.meshes.filter(m => m.visible && m.alpha > 0.001 && (!opt.only || opt.only(m)));
    const opaque = vis.filter(m => m.alpha >= 0.999 && !m.fresnel), trans = vis.filter(m => !(m.alpha >= 0.999 && !m.fresnel)).sort((a, b) => a.order - b.order);
    const draw = m => {
      gl.uniform1i(this.u.uSkin, m.joints ? 1 : 0); gl.uniform1i(this.u.uBone, m.bone);
      gl.uniform3fv(this.u.uCol, m.color); gl.uniform3fv(this.u.uTint, m.tintCol || m.color); gl.uniform1f(this.u.uA, m.alpha); gl.uniform1f(this.u.uSpec, m.spec); gl.uniform1f(this.u.uGloss, m.gloss); gl.uniform1f(this.u.uFresnel, m.fresnel);
      gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0);
    };
    gl.disable(gl.BLEND); gl.depthMask(true); gl.disable(gl.CULL_FACE);
    opaque.forEach(draw);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    for (const m of trans) {
      // two-pass: back faces then front faces, depth-write off for soft look
      gl.depthMask(false); gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.FRONT); draw(m); gl.cullFace(gl.BACK); draw(m);
      gl.disable(gl.CULL_FACE); gl.depthMask(true);
    }
    gl.disable(gl.BLEND);
  }
}
Engine.prototype.overlay = function (opt, filter, strength) {
  // draw selected meshes over the existing image as a translucent 'x-ray' layer (own depth buffer)
  const gl = this.gl, vp = opt.vp || [0, 0, this.c.width, this.c.height];
  gl.viewport(...vp); gl.enable(gl.SCISSOR_TEST); gl.scissor(...vp); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.SCISSOR_TEST);
  gl.useProgram(this.prog); gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.disable(gl.CULL_FACE);
  gl.uniform1f(this.u.uFall, opt.fall || 80);
  for (const m of this.meshes) {
    if (!m.visible || !filter(m)) continue;
    gl.uniform1i(this.u.uSkin, m.joints ? 1 : 0); gl.uniform1i(this.u.uBone, m.bone);
    gl.uniform3fv(this.u.uCol, m.xcol || m.color); gl.uniform3fv(this.u.uTint, m.xcol || m.color);
    gl.uniform1f(this.u.uA, strength * 0.35); gl.uniform1f(this.u.uFresnel, strength * 0.75);
    gl.uniform1f(this.u.uSpec, 0.15); gl.uniform1f(this.u.uGloss, 20);
    gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0);
  }
  gl.disable(gl.BLEND);
};
Engine.prototype.setPositions = function (m, pos) {
  const gl = this.gl; m.pos = pos; const nor = computeNormals(pos, m.idx);
  gl.bindBuffer(gl.ARRAY_BUFFER, m.posBuf); gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ARRAY_BUFFER, m.norBuf); gl.bufferData(gl.ARRAY_BUFFER, nor, gl.DYNAMIC_DRAW);
};
function computeNormals(p, idx) {
  const n = new Float32Array(p.length);
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const k of [a, b, c]) { n[k] += nx; n[k + 1] += ny; n[k + 2] += nz; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}
