// Unit vectors from the central atom. Bond angles are independent of the display radii.
const waterAngle = 104.5 * Math.PI / 360;
const ammoniaY = Math.sqrt((1 + 2 * Math.cos(107 * Math.PI / 180)) / 3);
const samples = {
  CH4: {
    title: '甲烷', formula: 'CH₄', shape: '正四面体', angle: '109.5°', atom: 'C', name: '碳',
    bonds: [[0, -1, 0], ...tripod(1 / 3)],
  },
  H2O: {
    title: '水', formula: 'H₂O', shape: 'V', angle: '104.5°', atom: 'O', name: '氧',
    bonds: [-1, 1].map(side => [side * Math.sin(waterAngle), Math.cos(waterAngle), 0]),
  },
  NH3: {
    title: '氨', formula: 'NH₃', shape: '三角锥', angle: '107°', atom: 'N', name: '氮',
    bonds: tripod(ammoniaY),
  },
};

function tripod(y) {
  const radius = Math.sqrt(1 - y * y);
  return [0, 2 * Math.PI / 3, -2 * Math.PI / 3].map(t => [radius * Math.sin(t), y, radius * Math.cos(t)]);
}

function rotate([x, y, z], dx, dy, roll = 0) {
  const a = x * Math.cos(dx) + z * Math.sin(dx);
  const b = z * Math.cos(dx) - x * Math.sin(dx);
  const c = y * Math.cos(dy) - b * Math.sin(dy);
  return [a * Math.cos(roll) - c * Math.sin(roll), a * Math.sin(roll) + c * Math.cos(roll),
    y * Math.sin(dy) + b * Math.cos(dy)];
}

const colors = {
  C: ['#758ba9', '#233f65', '#0b1c36', '#435f84'],
  N: ['#83afff', '#315ede', '#0c2980', '#709aff'],
  O: ['#ff948f', '#ec494e', '#921b2c', '#f06865'],
  H: ['#fff', '#eef6ff', '#9bb4ce', '#d9e8ff'],
};

function sphere(ctx, atom, x, y, radius, labels) {
  const paint = ctx.createRadialGradient(x - radius * .37, y - radius * .45, 0, x, y, radius);
  colors[atom].forEach((color, i) => paint.addColorStop([0, .46, .92, 1][i], color));
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = paint;
  ctx.fill();
  if (labels) {
    ctx.fillStyle = atom === 'H' ? '#344d70' : '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '600 ' + Math.max(12, radius * .59) + 'px Arial, sans-serif';
    ctx.fillText(atom, x, y + 1);
  }
}

function bond(ctx, x, y, width) {
  const angle = Math.atan2(y, x);
  const length = Math.hypot(x, y);
  ctx.save();
  ctx.rotate(angle);
  const side = Math.cos(angle) < 0 ? -width : width;
  const metal = ctx.createLinearGradient(0, -side, 0, side);
  metal.addColorStop(0, '#8da6c1');
  metal.addColorStop(.25, '#f1f8ff');
  metal.addColorStop(.8, '#7793af');
  metal.addColorStop(1, '#5a7799');
  ctx.fillStyle = metal;
  ctx.beginPath();
  ctx.roundRect(0, -width, length, width * 2, width * .5);
  ctx.fill();
  ctx.restore();
}

export function setupMolecule(fillPrompt) {
  const get = id => document.getElementById(id);
  const canvas = get('molecule');
  const ctx = canvas.getContext('2d');
  let sample, positions, drag;
  let labels = true;

  function draw() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    const scale = Math.min(devicePixelRatio, 3);
    if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const unit = Math.min(w, h) * .34;
    const points = positions.map(([x, y, z]) => {
      const depth = 1 / (1 - z * .14);
      return { x: x * unit * depth, y: y * unit * depth, z, r: unit * .24 * depth };
    }).sort((a, b) => a.z - b.z);
    const ys = [0, ...points.map(p => p.y)];
    const xs = [0, ...points.map(p => p.x)];
    ctx.translate(w / 2, h / 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#8fb2d380';
    ctx.beginPath();
    ctx.arc(0, 0, unit * 1.24, 0, 2 * Math.PI);
    ctx.stroke();
    for (let i = 0; i < 120; i++) {
      ctx.rotate(Math.PI / 60);
      ctx.beginPath();
      ctx.moveTo(0, unit * 1.24);
      ctx.lineTo(0, unit * 1.24 + (i % 10 ? 4 : 10));
      ctx.stroke();
    }
    ctx.translate(-(Math.max(...xs) + Math.min(...xs)) / 2, -(Math.max(...ys) + Math.min(...ys)) / 2);
    const paintH = p => sphere(ctx, 'H', p.x, p.y, p.r, labels);
    const paintBond = p => bond(ctx, p.x, p.y, unit * .059);
    const back = points.filter(p => p.z < 0);
    const front = points.filter(p => p.z >= 0);
    back.forEach(paintBond);
    back.forEach(paintH);
    sphere(ctx, sample.atom, 0, 0, unit * .39, labels);
    for (const p of front) {
      // Start the visible cylinder at the projection of the central atom's surface.
      ctx.save();
      const dx = p.x * .35, dy = p.y * .35;
      ctx.translate(dx, dy);
      bond(ctx, p.x - dx, p.y - dy, unit * .059);
      ctx.restore();
      paintH(p);
    }
  }

  function reset() {
    positions = sample.bonds.map(p => rotate(p, .06, -.49, -.27));
    draw();
  }
  function turn(dx, dy) {
    positions = positions.map(p => rotate(p, dx, dy));
    draw();
  }
  function select() {
    sample = samples[get('sample').value];
    const formula = document.createElement('span');
    formula.textContent = sample.formula;
    get('sample-title').replaceChildren(sample.title + ' ', formula);
    get('geometry').textContent = sample.shape + '形　键角 ' + sample.angle;
    get('model-prompt').textContent = '观察' + sample.title + '的' + sample.shape + '构型';
    canvas.setAttribute('aria-label', sample.title + '球棍模型，拖动或用方向键旋转，按 Home 复位');
    get('legend').replaceChildren();
    for (const [symbol, name] of [[sample.atom, sample.name], ['H', '氢']]) {
      const key = document.createElement('span');
      key.style.setProperty('--atom', colors[symbol][1]);
      key.textContent = symbol + ' ' + name;
      get('legend').append(key);
    }
    reset();
  }
  get('sample').addEventListener('change', select);
  get('molecule-example').addEventListener('click', () => fillPrompt(
    '展示' + sample.title + '分子的' + sample.shape + '构型，标出键角和原子名称。'
  ));
  get('labels').addEventListener('click', e => {
    labels = !labels;
    e.currentTarget.setAttribute('aria-pressed', String(labels));
    draw();
  });
  get('reset').addEventListener('click', reset);
  canvas.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = e;
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== drag?.pointerId) return;
    turn((e.clientX - drag.clientX) * .012, (drag.clientY - e.clientY) * .012);
    drag = e;
  });
  canvas.addEventListener('lostpointercapture', () => { drag = null; });
  canvas.addEventListener('keydown', e => {
    const moves = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, .15], ArrowDown: [0, -.15] };
    if (e.key === 'Home') reset();
    else if (Object.hasOwn(moves, e.key)) turn(...moves[e.key]);
    else return;
    e.preventDefault();
  });
  select();
  new ResizeObserver(draw).observe(canvas);
}
