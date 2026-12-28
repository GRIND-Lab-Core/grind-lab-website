(() => {
  const width = 640;
  const height = 300;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const color = {
    ink: '#101c33',
    rule: '#91aabd32',
    label: '#b9cbe6',
    white: '#f0f6ff',
    mint: '#9cebd8',
    amber: '#ffc47a',
    blue: '#a4c6ff',
    violet: '#caafff'
  };

  function label(ctx, text, x, y, { size = 20, fill = color.label, bold = false, align = 'left' } = {}) {
    ctx.font = `${bold ? 700 : 400} ${size}px Arial, sans-serif`;
    ctx.fillStyle = fill;
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
  }

  function line(ctx, x1, y1, x2, y2, stroke, lineWidth = 1) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }

  function disk(ctx, x, y, r, fill, stroke, lineWidth = 1) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.lineWidth = lineWidth;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }

  function base(ctx) {
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, '#192d4b');
    gradient.addColorStop(1, color.ink);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    for (let x = 22; x < width; x += 32) line(ctx, x, 0, x, height, color.rule);
    for (let y = 20; y < height; y += 32) line(ctx, 0, y, width, y, color.rule);
  }

  function boundary(ctx, points, stroke, fill) {
    ctx.beginPath();
    points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.7;
    ctx.stroke();
  }

  function ease(value) {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
  }

  function drawGravity(ctx, t) {
    const distance = 40 + 40 * ease((t - .5) / 3.7);
    const strength = (40 / distance) ** 1.5;
    const start = 80;
    const end = start + 3.85 * distance;
    const y = 164;

    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      for (let x = 22; x <= 413; x += 5) {
        const trace = 94 + i * 27 + 12 * Math.sin(x / 50 + i * .6);
        if (x === 22) ctx.moveTo(x, trace);
        else ctx.lineTo(x, trace);
      }
      ctx.strokeStyle = '#9eb7d629';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(start, y);
    ctx.quadraticCurveTo((start + end) / 2, 87, end, y);
    ctx.strokeStyle = color.amber;
    ctx.lineWidth = 2 + 4 * strength;
    ctx.stroke();

    const progress = (t * .5) % 1;
    const qx = start + (end - start) * progress;
    const qy = y + 2 * (87 - y) * progress * (1 - progress);
    disk(ctx, qx, qy, 4, color.white);
    for (const [x, title] of [[start, 'County A'], [end, 'County B']]) {
      disk(ctx, x, y, 13, '#13283c', color.amber, 2);
      disk(ctx, x, y, 4, color.amber);
      label(ctx, title, x, 198, { size: 18, align: 'center', fill: color.white });
    }
    line(ctx, start, 218, end, 218, '#9eb7d697');
    label(ctx, `${Math.round(distance)} km`, (start + end) / 2, 244, { align: 'center', fill: color.amber, bold: true });
    line(ctx, 427, 56, 427, 240, color.rule);
    label(ctx, 'Relative index', 448, 107, { size: 19 });
    label(ctx, strength.toFixed(2), 448, 154, { size: 44, bold: true, fill: color.amber });
    ctx.fillStyle = '#354a69';
    ctx.fillRect(448, 173, 145, 8);
    ctx.fillStyle = color.amber;
    ctx.fillRect(448, 173, 145 * strength, 8);
    label(ctx, 'Fixed populations', 448, 212, { size: 16 });
  }

  const neighborhoods = [
    [0, 1, 0, 1, 1, 0],
    [0, 1, 1, 1, 0, 0],
    [1, 1, 1, 1, 1, 0],
    [0, 1, 1, 0, 0, 0]
  ];

  function drawLisa(ctx, t) {
    const current = Math.min(7, Math.floor(t * 1.8));
    const edgeNeighbors = [[1, 2], [1, 1], [2, 1], [3, 1], [3, 2], [3, 3], [2, 3], [1, 3]];
    const [activeX, activeY] = edgeNeighbors[current];
    for (let y = 0; y < neighborhoods.length; y++) {
      for (let x = 0; x < neighborhoods[y].length; x++) {
        const left = 46 + x * 55;
        const top = 43 + y * 53;
        const focus = x === 2 && y === 2;
        const active = x === activeX && y === activeY;
        const nearby = Math.abs(x - 2) <= 1 && Math.abs(y - 2) <= 1;
        ctx.fillStyle = neighborhoods[y][x] ? (nearby ? '#517ab2' : '#38567f') : '#243750';
        ctx.fillRect(left, top, 49, 47);
        ctx.strokeStyle = focus ? color.amber : active ? color.white : '#899fbe45';
        ctx.lineWidth = focus || active ? 2.8 : 1;
        ctx.strokeRect(left, top, 49, 47);
        if (focus) disk(ctx, left + 24.5, top + 23.5, 5, color.amber);
      }
    }
    line(ctx, 390, 52, 390, 244, color.rule);
    label(ctx, 'Focal city', 420, 98, { size: 25, bold: true, fill: color.amber });
    label(ctx, 'Compare its income', 420, 136, { size: 19 });
    label(ctx, 'with nearby cities.', 420, 161, { size: 19 });
    label(ctx, 'Higher income', 442, 205, { size: 16 });
    label(ctx, 'Lower income', 442, 230, { size: 16 });
    ctx.fillStyle = '#517ab2';
    ctx.fillRect(421, 192, 12, 12);
    ctx.fillStyle = '#243750';
    ctx.fillRect(421, 217, 12, 12);
  }

  function drawContainment(ctx, t) {
    const first = t < 3.3;
    const a = [[38, 83], [81, 55], [167, 65], [208, 49], [263, 77], [237, 129], [257, 165], [230, 232], [155, 240], [84, 217], [42, 180]];
    const b = [[263, 77], [337, 61], [400, 97], [413, 154], [395, 216], [322, 239], [230, 232], [257, 165], [237, 129]];
    boundary(ctx, a, first ? color.mint : '#82afbb', first ? '#254d59' : '#1e354f');
    boundary(ctx, b, first ? '#82afbb' : color.mint, first ? '#1e354f' : '#254d59');
    label(ctx, 'State A', 111, 196, { size: 19, fill: color.white });
    label(ctx, 'State B', 288, 196, { size: 19, fill: color.white });

    disk(ctx, 159, 121, 13 + (t % 1) * 4, null, '#a5f0df81');
    disk(ctx, 159, 121, 5, color.mint);
    label(ctx, 'City', 176, 126, { size: 17, fill: color.white });
    line(ctx, 430, 52, 430, 244, color.rule);
    label(ctx, `In State ${first ? 'A' : 'B'}?`, 452, 104, { size: 21, bold: true });
    label(ctx, first ? 'Yes' : 'No', 451, 165, { size: 53, bold: true, fill: first ? color.mint : color.amber });
    label(ctx, 'Same city', 452, 206, { size: 17 });
    label(ctx, 'Different boundary', 452, 228, { size: 17 });
  }

  function drawTopology(ctx, t) {
    const touch = ease((t - 1.35) / .65);
    const overlap = ease((t - 3.6) / .65);
    const x = 263 - 63 * touch - 47 * overlap;
    const relation = x > 200.12 ? 'Disjoint' : x >= 199.88 ? 'Touches' : 'Overlaps';
    ctx.fillStyle = '#5b8fd159';
    ctx.fillRect(62, 78, 138, 131);
    ctx.strokeStyle = color.blue;
    ctx.lineWidth = 2;
    ctx.strokeRect(62, 78, 138, 131);
    ctx.fillStyle = '#a48de851';
    ctx.fillRect(x, 109, 126, 110);
    ctx.strokeStyle = color.violet;
    ctx.strokeRect(x, 109, 126, 110);
    label(ctx, 'A', 75, 105, { size: 21, bold: true });
    label(ctx, 'B', x + 108, 138, { size: 21, bold: true, align: 'right', fill: color.violet });
    line(ctx, 426, 52, 426, 244, color.rule);
    label(ctx, 'Relation', 449, 94, { size: 20 });
    label(ctx, relation, 448, 141, { size: 37, bold: true, fill: color.violet });
    ['Disjoint', 'Touches', 'Overlaps'].forEach((name, index) => {
      const y = 181 + index * 20;
      disk(ctx, 453, y - 5, 3.5, name === relation ? color.violet : '#5f6d8b');
      label(ctx, name, 467, y, { size: 16, fill: name === relation ? color.white : color.label });
    });
  }

  const scenes = {
    gravity: { draw: drawGravity, duration: 4.8, staticTime: 2.6 },
    lisa: { draw: drawLisa, duration: 5, staticTime: 2 },
    containment: { draw: drawContainment, duration: 6.1, staticTime: 1.8 },
    topology: { draw: drawTopology, duration: 5.8, staticTime: 2.45 }
  };

  const observer = 'IntersectionObserver' in window
    ? new IntersectionObserver(entries => {
      entries.filter(entry => entry.isIntersecting).forEach(entry => {
        observer.unobserve(entry.target);
        if (!reduceMotion.matches) entry.target.dispatchEvent(new Event('startconcept'));
      });
    }, { threshold: .45 })
    : null;

  document.querySelectorAll('canvas[data-concept]').forEach(canvas => {
    const scene = scenes[canvas.dataset.concept];
    const ctx = canvas.getContext('2d');
    if (!ctx || !scene) return;
    const panel = canvas.closest('.gp-diagram');
    const replay = panel.querySelector('[data-replay]');
    let frame;
    function render(seconds) {
      base(ctx);
      scene.draw(ctx, seconds);
    }
    function play() {
      cancelAnimationFrame(frame);
      const start = performance.now();
      function tick(now) {
        const elapsed = Math.min(scene.duration, (now - start) / 1000);
        render(elapsed);
        if (elapsed < scene.duration) frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    }
    panel.classList.add('gp-ready');
    replay.hidden = false;
    replay.addEventListener('click', play);
    // Animations play once on first view. Replay is always available on demand.
    canvas.addEventListener('startconcept', play, { once: true });
    render(scene.staticTime);
    observer?.observe(canvas);
  });

  const workflow = document.querySelector('[data-workflow]');
  if (workflow) {
    const buttons = Array.from(workflow.querySelectorAll('[data-step]'));
    const copy = Array.from(workflow.querySelectorAll('[data-step-copy]'));
    const play = workflow.querySelector('[data-play-workflow]');
    let timer;
    function setStep(index) {
      workflow.dataset.active = index;
      buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
      copy.forEach((paragraph, i) => { paragraph.hidden = i !== index; });
    }
    function stop() {
      clearInterval(timer);
      timer = undefined;
      play.setAttribute('aria-pressed', 'false');
      play.textContent = '▶ Play walkthrough';
    }
    buttons.forEach((button, index) => {
      button.disabled = false;
      button.addEventListener('click', () => {
        stop();
        setStep(index);
      });
    });
    play.hidden = false;
    play.addEventListener('click', () => {
      if (timer) {
        stop();
        return;
      }
      let index = 0;
      setStep(index);
      play.setAttribute('aria-pressed', 'true');
      play.textContent = 'Ⅱ Pause walkthrough';
      timer = setInterval(() => {
        index++;
        if (index < buttons.length) setStep(index);
        else stop();
      }, 2400);
    });
    setStep(0);
  }

  // Manuscript Table 4. Rows are naïve, simple, and complex prompts.
  // Each row contains the linear and MLP scores for gravity, LISA, containment, and topology, in that order.
  const scores = [
    [
      [.601, .697, .135, .153, .688, .630, .706, .548],
      [.642, .734, .128, .127, .694, .648, .698, .526],
      [.714, .756, .356, .493, .625, .614, .663, .535]
    ],
    [
      [.557, .637, .133, .168, .532, .534, .337, .320],
      [.742, .782, .186, .202, .553, .553, .343, .264],
      [.803, .824, .200, .381, .792, .799, .427, .351]
    ],
    [
      [.600, .666, .146, .188, .534, .537, .379, .315],
      [.766, .805, .230, .302, .564, .568, .374, .325],
      [.808, .834, .237, .434, .872, .881, .477, .446]
    ],
    [
      [.595, .662, .135, .183, .531, .532, .392, .345],
      [.777, .814, .214, .283, .563, .562, .403, .355],
      [.805, .843, .256, .407, .842, .845, .487, .442]
    ]
  ];
  const promptNotes = [
    'Naïve prompts supply place names or geometry strings alone.',
    'Simple prompts add one sentence naming the task.',
    'Complex prompts add structured instructions and, for gravity and local Moran’s I, some numeric inputs.'
  ];

  const chart = document.querySelector('[data-chart]');
  if (chart) {
    const form = chart.querySelector('form');
    const bars = Array.from(chart.querySelectorAll('.gp-bars li'));
    const metric = chart.querySelector('[data-metric]');
    const note = chart.querySelector('[data-chart-note]');
    const status = chart.querySelector('[data-chart-status]');
    function updateChart() {
      const concept = Number(form.elements.concept.value);
      const prompt = Number(form.elements.prompt.value);
      const probe = Number(form.elements.probe.value);
      const unit = concept < 2 ? 'Test R²' : 'Balanced accuracy';
      metric.textContent = `${unit} · peak layer`;
      note.textContent = promptNotes[prompt];
      const entries = bars.map((bar, index) => {
        const value = scores[index][prompt][concept * 2 + probe];
        bar.style.setProperty('--gp-score', value);
        bar.querySelector('strong').textContent = value.toFixed(3);
        return `${bar.querySelector('span').textContent} ${value.toFixed(3)}`;
      });
      status.textContent = `${unit} at the peak layer. ${entries.join('. ')}.`;
    }
    form.addEventListener('submit', event => event.preventDefault());
    form.addEventListener('change', updateChart);
    form.hidden = false;
  }
})();
