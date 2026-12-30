// The phone on the dash in Night Drive: a solid iPhone 16 drawn with WebGL.
// Sizes are in centimetres, taken from the real one. x is right, y is up and z
// comes toward you, seen from the front. If WebGL is missing, create() returns
// null and the page keeps its flat CSS phone.

(function () {
  const HX = 3.58;
  const HY = 7.38;
  const HZ = 0.39;
  const CORNER = 1.18;
  const CURVE = 2.35; // above 2 the corners ease in, like Apple's
  const EDGE = 0.085;
  const EYE = 34;
  const TILT = -0.07;

  const VERT = `#version 300 es
  in vec3 pos; in vec3 nor;
  uniform mat3 turn; uniform vec3 lens;
  centroid out vec3 P; centroid out vec3 N; centroid out vec3 W;
  void main() {
    P = pos; N = turn * nor; W = turn * pos;
    float w = ${EYE.toFixed(1)} - W.z;
    gl_Position = vec4(W.x * lens.x, W.y * lens.y, 2.33333 * w - 66.6667, w);
  }`;

  const FRAG = `#version 300 es
  precision highp float;
  centroid in vec3 P; centroid in vec3 N; centroid in vec3 W;
  uniform int mat; uniform float travel; uniform sampler2D tex;
  out vec4 color;

  // The night around the car: dark sky, warm city line, a cool panel of light
  // up and to the right, and street lamps going by on the left.
  vec3 night(vec3 r, float rough) {
    vec3 c = mix(vec3(0.025, 0.028, 0.045), vec3(0.11, 0.13, 0.22), smoothstep(-0.3, 0.9, r.y));
    float band = r.y / (0.1 + rough * 0.6);
    c += vec3(0.46, 0.31, 0.17) * exp(-band * band) * (0.75 - rough * 0.35);
    float s = 0.05 + rough * 0.55;
    float across = r.x * 0.92 + r.y * 0.3;
    float panel = smoothstep(0.18 - s, 0.18 + s, across) * smoothstep(0.62 + s, 0.62 - s, across) * smoothstep(-0.55, 0.45, r.y);
    c += vec3(0.62, 0.71, 0.9) * panel * (1.0 - rough * 0.45);
    for (int i = 0; i < 2; i++) {
      float t = fract(travel + float(i) * 0.5);
      vec3 l = normalize(vec3(-0.8, 0.62, mix(-1.4, 2.4, t)));
      float k = mix(150.0, 5.0, rough);
      c += vec3(1.0, 0.72, 0.42) * pow(max(dot(r, l), 0.0), k) * sin(3.1416 * t) * mix(0.9, 0.3, rough);
    }
    return c;
  }

  float pill(vec2 p, vec2 at, float half_, float r) {
    p -= at; p.y -= clamp(p.y, -half_, half_);
    return length(p) - r;
  }

  void main() {
    vec3 n = normalize(N);
    vec3 v = normalize(vec3(0.0, 0.0, ${EYE.toFixed(1)}) - W);
    // Where rounding tips a surface just past edge-on, hold it at edge-on
    n = normalize(n - v * min(dot(n, v) - 0.02, 0.0));
    vec3 r = reflect(-v, n);
    float facing = max(dot(n, v), 0.0);
    float rim = pow(1.0 - facing, 5.0);
    float lit = 0.5 + 0.5 * dot(n, normalize(vec3(-0.35, 0.62, 0.7)));
    vec2 uv = vec2(P.x / ${(HX * 2).toFixed(2)} + 0.5, 0.5 - P.y / ${(HY * 2).toFixed(2)});
    vec3 c;
    if (mat == 0 || mat == 4) {
      // Brushed aluminium
      vec3 base = mat == 4 ? vec3(0.95, 0.80, 0.99) : vec3(0.76, 0.60, 0.86);
      vec3 glow = night(r, 0.42);
      vec3 shine = base * mix(glow, vec3(dot(glow, vec3(0.3, 0.59, 0.11))), 0.65) * 1.6;
      // The flat side dims toward its edges, which is what reads as metal
      if (mat == 0) shine *= 1.0 - 0.45 * pow(abs(P.z) / ${HZ.toFixed(2)}, 3.0);
      c = base * (0.16 + 0.5 * lit * lit) + shine + base * rim * 0.25;
      if (mat == 0) {
        // Antenna lines, and the thin gap around each button
        float line = min(abs(abs(P.y) - ${(HY - 1.42).toFixed(2)}), 9.0);
        if (abs(P.x) < ${(HX - 0.6).toFixed(2)}) line = abs(abs(P.x) - ${(HX - 1.5).toFixed(2)});
        c = mix(c, c * 0.72 + vec3(0.05, 0.03, 0.06), 1.0 - smoothstep(0.035, 0.06, line));
        if (abs(P.x) > ${(HX - 0.03).toFixed(2)} && abs(P.x) < ${(HX + 0.005).toFixed(3)}) {
          float gap = P.x < 0.0
            ? min(min(pill(P.zy, vec2(0.0, 4.55), 0.13, 0.13), pill(P.zy, vec2(0.0, 3.25), 0.42, 0.13)), pill(P.zy, vec2(0.0, 1.85), 0.42, 0.13))
            : min(pill(P.zy, vec2(0.0, 2.7), 0.72, 0.13), pill(P.zy, vec2(0.0, -1.75), 0.75, 0.15));
          c *= mix(0.3, 1.0, smoothstep(0.015, 0.06, gap));
        }
      }
    } else if (mat == 1) {
      // Screen under glass
      vec3 s = texture(tex, uv).rgb;
      c = s * mix(0.62, 1.0, smoothstep(0.0, 0.75, facing)) + night(r, 0.03) * (0.17 + 0.8 * rim);
    } else if (mat == 2) {
      // Frosted back glass, coloured by the photo
      vec3 s = texture(tex, vec2(1.0 - uv.x, uv.y)).rgb;
      c = s * (0.3 + 0.55 * lit) + night(r, 0.38) * (0.24 + 0.7 * rim) * mix(vec3(1.0), s, 0.5);
    } else if (mat == 3) {
      // Lenses: dark glass that catches every light
      vec3 s = texture(tex, vec2(1.0 - uv.x, uv.y)).rgb;
      c = s * 0.85 + night(r, 0.02) * (0.3 + 0.7 * rim) * vec3(0.85, 0.8, 1.1);
    } else {
      // Camera Control: a sapphire strip set flush in the side
      c = vec3(0.3, 0.17, 0.33) * (0.5 + 0.5 * lit) + night(r, 0.12) * 0.6;
    }
    color = vec4(c, 1.0);
  }`;

  const SHADOW_VERT = `#version 300 es
  in vec2 at; uniform vec3 lens; out vec2 p;
  void main() { p = at * ${EYE.toFixed(1)} / lens.xy; gl_Position = vec4(at, 0.0, 1.0); }`;
  const SHADOW_FRAG = `#version 300 es
  precision highp float;
  in vec2 p; uniform float wide; out vec4 color;
  void main() {
    vec2 q = abs(p - vec2(0.25, -0.35)) - vec2(max(wide - 0.9, 0.0), ${(HY - 0.9).toFixed(2)});
    float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.9;
    float a = 1.0 - smoothstep(-0.8, 1.0, d);
    color = vec4(0.0, 0.0, 0.0, a * a * 0.55);
  }`;

  // Points and outward directions around a rounded rectangle.
  function outline(hx, hy, r, curve, steps) {
    const pts = [];
    for (let q = 0; q < 4; q++) {
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI / 2;
        let c = Math.pow(Math.cos(a), 2 / curve);
        let s = Math.pow(Math.sin(a), 2 / curve);
        let nx = Math.pow(Math.cos(a), 2 - 2 / curve);
        let ny = Math.pow(Math.sin(a), 2 - 2 / curve);
        const len = Math.hypot(nx, ny);
        nx /= len;
        ny /= len;
        let x = hx - r + r * (Number.isFinite(c) ? c : 0);
        let y = hy - r + r * (Number.isFinite(s) ? s : 0);
        // Mirror into each quarter, keeping the points in order around the shape.
        const flip = [[1, 1, 0], [-1, 1, 1], [-1, -1, 0], [1, -1, 1]][q];
        pts.push({ x: x * flip[0], y: y * flip[1], nx: nx * flip[0], ny: ny * flip[1], q, i: flip[2] ? steps - i : i });
      }
    }
    pts.sort((a, b) => a.q - b.q || a.i - b.i);
    return pts;
  }

  // Sweep an outline through a profile of [inset, height, tilt] rings.
  function loft(out, shape, profile, place) {
    const n = shape.length;
    const ring = (p, step) => {
      const flat = Math.cos(step[2]);
      const up = Math.sin(step[2]);
      return place(p.x - p.nx * step[0], p.y - p.ny * step[0], step[1], p.nx * flat, p.ny * flat, up);
    };
    for (let k = 0; k < profile.length - 1; k++) {
      for (let i = 0; i < n; i++) {
        const a = shape[i];
        const b = shape[(i + 1) % n];
        const v = [ring(a, profile[k]), ring(b, profile[k]), ring(b, profile[k + 1]), ring(a, profile[k + 1])];
        out.push(...v[0], ...v[1], ...v[2], ...v[0], ...v[2], ...v[3]);
      }
    }
  }

  function cap(out, shape, inset, height, up, place) {
    const n = shape.length;
    const mid = place(shape.reduce((s, p) => s + p.x, 0) / n, shape.reduce((s, p) => s + p.y, 0) / n, height, 0, 0, up);
    for (let i = 0; i < n; i++) {
      const a = shape[i];
      const b = shape[(i + 1) % n];
      out.push(
        ...mid,
        ...place(a.x - a.nx * inset, a.y - a.ny * inset, height, 0, 0, up),
        ...place(b.x - b.nx * inset, b.y - b.ny * inset, height, 0, 0, up)
      );
    }
  }

  // Quarter-round shoulder from a wall up onto a flat top.
  function shoulder(radius, top, steps = 5) {
    const rings = [];
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI / 2;
      rings.push([radius * (1 - Math.cos(a)), top - radius + radius * Math.sin(a), a]);
    }
    return rings;
  }

  function buildParts() {
    const parts = [];
    const part = (mat, fill) => {
      const v = [];
      fill(v);
      parts.push({ mat, v });
    };
    const flat = (x, y, z, nx, ny, nz) => [x, y, z, nx, ny, nz];
    const body = outline(HX, HY, CORNER, CURVE, 14);
    const front = shoulder(EDGE, HZ);
    const back = front.map(([inset, z, a]) => [inset, -z, -a]).reverse();
    part(0, (v) => loft(v, body, [...back, ...front], flat));
    part(1, (v) => cap(v, body, EDGE, HZ, 1, flat));
    part(2, (v) => cap(v, body, EDGE, -HZ, -1, flat));

    // The camera, on the back: a soft plateau, two rings, two lenses.
    const behind = (cx, cy) => (x, y, z, nx, ny, nz) => [cx + x, cy + y, -HZ - z, nx, ny, -nz];
    const plateau = outline(0.99, 1.74, 0.985, 2, 12);
    const slope = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      slope.push([t * 0.2, 0.13 * t * t * (3 - 2 * t), Math.PI / 2 - Math.atan(0.13 * 6 * t * (1 - t) / 0.2)]);
    }
    part(2, (v) => {
      loft(v, plateau, slope, behind(2.336, 5.35));
      cap(v, plateau, 0.2, 0.13, 1, behind(2.336, 5.35));
    });
    for (const [cx, cy] of [[2.39, 6.2], [2.363, 4.584]]) {
      const lens = outline(0.73, 0.73, 0.73, 2, 12);
      part(4, (v) => loft(v, lens, [[0, 0.1, 0], [0, 0.25, 0], ...shoulder(0.05, 0.3, 4), [0.1, 0.3, Math.PI / 2], [0.12, 0.27, 0.6]], behind(cx, cy)));
      part(3, (v) => cap(v, lens, 0.115, 0.275, 1, behind(cx, cy)));
    }

    // Side buttons stand a little proud of the frame.
    const button = (side, y, half, up) => (v) => {
      const shape = outline(0.115, half + 0.115, 0.115, 2, 6);
      const place = (x, yy, z, nx, ny, nz) => [side * (HX + z), y + yy, x, side * nz, ny, nx];
      loft(v, shape, [[0, -0.05, 0], ...shoulder(0.035, up, 4)], place);
      cap(v, shape, 0.035, up, 1, place);
    };
    part(0, button(-1, 4.55, 0.13, 0.05));
    part(0, button(-1, 3.25, 0.42, 0.05));
    part(0, button(-1, 1.85, 0.42, 0.05));
    part(0, button(1, 2.7, 0.72, 0.05));
    part(5, button(1, -1.75, 0.75, 0.012));
    return parts;
  }

  // ---- what the screen shows

  const SCREEN_W = 512;
  const SCREEN_H = Math.round(SCREEN_W * HY / HX);

  function drawScreen(g, words, title) {
    const w = SCREEN_W;
    const h = SCREEN_H;
    const inset = 18;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#020203';
    g.fillRect(0, 0, w, h);
    g.save();
    g.beginPath();
    g.roundRect(inset, inset, w - inset * 2, h - inset * 2, 68);
    g.clip();

    // Wallpaper
    const sky = g.createLinearGradient(0, 0, w * 0.4, h);
    sky.addColorStop(0, '#1a1030');
    sky.addColorStop(0.45, '#160d26');
    sky.addColorStop(1, '#07060d');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    for (const [x, y, r, c] of [[80, 960, 420, '176,72,150'], [470, 720, 330, '92,60,190'], [430, 90, 300, '120,60,140']]) {
      const glow = g.createRadialGradient(x, y, 0, x, y, r);
      glow.addColorStop(0, `rgba(${c},0.42)`);
      glow.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = glow;
      g.fillRect(0, 0, w, h);
    }

    // Status bar
    const ui = '-apple-system, "SF Pro Text", "Helvetica Neue", Arial, sans-serif';
    g.fillStyle = '#fff';
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.font = `600 27px ${ui}`;
    const now = new Date();
    g.fillText(`${now.getHours() % 12 || 12}:${String(now.getMinutes()).padStart(2, '0')}`, 106, 66);
    for (let i = 0; i < 4; i++) {
      const tall = 7 + i * 4;
      g.beginPath();
      g.roundRect(364 + i * 7.5, 76 - tall, 5, tall, 1.5);
      g.fill();
    }
    g.strokeStyle = '#fff';
    g.lineWidth = 3.6;
    for (const r of [6.5, 12.5, 18.5]) {
      g.beginPath();
      g.arc(411, 76, r, -Math.PI * 0.75, -Math.PI * 0.25);
      g.stroke();
    }
    g.lineWidth = 1.6;
    g.globalAlpha = 0.5;
    g.beginPath();
    g.roundRect(430, 57, 37, 18, 6);
    g.stroke();
    g.globalAlpha = 1;
    g.beginPath();
    g.roundRect(432.5, 59.5, 25, 13, 3.5);
    g.fill();

    // Dynamic Island, with the lens just showing
    g.fillStyle = '#000';
    g.beginPath();
    g.roundRect(w / 2 - 78, 43, 156, 46, 23);
    g.fill();
    const eye = g.createRadialGradient(w / 2 + 53, 64, 1, w / 2 + 54, 66, 11);
    eye.addColorStop(0, '#26305a');
    eye.addColorStop(0.5, '#0c1024');
    eye.addColorStop(1, '#040409');
    g.fillStyle = eye;
    g.beginPath();
    g.arc(w / 2 + 54, 66, 11, 0, Math.PI * 2);
    g.fill();

    // The bar to rhyme on
    const fit = (text, size, weight) => {
      g.font = `${weight} ${size}px Zodiak, Georgia, serif`;
      const wide = g.measureText(text).width;
      if (wide > w - 76) g.font = `${weight} ${size * (w - 76) / wide}px Zodiak, Georgia, serif`;
    };
    const parts = String(title || '').trim().split(/\s+/).filter(Boolean);
    const lines = parts.length > 1 ? [parts[0], parts.slice(1).join(' ')] : parts;
    let y = h / 2 - (lines.length * 66 + 34 + words.length * 82) / 2 + 62;
    g.fillStyle = '#ffb3d3';
    for (const line of lines) {
      fit(line, 60, 900);
      g.fillText(line, w / 2, y);
      y += 66;
    }
    y += 34;
    g.fillStyle = '#fff0cd';
    for (const word of words) {
      fit(String(word).toLowerCase(), 74, 700);
      g.fillText(String(word).toLowerCase(), w / 2, y);
      y += 82;
    }
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.beginPath();
    g.roundRect(w / 2 - 84, h - 42, 168, 7, 3.5);
    g.fill();
    g.restore();
  }

  // True when the browser has no graphics card and draws 3D on the processor
  function noCard() {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
      const name = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
      const lose = gl && gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
    } catch (_) {
      return false;
    }
  }

  function create(canvas, backPhoto) {
    // Edge smoothing is most of the work without a card; a slightly bigger
    // picture shown smaller hides the steps for far less.
    const bare = noCard();
    const gl = canvas && canvas.getContext('webgl2', { alpha: true, antialias: !bare, premultipliedAlpha: true });
    if (!gl) return null;
    const program = (vs, fs) => {
      const p = gl.createProgram();
      for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
        const s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
      }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
      return p;
    };
    let phone;
    let shade;
    try {
      phone = program(VERT, FRAG);
      shade = program(SHADOW_VERT, SHADOW_FRAG);
    } catch (err) {
      console.warn('Phone: using the flat version.', err);
      return null;
    }
    const at = (p, name) => gl.getUniformLocation(p, name);
    const u = {
      turn: at(phone, 'turn'), lens: at(phone, 'lens'), mat: at(phone, 'mat'), travel: at(phone, 'travel'),
      shadeLens: at(shade, 'lens'), wide: at(shade, 'wide')
    };

    const parts = buildParts();
    const all = [];
    for (const p of parts) {
      p.first = all.length / 6;
      p.count = p.v.length / 6;
      for (const n of p.v) all.push(n);
      delete p.v;
    }
    const mesh = gl.createVertexArray();
    gl.bindVertexArray(mesh);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(all), gl.STATIC_DRAW);
    ['pos', 'nor'].forEach((name, i) => {
      const loc = gl.getAttribLocation(phone, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 24, i * 12);
    });
    const quad = gl.createVertexArray();
    gl.bindVertexArray(quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(shade, 'at');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    const texture = () => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([205, 165, 230, 255]));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
      gl.generateMipmap(gl.TEXTURE_2D);
      return t;
    };
    const load = (t, source) => {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.generateMipmap(gl.TEXTURE_2D);
    };
    const screenTex = texture();
    const backTex = texture();
    const showBack = () => load(backTex, backPhoto);
    if (backPhoto.complete && backPhoto.naturalWidth) showBack();
    else backPhoto.addEventListener('load', showBack, { once: true });

    const page = document.createElement('canvas');
    page.width = SCREEN_W;
    page.height = SCREEN_H;
    const pen = page.getContext('2d');
    let words = [];
    let title = '';
    let minute = -1;
    let stale = true;
    if (document.fonts) {
      Promise.all(['700 60px Zodiak', '900 60px Zodiak'].map((f) => document.fonts.load(f)))
        .then(() => { stale = true; }, () => {});
    }

    let detail = 2;
    let share = 1;
    let last = null;
    const fitCanvas = () => {
      // Twice the screen's own pixels: the metal rim is about one pixel wide.
      // Slower computers ask for less with setDetail.
      share = canvas.clientHeight / (canvas.parentElement.clientHeight || 1) || 1;
      // Opened up for the map it is far bigger, so there is a limit.
      const k = Math.min(Math.min(3, window.devicePixelRatio || 1) * detail, 1700 / (canvas.clientHeight || 1));
      const w = Math.round(canvas.clientWidth * k);
      const h = Math.round(canvas.clientHeight * k);
      if (w && h && (canvas.width !== w || canvas.height !== h)) {
        canvas.width = w;
        canvas.height = h;
        if (last) api.draw(...last); // resizing wipes the picture
      }
    };
    new ResizeObserver(fitCanvas).observe(canvas);
    fitCanvas();
    let lost = false;
    canvas.addEventListener('webglcontextlost', () => {
      lost = true;
      if (api.onLost) api.onLost();
    });

    const api = {
      onLost: null,
      setDetail(k) {
        if (bare) k *= 1.35;
        if (k === detail) return;
        detail = k;
        fitCanvas();
      },
      setWords(nextWords, nextTitle) {
        words = nextWords.slice();
        title = nextTitle;
        stale = true;
      },
      // yaw in radians, 0 facing you. travel moves the street lamps along.
      // flat, 0 to 1, takes out the slight tilt; at 1 the screen is a true rectangle.
      draw(yaw, travel, flat) {
        last = [yaw, travel, flat];
        if (lost || !canvas.width) return;
        const m = new Date().getMinutes();
        if (stale || m !== minute) {
          stale = false;
          minute = m;
          drawScreen(pen, words, title);
          load(screenTex, page);
        }
        // The phone fills the slot's height; the canvas leaves room to turn.
        const tall = HY * share * 1.03;
        const ly = EYE / tall;
        const lx = ly * canvas.height / canvas.width;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const c = Math.cos(yaw);
        const s = Math.sin(yaw);

        gl.disable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(shade);
        gl.uniform3f(u.shadeLens, lx, ly, 0);
        gl.uniform1f(u.wide, HX * Math.abs(c) + HZ * Math.abs(s));
        gl.bindVertexArray(quad);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.BLEND);
        gl.useProgram(phone);
        const ct = Math.cos(TILT * (1 - (flat || 0)));
        const st = Math.sin(TILT * (1 - (flat || 0)));
        gl.uniformMatrix3fv(u.turn, false, [c, st * s, -ct * s, 0, ct, st, s, -st * c, ct * c]);
        gl.uniform3f(u.lens, lx, ly, 0);
        gl.uniform1f(u.travel, travel || 0);
        gl.bindVertexArray(mesh);
        for (const p of parts) {
          gl.bindTexture(gl.TEXTURE_2D, p.mat === 1 ? screenTex : backTex);
          gl.uniform1i(u.mat, p.mat);
          gl.drawArrays(gl.TRIANGLES, p.first, p.count);
        }
      }
    };
    return api;
  }

  window.NightPhone = { create };
})();
