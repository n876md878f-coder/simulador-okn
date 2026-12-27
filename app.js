(() => {
  "use strict";

  const DEG = Math.PI / 180;
  const REF_DIST = 3;
  const STORE_KEY = "okn-sim-v1";
  const SPEED_KEY = "okn-sim-speed-v1";
  const MAX_DOTS = 800;

  const DEFAULTS = {
    mode: "dots",
    direction: "yawR",
    alternate: true,
    speed: 3,
    lum: 0.15,
    density: 100,
    dotSize: 2,
    stripeWidth: 10,
    duty: 50,
    soft: 0.5,
    depth: 0,
    vortexRadial: 35,
    fixation: true,
    fixStyle: "cross",
    fixSize: 1.8,
    mask: 8,
    block: 20,
    washout: 60,
    rampIn: 5,
    rampOut: 5,
    total: 6,
    cycles: 6,
    sessionEnd: "timer",
    fadeReverse: true,
    fadeSec: 2,
    washoutBlack: true,
    pacer: false,
    beeps: true,
    stopMode: "static",
    viewMode: "screen",
    ipd: 63,
    hShift: 0,
    lensCorrect: false,
    barrel: 18,
    speedRange: "soft",
    _preset: "f1"
  };

  const PRESETS = [
    {
      id: "f0",
      name: "Fase 0 · Ojos abiertos tapados (negro total)",
      note: "Para los ejercicios de equilibrio: bloque en negro con los ojos abiertos y descanso con escena estática. Siempre junto a una pared o una esquina.",
      p: { mode: "blackout", block: 30, washout: 30, rampIn: 0, rampOut: 0, total: 5, washoutBlack: false, beeps: true }
    },
    {
      id: "f1",
      name: "Fase 1 · Muy suave (tumbado o sentado con apoyo)",
      note: "Puntos grises muy tenues y lentos con cruz de fijación. Objetivo: 0–2/10.",
      p: {}
    },
    {
      id: "f2",
      name: "Fase 2 · Suave (sentado)",
      note: "Algo más de brillo, densidad y velocidad. Objetivo: molestia de 3–4/10 como máximo.",
      p: { speed: 6, lum: 0.22, density: 180, soft: 0.4, mask: 6, block: 30, washout: 45, total: 8 }
    },
    {
      id: "f3",
      name: "Fase 3 · Vertical (sentado)",
      note: "Flujo vertical en rotación, alternando arriba y abajo.",
      p: { direction: "pitchDown", speed: 10, lum: 0.3, density: 260, soft: 0.4, mask: 6, block: 30, washout: 45, total: 10 }
    },
    {
      id: "f4",
      name: "Fase 4 · Flujo hacia delante con paralaje",
      note: "Puntos en 3D que se acercan, como al caminar por un pasillo. Sentado o de pie junto a una pared.",
      p: { direction: "surgeFwd", speed: 10, lum: 0.3, density: 300, dotSize: 1.8, soft: 0.4, mask: 6, block: 30, washout: 45, total: 10, depth: 70 }
    },
    {
      id: "f5",
      name: "Fase 5 · Avanzado (roll y más densidad)",
      note: "Solo si las fases anteriores no te dejan síntomas al día siguiente.",
      p: { direction: "rollCW", speed: 15, lum: 0.4, density: 400, dotSize: 1.8, soft: 0.3, mask: 5, block: 45, washout: 45, total: 12 }
    },
    {
      id: "st",
      name: "Rayas clásicas suaves (alternativa)",
      note: "Rayas de bordes suaves; útil para comparar con los puntos.",
      p: { mode: "stripes", speed: 8, lum: 0.25, stripeWidth: 10, soft: 0.5, mask: 6, block: 30, washout: 45, total: 8 }
    }
  ];

  const OPPOSITE = {
    yawR: "yawL", yawL: "yawR",
    pitchUp: "pitchDown", pitchDown: "pitchUp",
    heaveUp: "heaveDown", heaveDown: "heaveUp",
    swayR: "swayL", swayL: "swayR",
    diag45SE: "diag45NW", diag45NW: "diag45SE",
    diag135SW: "diag135NE", diag135NE: "diag135SW",
    rollCW: "rollCCW", rollCCW: "rollCW",
    surgeFwd: "surgeBack", surgeBack: "surgeFwd"
  };

  const DIR_LABEL = {
    yawR: "horizontal → derecha",
    yawL: "horizontal → izquierda",
    pitchDown: "vertical → abajo",
    pitchUp: "vertical → arriba",
    heaveDown: "lineal → abajo",
    heaveUp: "lineal → arriba",
    swayR: "lateral → derecha",
    swayL: "lateral → izquierda",
    diag45SE: "diagonal 45° ↘",
    diag45NW: "diagonal 45° ↖",
    diag135SW: "diagonal 135° ↙",
    diag135NE: "diagonal 135° ↗",
    rollCW: "roll horario",
    rollCCW: "roll antihorario",
    surgeFwd: "flujo hacia delante",
    surgeBack: "flujo hacia atrás",
    random: "aleatorio"
  };

  const RANDOM_POOL = Object.keys(OPPOSITE);
  const LINEAR = new Set(["surgeFwd", "surgeBack", "heaveUp", "heaveDown", "swayR", "swayL"]);
  const RANGE_DEFAULTS = {
    soft: { min: 1.5, max: 5 },
    moderate: { min: 5, max: 25 },
    high: { min: 25, max: 60 }
  };

  const $ = (id) => document.getElementById(id);

  const Mat4 = {
    create() { return new Float32Array(16); },
    identity(o) {
      o.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
      return o;
    },
    copy(o, a) { o.set(a); return o; },
    multiply(o, a, b) {
      const r = o === a || o === b ? Mat4.create() : o;
      for (let c = 0; c < 4; c++) {
        const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
        r[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
        r[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
        r[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
        r[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
      }
      if (r !== o) o.set(r);
      return o;
    },
    perspective(o, fovy, aspect, near, far) {
      const f = 1 / Math.tan(fovy / 2);
      const nf = 1 / (near - far);
      o.fill(0);
      o[0] = f / aspect;
      o[5] = f;
      o[10] = (far + near) * nf;
      o[11] = -1;
      o[14] = 2 * far * near * nf;
      return o;
    },
    translation(o, x, y, z) {
      Mat4.identity(o);
      o[12] = x; o[13] = y; o[14] = z;
      return o;
    },
    invert(o, a) {
      const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
      const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
      const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
      const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
      const b00 = a00 * a11 - a01 * a10;
      const b01 = a00 * a12 - a02 * a10;
      const b02 = a00 * a13 - a03 * a10;
      const b03 = a01 * a12 - a02 * a11;
      const b04 = a01 * a13 - a03 * a11;
      const b05 = a02 * a13 - a03 * a12;
      const b06 = a20 * a31 - a21 * a30;
      const b07 = a20 * a32 - a22 * a30;
      const b08 = a20 * a33 - a23 * a30;
      const b09 = a21 * a32 - a22 * a31;
      const b10 = a21 * a33 - a23 * a31;
      const b11 = a22 * a33 - a23 * a32;
      let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
      if (!det) return Mat4.identity(o);
      det = 1 / det;
      o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
      o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
      o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
      o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
      o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
      o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
      o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
      o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
      o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
      o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
      o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
      o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
      o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
      o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
      o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
      o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
      return o;
    },
    rotateX(o, a, rad) {
      const c = Math.cos(rad), s = Math.sin(rad);
      const r = Mat4.create();
      Mat4.identity(r);
      r[5] = c; r[6] = s; r[9] = -s; r[10] = c;
      return Mat4.multiply(o, a, r);
    },
    rotateY(o, a, rad) {
      const c = Math.cos(rad), s = Math.sin(rad);
      const r = Mat4.create();
      Mat4.identity(r);
      r[0] = c; r[2] = -s; r[8] = s; r[10] = c;
      return Mat4.multiply(o, a, r);
    },
    rotateZ(o, a, rad) {
      const c = Math.cos(rad), s = Math.sin(rad);
      const r = Mat4.create();
      Mat4.identity(r);
      r[0] = c; r[1] = s; r[4] = -s; r[5] = c;
      return Mat4.multiply(o, a, r);
    }
  };

  function loadSettings() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORE_KEY));
      if (raw && typeof raw === "object") return Object.assign({}, DEFAULTS, raw);
    } catch (_) {}
    return Object.assign({}, DEFAULTS);
  }

  function saveSettings() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (_) {}
  }

  function loadSpeedCustom() {
    try {
      const raw = JSON.parse(localStorage.getItem(SPEED_KEY));
      if (raw && typeof raw === "object") {
        return {
          soft: Object.assign({}, RANGE_DEFAULTS.soft, raw.soft),
          moderate: Object.assign({}, RANGE_DEFAULTS.moderate, raw.moderate),
          high: Object.assign({}, RANGE_DEFAULTS.high, raw.high)
        };
      }
    } catch (_) {}
    return {
      soft: Object.assign({}, RANGE_DEFAULTS.soft),
      moderate: Object.assign({}, RANGE_DEFAULTS.moderate),
      high: Object.assign({}, RANGE_DEFAULTS.high)
    };
  }

  function saveSpeedCustom() {
    try { localStorage.setItem(SPEED_KEY, JSON.stringify(speedCustom)); } catch (_) {}
  }

  let S = loadSettings();
  let speedCustom = loadSpeedCustom();
  let presetIndex = Math.max(0, PRESETS.findIndex((p) => p.id === (S._preset || "f1")));

  const session = {
    state: "idle",
    phase: "block",
    phaseT: 0,
    elapsed: 0,
    dir: S.direction,
    gain: 0,
    angle: 0,
    offset: [0, 0, 0],
    cyclesDone: 0,
    kind: "normal",
    aligning: false,
    fade: 1,
    reverseArmed: false
  };

  let lastStopAt = 0;
  let audioCtx = null;
  let xrSession = null;
  let xrRef = null;
  let xrLayer = null;
  let holdStartAt = 0;
  let presetCooldown = 0;
  const prevButtons = new Map();

  const canvas = $("gl");
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false, xrCompatible: true })
    || canvas.getContext("webgl", { antialias: true, alpha: false, xrCompatible: true })
    || canvas.getContext("experimental-webgl", { antialias: true, alpha: false, xrCompatible: true });

  if (!gl) {
    $("glError").classList.add("show");
    return;
  }
  gl.disable(gl.DEPTH_TEST);

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(sh) || "shader");
    }
    return sh;
  }

  function program(vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(p) || "program");
    }
    return p;
  }

  const dotProg = program(
    `
    attribute vec3 aBase;
    attribute vec2 aCorner;
    attribute float aLayer;
    uniform mat4 uProj;
    uniform mat4 uView;
    uniform mat4 uModel;
    uniform vec3 uOffset;
    uniform vec3 uCam;
    uniform float uLinear;
    uniform float uWrap;
    uniform float uSize;
    uniform float uDepth;
    uniform float uRef;
    uniform float uMaskA;
    uniform float uMaskB;
    uniform vec3 uFwd;
    uniform float uVortex;
    uniform float uRadial;
    uniform float uTime;
    varying vec2 vUv;
    varying float vAlpha;
    void main() {
      vec3 p = aBase;
      if (uVortex > 0.5) {
        float ang = uTime * 0.15;
        float c = cos(ang), s = sin(ang);
        p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
        float wave = sin(uTime * 0.7 + aLayer * 6.28318);
        p.xy *= 1.0 + uRadial * 0.18 * wave;
      }
      if (uLinear > 0.5) {
        p = mod(p + uOffset + vec3(uWrap), vec3(2.0 * uWrap)) - vec3(uWrap);
      }
      vec4 world = uModel * vec4(p, 1.0);
      float dist = max(length(world.xyz - uCam), 0.2);
      float size = uSize * mix(1.0, clamp(uRef / dist, 0.45, 1.8), uDepth);
      float fade = 1.0;
      if (uLinear > 0.5) {
        float e = max(max(abs(p.x), abs(p.y)), abs(p.z));
        fade *= 1.0 - smoothstep(0.75 * uWrap, uWrap, e);
        fade *= smoothstep(0.45, 1.2, dist);
      }
      vec3 dir = normalize(world.xyz - uCam);
      float m = 1.0 - smoothstep(uMaskA, uMaskB, dot(dir, uFwd));
      vec4 view = uView * world;
      view.xy += aCorner * size;
      gl_Position = uProj * view;
      vUv = aCorner;
      vAlpha = fade * m;
    }
    `,
    `
    precision mediump float;
    uniform float uLum;
    uniform float uSoft;
    uniform float uGain;
    varying vec2 vUv;
    varying float vAlpha;
    void main() {
      float r = length(vUv);
      if (r > 1.0) discard;
      float inner = clamp(1.0 - uSoft, 0.0, 0.97);
      float k = 1.0 - smoothstep(inner, 1.0, r);
      float l = uLum * k * vAlpha * uGain;
      gl_FragColor = vec4(vec3(l), 1.0);
    }
    `
  );

  const stripeProg = program(
    `
    attribute vec2 aPos;
    varying vec2 vNdc;
    void main() {
      vNdc = aPos;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
    `,
    `
    precision mediump float;
    uniform mat4 uInvProj;
    uniform mat4 uInvView;
    uniform vec3 uCam;
    uniform float uPattern;
    uniform float uPeriod;
    uniform float uPhase;
    uniform float uLum;
    uniform float uSoft;
    uniform float uGain;
    uniform float uDuty;
    uniform float uMaskA;
    uniform float uMaskB;
    uniform vec3 uFwd;
    uniform float uDiag;
    varying vec2 vNdc;
    void main() {
      vec4 view = uInvProj * vec4(vNdc, 1.0, 1.0);
      vec3 ray = normalize((uInvView * vec4(normalize(view.xyz / view.w), 0.0)).xyz);
      vec3 d = ray;
      float u;
      float fade = 1.0;
      if (uPattern < 0.5) u = degrees(atan(d.x, -d.z));
      else if (uPattern < 1.5) u = degrees(atan(d.y, -d.z));
      else if (uPattern < 2.5) u = degrees(atan(d.y, d.x));
      else if (uPattern < 3.5) {
        float z = 3.0 * (-d.z) / max(length(d.xy), 1e-3);
        u = z + uPhase;
        fade = 1.0 - smoothstep(6.0, 14.0, abs(z));
      } else if (uPattern < 4.5) {
        float y = 3.0 * d.y / max(length(d.xz), 1e-3);
        u = y + uPhase;
        fade = 1.0 - smoothstep(6.0, 14.0, abs(y));
      } else if (uPattern < 5.5) {
        float x = 3.0 * d.x / max(length(d.yz), 1e-3);
        u = x + uPhase;
        fade = 1.0 - smoothstep(6.0, 14.0, abs(x));
      } else {
        float yaw = degrees(atan(d.x, -d.z));
        float pitch = degrees(atan(d.y, -d.z));
        float a = uDiag;
        u = yaw * cos(a) + pitch * sin(a);
      }
      float x = fract((u + uPhase * step(uPattern, 2.5) + uPhase * step(5.5, uPattern)) / max(uPeriod, 0.001));
      float e = max(uSoft * 0.22, 0.012);
      float duty = clamp(uDuty, 0.1, 0.9);
      float s = smoothstep(0.0, e, x) * (1.0 - smoothstep(duty - e, duty + e, x));
      if (x > duty) s = 0.0;
      float m = 1.0 - smoothstep(uMaskA, uMaskB, dot(normalize(d), uFwd));
      gl_FragColor = vec4(vec3(uLum * s * fade * m * uGain), 1.0);
    }
    `
  );

  const fixProg = program(
    `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = aPos;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
    `,
    `
    precision mediump float;
    uniform vec2 uCenter;
    uniform vec2 uScale;
    uniform float uStyle;
    uniform float uSize;
    uniform float uBreath;
    uniform float uGain;
    varying vec2 vUv;
    void main() {
      vec2 p = (vUv - uCenter) / uScale;
      float r = length(p);
      float size = uSize * mix(1.0, uBreath, step(2.5, uStyle));
      float a = 0.0;
      vec3 col = vec3(1.0, 0.69, 0.0);
      if (uStyle < 0.5) {
        float arm = size;
        float th = size * 0.16;
        float hx = step(abs(p.y), th) * step(abs(p.x), arm);
        float vy = step(abs(p.x), th) * step(abs(p.y), arm);
        a = max(hx, vy);
      } else if (uStyle < 1.5) {
        a = 1.0 - smoothstep(size * 0.28, size * 0.42, r);
      } else if (uStyle < 2.5) {
        float disc = 1.0 - smoothstep(size * 0.16, size * 0.26, r);
        float ring = smoothstep(size * 0.62, size * 0.7, r) * (1.0 - smoothstep(size * 0.82, size * 0.92, r));
        float hx = step(abs(p.y), size * 0.05) * step(abs(p.x), size) * step(size * 0.28, abs(p.x));
        float vy = step(abs(p.x), size * 0.05) * step(abs(p.y), size) * step(size * 0.28, abs(p.y));
        a = max(disc, max(ring, max(hx, vy)));
      } else {
        float disc = 1.0 - smoothstep(size * 0.18, size * 0.3, r);
        float ring = smoothstep(size * 0.7, size * 0.78, r) * (1.0 - smoothstep(size * 0.9, size * 1.0, r));
        a = max(disc, ring);
      }
      if (a < 0.02) discard;
      gl_FragColor = vec4(col * a * uGain, 1.0);
    }
    `
  );

  const gridProg = program(
    `
    attribute vec3 aPos;
    uniform mat4 uProj;
    uniform mat4 uView;
    void main() { gl_Position = uProj * uView * vec4(aPos, 1.0); }
    `,
    `
    precision mediump float;
    void main() { gl_FragColor = vec4(0.16, 0.22, 0.18, 1.0); }
    `
  );

  const postProg = program(
    `
    attribute vec2 aPos;
    varying vec2 vUv;
    uniform vec2 uOffset;
    uniform vec2 uScale;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos * uScale + uOffset, 0.0, 1.0);
    }
    `,
    `
    precision mediump float;
    uniform sampler2D uTex;
    uniform float uBarrel;
    varying vec2 vUv;
    void main() {
      vec2 c = vUv * 2.0 - 1.0;
      float r2 = dot(c, c);
      vec2 d = c * (1.0 + uBarrel * r2 + uBarrel * 0.22 * r2 * r2);
      vec2 uv = d * 0.5 + 0.5;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
        gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
        return;
      }
      gl_FragColor = texture2D(uTex, uv);
    }
    `
  );

  function loc(prog, name) { return gl.getUniformLocation(prog, name); }
  function attr(prog, name) { return gl.getAttribLocation(prog, name); }

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

  const dotBuf = gl.createBuffer();
  const DOT_STRIDE = 6;
  const dotData = new Float32Array(MAX_DOTS * 4 * DOT_STRIDE);
  const corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  const bases = [];

  function randFactory(seed) {
    let t = seed;
    return () => {
      t = (t * 16807) % 2147483647;
      return t / 2147483647;
    };
  }

  function rebuildDots() {
    const rnd = randFactory(12345);
    bases.length = 0;
    const depthAmt = S.depth / 100;
    const dir = resolvedDir(S.direction);
    const linear = LINEAR.has(dir) || depthAmt > 0.001;
    for (let i = 0; i < MAX_DOTS; i++) {
      let x, y, z, layer;
      if (linear) {
        x = (rnd() * 2 - 1) * 9;
        y = (rnd() * 2 - 1) * 9;
        z = (rnd() * 2 - 1) * 9;
        layer = rnd();
        if (depthAmt > 0.001) {
          const near = mix(9, 3.2, depthAmt);
          const far = mix(9, 14, depthAmt);
          const dist = mix(near, far, rnd());
          const u = rnd() * 2 - 1;
          const th = rnd() * Math.PI * 2;
          const s = Math.sqrt(Math.max(0, 1 - u * u));
          x = dist * s * Math.cos(th);
          y = dist * u;
          z = -Math.abs(dist * s * Math.sin(th)) - 0.4;
          if (rnd() > 0.5) z = -z;
          layer = (dist - near) / Math.max(0.001, far - near);
        }
      } else {
        const u = rnd() * 2 - 1;
        const th = rnd() * Math.PI * 2;
        const s = Math.sqrt(Math.max(0, 1 - u * u));
        x = 10 * s * Math.cos(th);
        y = 10 * u;
        z = 10 * s * Math.sin(th);
        layer = 0.5;
      }
      bases.push([x, y, z, layer]);
    }
    uploadDots();
  }

  function mix(a, b, t) { return a + (b - a) * t; }

  function uploadDots() {
    const n = Math.min(MAX_DOTS, Math.round(S.density * ((LINEAR.has(session.dir) || S.depth > 0) ? 2.2 : 1)));
    for (let i = 0; i < n; i++) {
      const b = bases[i];
      for (let k = 0; k < 4; k++) {
        const o = (i * 4 + k) * DOT_STRIDE;
        dotData[o] = b[0];
        dotData[o + 1] = b[1];
        dotData[o + 2] = b[2];
        dotData[o + 3] = corners[k][0];
        dotData[o + 4] = corners[k][1];
        dotData[o + 5] = b[3];
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, dotBuf);
    gl.bufferData(gl.ARRAY_BUFFER, dotData.subarray(0, n * 4 * DOT_STRIDE), gl.DYNAMIC_DRAW);
    dotCount = n;
  }

  let dotCount = 0;
  const dotIndex = gl.createBuffer();
  const idx = [];
  for (let i = 0; i < MAX_DOTS; i++) {
    const b = i * 4;
    idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, dotIndex);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);

  const gridBuf = gl.createBuffer();
  const gridVerts = [];
  for (let i = -10; i <= 10; i++) {
    gridVerts.push(-10, -1.3, i, 10, -1.3, i);
    gridVerts.push(i, -1.3, -10, i, -1.3, 10);
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gridBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(gridVerts), gl.STATIC_DRAW);

  let fbo = null, fboTex = null, fboW = 0, fboH = 0;
  function ensureFbo(w, h) {
    w = Math.max(2, w | 0);
    h = Math.max(2, h | 0);
    if (fbo && fboW === w && fboH === h) return;
    if (fboTex) gl.deleteTexture(fboTex);
    if (fbo) gl.deleteFramebuffer(fbo);
    fboTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, fboTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    fboW = w; fboH = h;
  }

  const proj = Mat4.create();
  const view = Mat4.create();
  const model = Mat4.create();
  const invProj = Mat4.create();
  const invView = Mat4.create();
  const tmp = Mat4.create();

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(window.innerWidth * dpr));
    const h = Math.max(1, Math.floor(window.innerHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
  }

  function currentRange() {
    return speedCustom[S.speedRange] || speedCustom.soft;
  }

  function levelValue(level) {
    const r = currentRange();
    return r.min + (r.max - r.min) * ((level - 1) / 4);
  }

  function rangeForSpeed(speed) {
    if (speed <= 5) return "soft";
    if (speed <= 25) return "moderate";
    return "high";
  }

  function resolvedDir(dir) {
    if (dir === "random") return session.dir === "random" ? "yawR" : session.dir;
    return dir;
  }

  function pickRandomDir(except) {
    let d = RANDOM_POOL[Math.floor(Math.random() * RANDOM_POOL.length)];
    if (except && RANDOM_POOL.length > 1) {
      let guard = 0;
      while (d === except && guard++ < 8) d = RANDOM_POOL[Math.floor(Math.random() * RANDOM_POOL.length)];
    }
    return d;
  }

  function patternFor(dir, mode) {
    if (mode === "pinwheel") return 2;
    if (dir === "yawR" || dir === "yawL") return 0;
    if (dir === "pitchUp" || dir === "pitchDown") return 1;
    if (dir === "rollCW" || dir === "rollCCW") return 2;
    if (dir === "surgeFwd" || dir === "surgeBack") return 3;
    if (dir === "heaveUp" || dir === "heaveDown") return 4;
    if (dir === "swayR" || dir === "swayL") return 5;
    if (dir.startsWith("diag")) return 6;
    return 0;
  }

  function diagAngle(dir) {
    if (dir === "diag45SE" || dir === "diag45NW") return 45 * DEG;
    if (dir === "diag135SW" || dir === "diag135NE") return 135 * DEG;
    return 0;
  }

  function dirSign(dir) {
    if (dir === "yawR" || dir === "pitchDown" || dir === "rollCW" || dir === "heaveDown" || dir === "swayR" || dir === "surgeFwd" || dir === "diag45SE" || dir === "diag135SW") return 1;
    return -1;
  }

  function maskPair() {
    if (S.mask <= 0) return [2, 3];
    return [Math.cos((S.mask + 3) * DEG), Math.cos(S.mask * DEG)];
  }

  function unlockAudio() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === "suspended") audioCtx.resume();
    } catch (_) {}
  }

  function beep(freq = 520, dur = 0.18, gain = 0.06) {
    if (!S.beeps || !audioCtx) return;
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    g.gain.value = 0;
    o.connect(g).connect(audioCtx.destination);
    const t = audioCtx.currentTime;
    g.gain.linearRampToValueAtTime(gain, t + 0.02);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  function sessionLimitReached() {
    if (session.kind === "quick") return session.elapsed >= 15;
    if (S.sessionEnd === "loop") return false;
    if (S.sessionEnd === "cycles") return session.cyclesDone >= S.cycles;
    return session.elapsed >= S.total * 60;
  }

  function startSession(kind = "normal") {
    unlockAudio();
    session.kind = kind;
    session.state = "running";
    session.phase = "block";
    session.phaseT = 0;
    session.elapsed = 0;
    session.cyclesDone = 0;
    session.gain = 0;
    session.angle = 0;
    session.offset = [0, 0, 0];
    session.aligning = false;
    session.fade = 1;
    session.reverseArmed = false;
    session.dir = S.direction === "random" ? pickRandomDir() : S.direction;
    if (kind === "quick") session.dir = "rollCW";
    if (kind !== "quick" && (S.mode === "vortex" || S.mode === "pinwheel") && session.dir !== "rollCCW") {
      session.dir = S.direction === "rollCCW" ? "rollCCW" : "rollCW";
    }
    document.body.classList.add("session-live");
    document.body.classList.remove("aligning");
    hidePanel(true);
    beep(660);
    updateHud();
    enterFullscreen();
    if (S.viewMode === "sbs") document.body.classList.add("sbs-live");
  }

  function emergencyStop(reason) {
    if (session.state !== "running" && !session.aligning) {
      if (session.state === "running") return;
    }
    if (session.state === "running") {
      lastStopAt = performance.now();
      session.state = "stopped";
      session.gain = 0;
      session.aligning = false;
      document.body.classList.remove("aligning", "session-live", "sbs-live");
      hidePanel(false);
      beep(300, 0.3, 0.05);
      updateHud(reason);
    }
  }

  function finishSession() {
    session.state = "done";
    session.gain = 0;
    session.aligning = false;
    document.body.classList.remove("aligning", "session-live", "sbs-live");
    hidePanel(false);
    beep(440, 0.25);
    setTimeout(() => beep(660, 0.25), 300);
    updateHud();
  }

  function hidePanel(hide) {
    $("panel").classList.toggle("hidden", hide);
    $("toggle").textContent = hide ? "Mostrar panel" : "Ocultar panel";
    document.body.classList.toggle("panel-open", !hide);
  }

  async function enterFullscreen() {
    const el = document.documentElement;
    try {
      if (!document.fullscreenElement && el.requestFullscreen) await el.requestFullscreen();
      else if (!document.webkitFullscreenElement && el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    } catch (_) {}
  }

  function exitFullscreen() {
    try {
      if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
      else if (document.webkitFullscreenElement && document.webkitExitFullscreen) document.webkitExitFullscreen();
    } catch (_) {}
  }

  function setAlign(on) {
    session.aligning = !!on;
    document.body.classList.toggle("aligning", session.aligning);
    if (session.aligning) {
      hidePanel(true);
      document.body.classList.add("sbs-live");
    }
  }

  function applyMotion(dt) {
    if (session.aligning) return;
    const speed = (session.kind === "quick" ? 30 : S.speed) * session.gain * session.fade;
    const dir = session.dir;
    const linearSpeed = speed * DEG * REF_DIST * dt;
    const useDepthFlow = S.depth > 0 && S.mode !== "vortex" && S.mode !== "pinwheel" && S.mode !== "stripes";
    if (LINEAR.has(dir) || useDepthFlow) {
      if (dir === "surgeFwd") session.offset[2] += linearSpeed;
      else if (dir === "surgeBack") session.offset[2] -= linearSpeed;
      else if (dir === "heaveDown") session.offset[1] -= linearSpeed;
      else if (dir === "heaveUp") session.offset[1] += linearSpeed;
      else if (dir === "swayR" || dir === "yawR") session.offset[0] += linearSpeed;
      else if (dir === "swayL" || dir === "yawL") session.offset[0] -= linearSpeed;
      else if (dir === "pitchDown") session.offset[1] -= linearSpeed;
      else if (dir === "pitchUp") session.offset[1] += linearSpeed;
      else if (dir === "diag45SE") { session.offset[0] += linearSpeed * 0.707; session.offset[1] -= linearSpeed * 0.707; }
      else if (dir === "diag45NW") { session.offset[0] -= linearSpeed * 0.707; session.offset[1] += linearSpeed * 0.707; }
      else if (dir === "diag135SW") { session.offset[0] -= linearSpeed * 0.707; session.offset[1] -= linearSpeed * 0.707; }
      else if (dir === "diag135NE") { session.offset[0] += linearSpeed * 0.707; session.offset[1] += linearSpeed * 0.707; }
      else session.angle += dirSign(dir) * speed * DEG * dt;
    } else {
      session.angle += dirSign(dir) * speed * DEG * dt;
    }
  }

  function switchDirection() {
    if (session.kind === "quick") {
      session.dir = session.dir === "rollCW" ? "rollCCW" : "rollCW";
    } else if (S.direction === "random") {
      session.dir = pickRandomDir(session.dir);
    } else if (S.alternate) {
      session.dir = OPPOSITE[session.dir] || session.dir;
    }
    session.angle = 0;
    session.offset = [0, 0, 0];
  }

  function updateSession(dt) {
    const blackout = (session.kind !== "quick") && S.mode === "blackout";
    if (session.state !== "running") {
      session.gain = 0;
      return;
    }
    if (session.aligning) {
      session.gain = 0;
      return;
    }
    session.elapsed += dt;
    session.phaseT += dt;
    const blockLen = session.kind === "quick" ? 7.5 : S.block;
    const wash = session.kind === "quick" ? 0 : S.washout;
    const fadeOn = session.kind === "quick" ? false : S.fadeReverse;
    const fadeSec = Math.max(0.2, S.fadeSec);

    if (session.phase === "block") {
      let g = 1;
      if (session.kind !== "quick") {
        const inR = S.rampIn > 0 ? Math.min(1, session.phaseT / S.rampIn) : 1;
        const outR = S.rampOut > 0 ? Math.max(0, (blockLen - session.phaseT) / S.rampOut) : 1;
        g = Math.min(inR, outR);
      }
      if (fadeOn && session.phaseT > blockLen - fadeSec) {
        g *= Math.max(0, (blockLen - session.phaseT) / fadeSec);
      }
      session.gain = blackout ? 0 : Math.max(0, g);
      session.fade = 1;
      if (session.phaseT >= blockLen) {
        session.cyclesDone += 1;
        if (sessionLimitReached()) { finishSession(); return; }
        if (wash > 0) {
          session.phase = "rest";
          session.phaseT = 0;
          session.gain = 0;
          beep(440);
        } else {
          switchDirection();
          session.phaseT = 0;
          beep(660);
        }
      }
    } else {
      session.gain = 0;
      if (session.phaseT >= wash) {
        if (sessionLimitReached()) { finishSession(); return; }
        session.phase = "block";
        session.phaseT = 0;
        switchDirection();
        beep(660);
      }
    }
    applyMotion(dt);
  }

  function buildModel() {
    Mat4.identity(model);
    const dir = session.dir;
    const useLinear = LINEAR.has(dir) || (S.depth > 0 && S.mode !== "vortex");
    if (useLinear) return;
    if (dir === "yawR" || dir === "yawL") Mat4.rotateY(model, model, session.angle);
    else if (dir === "pitchUp" || dir === "pitchDown") Mat4.rotateX(model, model, session.angle);
    else if (dir === "rollCW" || dir === "rollCCW" || S.mode === "vortex") Mat4.rotateZ(model, model, session.angle);
    else if (dir.startsWith("diag")) {
      const a = diagAngle(dir);
      Mat4.rotateZ(model, model, a);
      Mat4.rotateX(model, model, session.angle);
      Mat4.rotateZ(model, model, -a);
    }
  }

  function drawScene(projM, viewM, cam, viewport) {
    gl.viewport(viewport[0], viewport[1], viewport[2], viewport[3]);
    const stoppedBlack = session.state === "stopped" && S.stopMode === "black";
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (stoppedBlack) return;

    const showStatic = session.state !== "running" || session.phase === "rest" && !S.washoutBlack || session.aligning;
    const showQuick = session.kind === "quick" && session.state === "running" && !session.aligning;
    const showStim = showQuick || (session.state === "running" && session.phase === "block" && !session.aligning && S.mode !== "blackout");

    if ((session.state !== "running" && S.stopMode === "static") || (session.phase === "rest" && !S.washoutBlack && session.state === "running")) {
      gl.useProgram(gridProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, gridBuf);
      const ap = attr(gridProg, "aPos");
      gl.enableVertexAttribArray(ap);
      gl.vertexAttribPointer(ap, 3, gl.FLOAT, false, 0, 0);
      gl.uniformMatrix4fv(loc(gridProg, "uProj"), false, projM);
      gl.uniformMatrix4fv(loc(gridProg, "uView"), false, viewM);
      gl.drawArrays(gl.LINES, 0, gridVerts.length / 3);
    }

    const mode = session.kind === "quick" ? "dots" : S.mode;
    const lum = session.kind === "quick" ? 1 : S.lum;
    const soft = session.kind === "quick" ? 0 : S.soft;
    const [maskA, maskB] = maskPair();
    const gain = session.aligning ? 0 : session.gain;

    if ((showStim || showQuick) && (mode === "stripes" || mode === "pinwheel")) {
      Mat4.invert(invProj, projM);
      Mat4.invert(invView, viewM);
      gl.useProgram(stripeProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      const ap = attr(stripeProg, "aPos");
      gl.enableVertexAttribArray(ap);
      gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
      gl.uniformMatrix4fv(loc(stripeProg, "uInvProj"), false, invProj);
      gl.uniformMatrix4fv(loc(stripeProg, "uInvView"), false, invView);
      gl.uniform3f(loc(stripeProg, "uCam"), cam[0], cam[1], cam[2]);
      const pat = patternFor(session.dir, mode);
      gl.uniform1f(loc(stripeProg, "uPattern"), pat);
      const period = pat >= 3 && pat <= 5 ? 2 * REF_DIST * Math.tan(S.stripeWidth * DEG / 2) * 2 : 2 * S.stripeWidth;
      gl.uniform1f(loc(stripeProg, "uPeriod"), period);
      const phase = LINEAR.has(session.dir)
        ? (session.dir === "heaveUp" || session.dir === "heaveDown" ? -session.offset[1] : session.dir === "swayR" || session.dir === "swayL" ? session.offset[0] : session.offset[2])
        : session.angle / DEG;
      gl.uniform1f(loc(stripeProg, "uPhase"), phase);
      gl.uniform1f(loc(stripeProg, "uLum"), lum);
      gl.uniform1f(loc(stripeProg, "uSoft"), soft);
      gl.uniform1f(loc(stripeProg, "uGain"), gain);
      gl.uniform1f(loc(stripeProg, "uDuty"), S.duty / 100);
      gl.uniform1f(loc(stripeProg, "uMaskA"), maskA);
      gl.uniform1f(loc(stripeProg, "uMaskB"), maskB);
      gl.uniform3f(loc(stripeProg, "uFwd"), 0, 0, -1);
      gl.uniform1f(loc(stripeProg, "uDiag"), diagAngle(session.dir));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    if ((showStim || showQuick) && (mode === "dots" || mode === "vortex")) {
      buildModel();
      gl.useProgram(dotProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, dotBuf);
      const aBase = attr(dotProg, "aBase");
      const aCorner = attr(dotProg, "aCorner");
      const aLayer = attr(dotProg, "aLayer");
      gl.enableVertexAttribArray(aBase);
      gl.enableVertexAttribArray(aCorner);
      gl.enableVertexAttribArray(aLayer);
      gl.vertexAttribPointer(aBase, 3, gl.FLOAT, false, DOT_STRIDE * 4, 0);
      gl.vertexAttribPointer(aCorner, 2, gl.FLOAT, false, DOT_STRIDE * 4, 12);
      gl.vertexAttribPointer(aLayer, 1, gl.FLOAT, false, DOT_STRIDE * 4, 20);
      gl.uniformMatrix4fv(loc(dotProg, "uProj"), false, projM);
      gl.uniformMatrix4fv(loc(dotProg, "uView"), false, viewM);
      gl.uniformMatrix4fv(loc(dotProg, "uModel"), false, model);
      const linear = LINEAR.has(session.dir) || S.depth > 0 ? 1 : 0;
      gl.uniform1f(loc(dotProg, "uLinear"), linear);
      gl.uniform3f(loc(dotProg, "uOffset"), session.offset[0], session.offset[1], session.offset[2]);
      gl.uniform3f(loc(dotProg, "uCam"), cam[0], cam[1], cam[2]);
      gl.uniform1f(loc(dotProg, "uWrap"), 9);
      const radius = linear ? 9 : 10;
      const size = 2 * radius * Math.tan(((session.kind === "quick" ? 1.6 : S.dotSize) * DEG) / 2);
      gl.uniform1f(loc(dotProg, "uSize"), size);
      gl.uniform1f(loc(dotProg, "uDepth"), Math.min(0.7, S.depth / 100));
      gl.uniform1f(loc(dotProg, "uRef"), REF_DIST);
      gl.uniform1f(loc(dotProg, "uMaskA"), maskA);
      gl.uniform1f(loc(dotProg, "uMaskB"), maskB);
      gl.uniform3f(loc(dotProg, "uFwd"), 0, 0, -1);
      gl.uniform1f(loc(dotProg, "uVortex"), mode === "vortex" ? 1 : 0);
      gl.uniform1f(loc(dotProg, "uRadial"), S.vortexRadial / 100);
      gl.uniform1f(loc(dotProg, "uTime"), session.aligning ? 0 : session.elapsed);
      gl.uniform1f(loc(dotProg, "uLum"), lum);
      gl.uniform1f(loc(dotProg, "uSoft"), soft);
      gl.uniform1f(loc(dotProg, "uGain"), Math.max(gain, session.aligning ? 0 : gain));
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, dotIndex);
      gl.drawElements(gl.TRIANGLES, dotCount * 6, gl.UNSIGNED_SHORT, 0);
    }

    const showFix = session.aligning || ((S.fixation || session.kind === "quick") && !(session.state === "stopped" && S.stopMode === "black") && (session.state !== "running" || session.phase === "block" || session.kind === "quick"));
    const showPacer = session.state === "running" && session.phase === "rest" && S.pacer;
    if (showFix || showPacer) {
      gl.useProgram(fixProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      const ap = attr(fixProg, "aPos");
      gl.enableVertexAttribArray(ap);
      gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
      const aspect = viewport[2] / Math.max(1, viewport[3]);
      gl.uniform2f(loc(fixProg, "uCenter"), 0, 0);
      gl.uniform2f(loc(fixProg, "uScale"), 1 / Math.max(aspect, 0.0001) * aspect, 1);
      // keep circular: scale x by aspect so size is in ndc-y units
      gl.uniform2f(loc(fixProg, "uScale"), aspect >= 1 ? 1 / aspect : 1, aspect >= 1 ? 1 : aspect);
      const styleMap = { cross: 0, dot: 1, reticle: 2, breath: 3 };
      const style = session.kind === "quick" || session.aligning ? 0 : (styleMap[S.fixStyle] ?? 0);
      gl.uniform1f(loc(fixProg, "uStyle"), showPacer && !showFix ? 3 : style);
      const sizeNdc = Math.tan((S.fixSize * DEG) / 2) / Math.tan((75 * DEG) / 2);
      gl.uniform1f(loc(fixProg, "uSize"), Math.max(0.03, sizeNdc * 1.6));
      const breathT = (session.phase === "rest" ? session.phaseT : performance.now() / 1000) % 10;
      const breath = 0.75 + 0.35 * (breathT < 4 ? breathT / 4 : 1 - (breathT - 4) / 6);
      gl.uniform1f(loc(fixProg, "uBreath"), breath);
      gl.uniform1f(loc(fixProg, "uGain"), 1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  function screenCamera(aspect) {
    Mat4.perspective(proj, 75 * DEG, aspect, 0.05, 80);
    Mat4.identity(view);
    return [0, 0, 0];
  }

  function drawEyeTo(targetFbo, w, h, eyeShift, projM, baseView) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, targetFbo);
    Mat4.translation(tmp, -eyeShift, 0, 0);
    Mat4.multiply(view, tmp, baseView);
    const cam = [eyeShift, 0, 0];
    drawScene(projM, view, cam, [0, 0, w, h]);
  }

  function blitEye(tex, x, y, w, h, barrel) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, xrSession ? xrLayer.framebuffer : null);
    gl.viewport(x, y, w, h);
    gl.useProgram(postProg);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    const ap = attr(postProg, "aPos");
    gl.enableVertexAttribArray(ap);
    gl.vertexAttribPointer(ap, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(loc(postProg, "uOffset"), 0, 0);
    gl.uniform2f(loc(postProg, "uScale"), 1, 1);
    gl.uniform1f(loc(postProg, "uBarrel"), barrel);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(loc(postProg, "uTex"), 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function renderMono() {
    resize();
    const w = canvas.width, h = canvas.height;
    const aspect = w / Math.max(1, h);
    const cam = screenCamera(aspect);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    drawScene(proj, view, cam, [0, 0, w, h]);
  }

  function renderSbs() {
    resize();
    const w = canvas.width, h = canvas.height;
    const half = Math.floor(w / 2);
    const aspect = half / Math.max(1, h);
    Mat4.perspective(proj, 75 * DEG, aspect, 0.05, 80);
    Mat4.identity(tmp);
    const ipd = S.ipd / 1000;
    const shift = (S.hShift / 100) * ipd;
    const barrel = S.lensCorrect ? S.barrel / 100 : 0;
    ensureFbo(half, h);
    drawEyeTo(fbo, half, h, -ipd / 2 + shift, proj, tmp);
    const leftTex = fboTex;
    // Need two textures if we blit after second draw overwrites. Draw left, blit, draw right, blit.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    blitEye(leftTex, 0, 0, half, h, barrel);
    drawEyeTo(fbo, half, h, ipd / 2 + shift, proj, tmp);
    blitEye(fboTex, half, 0, w - half, h, barrel);
  }

  function renderXR(frame) {
    const pose = frame.getViewerPose(xrRef);
    gl.bindFramebuffer(gl.FRAMEBUFFER, xrLayer.framebuffer);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (!pose) return;
    for (const viewXr of pose.views) {
      const vp = xrLayer.getViewport(viewXr);
      Mat4.copy(proj, viewXr.projectionMatrix);
      Mat4.copy(view, viewXr.transform.inverse.matrix);
      const p = viewXr.transform.position;
      drawScene(proj, view, [p.x, p.y, p.z], [vp.x, vp.y, vp.width, vp.height]);
    }
  }

  function pollXR(frame, dt) {
    if (!xrSession) return;
    presetCooldown = Math.max(0, presetCooldown - dt);
    for (const src of xrSession.inputSources) {
      const pad = src.gamepad;
      if (!pad) continue;
      const key = src.handedness + (src.hand ? "h" : "c");
      const prev = prevButtons.get(key) || [];
      const now = pad.buttons.map((b) => b.pressed);
      for (let i = 0; i < now.length; i++) {
        if (now[i] && !prev[i]) {
          if (session.state === "running") { emergencyStop("mando"); break; }
          if (i === 4 || i === 5) { xrSession.end(); break; }
        }
      }
      prevButtons.set(key, now);
      if (session.state !== "running" && presetCooldown === 0 && pad.axes.length >= 4) {
        const ax = pad.axes[2];
        if (Math.abs(ax) > 0.7) {
          setPreset((presetIndex + (ax > 0 ? 1 : -1) + PRESETS.length) % PRESETS.length);
          presetCooldown = 0.5;
        }
      }
    }
  }

  let lastT = performance.now();
  function frame(t) {
    const now = typeof t === "number" ? t : performance.now();
    const dt = Math.min(0.1, Math.max(0, (now - lastT) / 1000));
    lastT = now;
    updateSession(dt);
    if (!xrSession) {
      if (S.viewMode === "sbs") renderSbs();
      else renderMono();
      requestAnimationFrame(frame);
    }
  }

  function xrFrame(t, frameXr) {
    if (!xrSession) return;
    xrSession.requestAnimationFrame(xrFrame);
    const now = performance.now();
    const dt = Math.min(0.1, Math.max(0, (now - lastT) / 1000));
    lastT = now;
    pollXR(frameXr, dt);
    updateSession(dt);
    renderXR(frameXr);
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.round(sec));
    return Math.floor(sec / 60) + ":" + String(sec % 60).padStart(2, "0");
  }

  function updateHud(reason) {
    const hud = $("hud");
    if (session.aligning) {
      hud.textContent = "Alineación · estímulo congelado";
    } else if (session.state === "running") {
      const remain = session.kind === "quick" ? 15 - session.elapsed
        : S.sessionEnd === "timer" ? S.total * 60 - session.elapsed
        : S.sessionEnd === "cycles" ? (S.cycles - session.cyclesDone)
        : Infinity;
      const phaseName = session.phase === "block"
        ? ((session.kind !== "quick" && S.mode === "blackout") ? "Negro · ojos abiertos" : "Estímulo · " + (DIR_LABEL[session.dir] || session.dir))
        : "Descanso";
      const blockLen = session.kind === "quick" ? 7.5 : (session.phase === "block" ? S.block : S.washout);
      const left = blockLen - session.phaseT;
      let extra = "";
      if (session.kind === "quick") extra = " · sesión " + fmtTime(remain);
      else if (S.sessionEnd === "timer") extra = " · sesión " + fmtTime(remain);
      else if (S.sessionEnd === "cycles") extra = " · ciclo " + (session.cyclesDone + (session.phase === "block" ? 1 : 0)) + "/" + S.cycles;
      else extra = " · bucle ∞";
      const spd = session.phase === "block" && S.mode !== "blackout" ? " · " + (((session.kind === "quick" ? 30 : S.speed) * session.gain).toFixed(1)) + " °/s" : "";
      hud.textContent = phaseName + " · " + fmtTime(left) + extra + spd;
    } else if (session.state === "stopped") {
      hud.textContent = "PARADO" + (reason ? " (" + reason + ")" : "") + ". Respira despacio. Si sigues mal, quítate las gafas.";
    } else if (session.state === "done") {
      hud.textContent = "Sesión terminada. Anota tu nivel de síntomas (0–10) ahora y en 20 minutos.";
    } else {
      hud.textContent = "Parado · listo";
    }
    $("startBtn").disabled = session.state === "running";
    $("startBtn").textContent = S.viewMode === "sbs" ? "Iniciar pantalla dividida" : "Iniciar en pantalla";
  }

  const CONTROL_IDS = [
    "mode", "direction", "alternate", "speed", "lum", "density", "dotSize", "stripeWidth", "duty", "soft",
    "depth", "vortexRadial", "fixation", "fixStyle", "fixSize", "mask", "block", "washout", "rampIn", "rampOut",
    "total", "cycles", "sessionEnd", "fadeReverse", "fadeSec", "washoutBlack", "pacer", "beeps", "stopMode",
    "viewMode", "ipd", "hShift", "lensCorrect", "barrel"
  ];

  const FORMAT = {
    speed: (v) => Number(v).toFixed(1) + " °/s",
    lum: (v) => Math.round(v * 100) + " %",
    density: (v) => v,
    dotSize: (v) => Number(v).toFixed(1) + "°",
    stripeWidth: (v) => v + "°",
    duty: (v) => v + " %",
    soft: (v) => Math.round(v * 100) + " %",
    depth: (v) => v + " %",
    vortexRadial: (v) => v + " %",
    fixSize: (v) => Number(v).toFixed(1) + "°",
    mask: (v) => v + "°",
    block: (v) => v + " s",
    washout: (v) => v + " s",
    rampIn: (v) => v + " s",
    rampOut: (v) => v + " s",
    total: (v) => v + " min",
    cycles: (v) => v,
    fadeSec: (v) => Number(v).toFixed(1) + " s",
    ipd: (v) => Number(v).toFixed(1) + " mm",
    hShift: (v) => Number(v).toFixed(1) + " %",
    barrel: (v) => v + " %"
  };

  function syncSpeedUi() {
    const r = currentRange();
    $("speed").min = String(Math.min(r.min, r.max));
    $("speed").max = String(Math.max(r.min, r.max));
    $("levelMin").value = r.min;
    $("levelMax").value = r.max;
    document.querySelectorAll("#speedRanges button").forEach((b) => {
      b.classList.toggle("active", b.dataset.range === S.speedRange);
    });
    document.querySelectorAll("#speedLevels button").forEach((b) => {
      const lv = Number(b.dataset.level);
      const val = levelValue(lv);
      b.classList.toggle("active", Math.abs(S.speed - val) < 0.26);
      b.title = val.toFixed(1) + " °/s";
    });
  }

  function syncUi() {
    $("preset").value = String(presetIndex);
    $("presetNote").textContent = PRESETS[presetIndex].note;
    for (const id of CONTROL_IDS) {
      const el = $(id);
      if (!el) continue;
      if (el.type === "checkbox") el.checked = !!S[id];
      else el.value = S[id];
      if ($(id + "V") && FORMAT[id]) $(id + "V").textContent = FORMAT[id](S[id]);
    }
    $("sbsControls").style.display = S.viewMode === "sbs" ? "block" : "none";
    $("barrel").disabled = !S.lensCorrect;
    syncSpeedUi();
    updateHud();
  }

  function applyPreset(i) {
    if (session.state === "running") return;
    presetIndex = i;
    S = Object.assign({}, DEFAULTS, PRESETS[i].p, { _preset: PRESETS[i].id, viewMode: S.viewMode, ipd: S.ipd, hShift: S.hShift, lensCorrect: S.lensCorrect, barrel: S.barrel });
    S.speedRange = rangeForSpeed(S.speed);
    session.dir = S.direction === "random" ? "yawR" : S.direction;
    saveSettings();
    rebuildDots();
    syncUi();
  }

  function setPreset(i) { applyPreset(i); }

  function bindUi() {
    const presetSel = $("preset");
    PRESETS.forEach((p, i) => {
      const o = document.createElement("option");
      o.value = String(i);
      o.textContent = p.name;
      presetSel.appendChild(o);
    });
    presetSel.addEventListener("change", () => applyPreset(Number(presetSel.value)));
    $("resetBtn").addEventListener("click", () => applyPreset(presetIndex));

    for (const id of CONTROL_IDS) {
      const el = $(id);
      if (!el) continue;
      el.addEventListener("input", () => {
        if (el.type === "checkbox") S[id] = el.checked;
        else if (el.tagName === "SELECT") S[id] = el.value;
        else S[id] = parseFloat(el.value);
        if (id === "direction" && session.state !== "running") session.dir = S.direction === "random" ? "yawR" : S.direction;
        if (id === "lensCorrect" && S.lensCorrect && (!S.barrel || S.barrel <= 0)) S.barrel = 18;
        if (id === "density" || id === "depth" || id === "mode" || id === "direction") rebuildDots();
        if ($(id + "V") && FORMAT[id]) $(id + "V").textContent = FORMAT[id](S[id]);
        if (id === "speed") S.speedRange = rangeForSpeed(S.speed);
        saveSettings();
        syncSpeedUi();
        $("sbsControls").style.display = S.viewMode === "sbs" ? "block" : "none";
        $("barrel").disabled = !S.lensCorrect;
        updateHud();
      });
    }

    document.querySelectorAll("#speedRanges button").forEach((b) => {
      b.addEventListener("click", () => {
        S.speedRange = b.dataset.range;
        const r = currentRange();
        S.speed = Math.min(r.max, Math.max(r.min, S.speed));
        saveSettings();
        syncUi();
      });
    });
    document.querySelectorAll("#speedLevels button").forEach((b) => {
      b.addEventListener("click", () => {
        S.speed = Number(levelValue(Number(b.dataset.level)).toFixed(1));
        saveSettings();
        syncUi();
      });
    });
    $("levelMin").addEventListener("change", () => {
      const r = currentRange();
      r.min = Math.max(0.5, Math.min(parseFloat($("levelMin").value) || r.min, r.max - 0.5));
      saveSpeedCustom();
      S.speed = Math.min(r.max, Math.max(r.min, S.speed));
      saveSettings();
      syncUi();
    });
    $("levelMax").addEventListener("change", () => {
      const r = currentRange();
      r.max = Math.min(60, Math.max(parseFloat($("levelMax").value) || r.max, r.min + 0.5));
      saveSpeedCustom();
      S.speed = Math.min(r.max, Math.max(r.min, S.speed));
      saveSettings();
      syncUi();
    });

    $("startBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      if (session.state !== "running" && performance.now() - lastStopAt > 1000) startSession("normal");
    });
    $("quickTestBtn").addEventListener("click", (e) => {
      e.stopPropagation();
      if (session.state !== "running" && performance.now() - lastStopAt > 1000) startSession("quick");
    });
    $("toggle").addEventListener("click", (e) => {
      e.stopPropagation();
      hidePanel(!$("panel").classList.contains("hidden"));
    });
    $("accept").addEventListener("click", () => {
      $("consent").classList.add("hidden");
      unlockAudio();
    });
    $("stop").addEventListener("click", (e) => {
      e.stopPropagation();
      emergencyStop("botón");
    });
    const align = () => {
      if (S.viewMode !== "sbs") S.viewMode = "sbs";
      setAlign(true);
      updateHud();
    };
    $("alignBtn").addEventListener("click", (e) => { e.stopPropagation(); align(); });
    $("alignBtnLive").addEventListener("click", (e) => { e.stopPropagation(); align(); });

    $("vrBtn").addEventListener("click", async (e) => {
      e.stopPropagation();
      unlockAudio();
      if (xrSession) { xrSession.end(); return; }
      try {
        if (gl.makeXRCompatible) await gl.makeXRCompatible();
        const sess = await navigator.xr.requestSession("immersive-vr", { optionalFeatures: ["local-floor", "hand-tracking"] });
        xrSession = sess;
        xrLayer = new XRWebGLLayer(sess, gl);
        sess.updateRenderState({ baseLayer: xrLayer });
        xrRef = await sess.requestReferenceSpace("local").catch(() => sess.requestReferenceSpace("viewer"));
        $("vrBtn").textContent = "Salir de VR";
        sess.addEventListener("selectstart", () => {
          if (session.state === "running") emergencyStop("mando");
          else holdStartAt = performance.now();
        });
        sess.addEventListener("squeezestart", () => {
          if (session.state === "running") emergencyStop("mando");
        });
        sess.addEventListener("selectend", () => {
          if (session.state !== "running" && holdStartAt && performance.now() - holdStartAt >= 1500 && performance.now() - lastStopAt > 1000) {
            startSession("normal");
          }
          holdStartAt = 0;
        });
        sess.addEventListener("end", () => {
          emergencyStop("salida de VR");
          xrSession = null;
          xrLayer = null;
          $("vrBtn").textContent = "Entrar en VR";
          lastT = performance.now();
          requestAnimationFrame(frame);
        });
        sess.requestAnimationFrame(xrFrame);
      } catch (_) {
        $("vrBtn").textContent = "VR no disponible";
      }
    });
  }

  function isUiTarget(t) {
    if (!t) return false;
    return !!(t.closest && (t.closest("#panel") || t.closest("#toggle") || t.closest("#stop") || t.closest("#consent") || t.closest("#sbsBar") || t.closest("#alignHint")));
  }

  let lastTap = 0;
  function onPointer(ev) {
    if (isUiTarget(ev.target)) return;
    const now = performance.now();
    const doubled = now - lastTap < 320;
    lastTap = now;
    if (session.aligning) {
      ev.preventDefault();
      setAlign(false);
      if (session.state !== "running") hidePanel(false);
      updateHud();
      return;
    }
    if (session.state === "running") {
      ev.preventDefault();
      emergencyStop("entrada");
      if (doubled) exitFullscreen();
      return;
    }
    if (doubled) exitFullscreen();
  }

  window.addEventListener("pointerdown", onPointer, { capture: true, passive: false });
  window.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape") {
      exitFullscreen();
      if (session.state === "running") emergencyStop("tecla");
      return;
    }
    if (session.state === "running") {
      ev.preventDefault();
      emergencyStop("tecla");
    }
  }, { capture: true });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) emergencyStop("pestaña oculta");
  });
  window.addEventListener("resize", resize);
  window.addEventListener("dblclick", (ev) => {
    if (isUiTarget(ev.target)) return;
    exitFullscreen();
  });

  async function probeXR() {
    const btn = $("vrBtn");
    if (!("xr" in navigator)) {
      btn.textContent = "VR no disponible";
      return;
    }
    try {
      if (!await navigator.xr.isSessionSupported("immersive-vr")) {
        btn.textContent = "VR no disponible aquí";
        return;
      }
      btn.disabled = false;
      btn.textContent = "Entrar en VR";
    } catch (_) {
      btn.textContent = "VR no disponible";
    }
  }

  try {
    rebuildDots();
    bindUi();
    syncUi();
    hidePanel(false);
    resize();
    probeXR();
    requestAnimationFrame(frame);
    setInterval(() => { if (session.state === "running" || session.aligning) updateHud(); }, 200);
  } catch (err) {
    console.error(err);
    $("glError").classList.add("show");
    $("glError").textContent = "No se pudo iniciar el simulador.";
  }

  window.__okn = {
    st: session,
    get S() { return S; },
    startSession,
    emergencyStop,
    setPreset,
    PRESETS,
    setAlign,
    renderNow() {
      if (S.viewMode === "sbs") renderSbs();
      else renderMono();
    }
  };
})();
