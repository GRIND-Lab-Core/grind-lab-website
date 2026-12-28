(() => {
  'use strict';

  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const tasks = ['Gravity', 'Local Moran’s I', 'Containment', 'Topology'];
  const prompts = ['Naïve', 'Simple', 'Complex'];
  const probes = ['Linear', 'MLP'];
  const pages = [15, 16, 18, 19];
  const metric = t => t < 2 ? 'Test R²' : 'Balanced accuracy';
  const promptColors = ['#226fc0', '#d64830', '#ac3489'];
  const paperGroup = [9, 7, 3, 18, 13, 16, 0];
  const paperColors = ['#8147bb', '#176cb9', '#009bad', '#d43c37', '#248138', '#da700b', '#162434'];
  const pcaColors = ['#2477b5', '#c76003', '#208453', '#c93648'];
  const ink = '#05645f';
  const fmt = (v, d = 3) => v == null ? '—' : v.toFixed(d).replace(/^-0\.000$/, '0.000');
  const clamp = (x, max) => Math.min(max, Math.max(0, x));
  const options = labels => labels.map((a, i) => `<option value="${i}">${a}</option>`).join('');
  const dot = color => `<i class="gp-dot" style="background:${color}"></i>`;
  const state = { task: 0, model: 9, prompt: 2, probe: 0, layer: 20 };
  let models, pca, sweep;
  const focus = () => models[state.model];
  const series = (id = state.model, p = state.prompt) => models[id].series[state.task][state.probe][p];
  const modelColor = id => paperColors[paperGroup.indexOf(id)] || (id === state.model ? ink : '#9b4f20');
  const maxIndex = curve => curve.indexOf(Math.max(...curve));
  const curveNote = [
    'With populations and coordinates in the prompt, the gravity signal rises rapidly in the early layers. The target is a population product divided by great-circle distance raised to the power 1.5, then standardized.',
    'The complex prompt gives only the focal city’s income. It leaves out the neighboring incomes required to calculate local Moran’s I. For many models, the clearest signal appears before the final layer.',
    'BERT leads the published linear scores for naïve and simple prompts. Adding the rule for ambiguous names changes the ranking. Watch how the Llama curves rise around mid-depth.',
    'Every prompt contains the two geometries. The complex version adds the label codebook. BERT leads the published topology results at all three prompt levels.'
  ];

  // The x position is shared across plots. Only the Figure 7 means interpolate
  // between layers. Every tooltip or layer readout uses a recorded observation.
  function plot(host, { lines, yMin, yMax, ticks, xMax, xTicks, axis, pick, height = 199, small = false }) {
    const w = host.clientWidth || 210;
    const left = small ? 8 : (yMin <= -0.005 && yMax < .05 ? 55 : 37);
    const right = w - (small ? 8 : 18);
    const bottom = height - (small ? 10 : 48);
    const top = small ? 10 : 13;
    const x = v => left + v / xMax * (right - left);
    const y = v => bottom - (v - yMin) / (yMax - yMin) * (bottom - top);
    function coords(line, points = line.values) {
      return points.map((v, i) => `${x(i * line.step).toFixed(2)},${y(v).toFixed(2)}`);
    }
    let html = `<svg width="100%" height="${height}" viewBox="0 0 ${w} ${height}" aria-hidden="true" class="gp-svg">`;
    if (!small) {
      for (const value of ticks) {
        html += `<path d="M${left} ${y(value)}H${right}"/><text x="${left-7}" y="${y(value)+4}" text-anchor="end">${value}</text>`;
      }
      for (const value of xTicks) {
        html += `<path d="M${x(value)} ${top}V${bottom}"/><text x="${x(value)}" y="${bottom+17}" text-anchor="middle">${value}</text>`;
      }
      html += `<text class="axis-title" x="${(left+right)/2}" y="${height-6}" text-anchor="middle">${axis}</text>`;
    }
    for (const line of lines) {
      if (line.low) {
        const band = coords(line, line.low).concat(coords(line, line.high).reverse());
        html += `<polygon points="${band.join(' ')}" fill="${line.color}" fill-opacity=".105"/>`;
      }
    }
    for (const line of lines) {
      const points = coords(line);
      html += `<polyline fill="none" stroke="${line.color}" stroke-width="${line.strong ? 2.9 : 1.7}" opacity="${line.fade ? .72 : 1}" points="${points.join(' ')}" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="${line.dash || 'none'}"/>`;
      if (line.markers) {
        html += line.values.map((v, i) => `<circle cx="${x(i*line.step)}" cy="${y(v)}" r="${line.strong ? 4 : 2.8}" stroke="${line.color}" fill="white" stroke-width="2"/>`).join('');
      }
    }
    host.innerHTML = html + '<g class="probe-cursor"></g></svg>';
    const cursor = host.querySelector('.probe-cursor');
    const inspect = event => {
      if (event.pointerType === 'touch' && event.type === 'pointermove') return;
      const px = event.clientX - host.getBoundingClientRect().left;
      pick(clamp((px-left)/(right-left), 1)*xMax);
    };
    host.onpointermove = host.onpointerdown = inspect;
    return value => {
      let markers = `<path d="M${x(value)} ${top}V${bottom}" stroke="#506d84" stroke-width="1.2" stroke-dasharray="3 3"/>`;
      for (const line of lines) {
        const i = Math.round(value / line.step);
        if (i >= line.values.length || line.fade) continue;
        markers += `<circle cx="${x(i*line.step)}" cy="${y(line.values[i])}" r="${line.strong ? 5.3 : 4}" fill="${line.color}" stroke="white" stroke-width="1.8"/>`;
      }
      cursor.innerHTML = markers;
    };
  }

  function net(mlp) {
    const ys = [11, 28, 45, 62];
    const edges = ys.flatMap(y => (mlp ? ys : [36]).map(z =>
      `<line x1="11" y1="${y}" x2="${mlp ? 52 : 92}" y2="${z}"/>`));
    if (mlp) ys.forEach(y => edges.push(`<line x1="52" y1="${y}" x2="92" y2="36"/>`));
    const nodes = (x, c) => ys.map(y => `<circle cx="${x}" cy="${y}" r="5.2" fill="${c}"/>`).join('');
    return `<svg viewBox="0 0 104 73" aria-hidden="true"><g stroke="#8ba0b1" stroke-width="1.25">${edges.join('')}</g>${nodes(11, mlp ? '#ed9e33' : '#39a879')}${mlp ? nodes(52, '#39a879') : ''}<circle cx="92" cy="36" r="6" fill="#ed9e33"/></svg>`;
  }

  // Abbreviated examples follow the paper's supplementary template values.
  function example() {
    const t = state.task;
    const names = ['Travis County, Texas and Harris County, Texas', 'Springfield, Illinois',
      'Springfield, Illinois', 'A = POLYGON ((0 0, 4 0, 4 4, 0 4, 0 0))\nB = POLYGON ((1 1, 2 1, 2 2, 1 2, 1 1))'][t];
    const instruction = ['Calculate the gravity interaction from the two populations.',
      'Calculate local Moran’s I from the city’s median household income and the incomes of its neighbors.',
      'Is the named city located in this state?', 'Classify the spatial relation of A with respect to B.'][t];
    const data = ['Travis County, Texas, USA (30.33, −97.78) · 1,275,000 people\nHarris County, Texas, USA (29.86, −95.39) · 4,680,000 people',
      names + ' · Median household income $56,000', names, names][t];
    const rule = ['Return only the gravity value.', 'Return the local Moran’s I value.',
      'For ambiguous names, check whether the place exists in this state. Return 1 for yes and 0 for no or unknown.',
      'Return one integer. 0 contains, 1 crosses, 2 disjoint, 3 equals, 4 overlaps, 5 touches, 6 within.'][t];
    return [names, names + '\n' + instruction, `You are a GIScientist.\n${data}\n${instruction}\n${rule}`][state.prompt];
  }

  let flowCursor;
  function framework() {
    const m = focus();
    const t = state.task;
    const curve = series();
    const inputs = ['Travis County ↔ Harris County', 'Springfield, Illinois', 'Springfield ∈ Illinois?', 'Polygon A ↔ Polygon B'];
    const context = ['Populations & coordinates', 'Focal income only', 'Rule for ambiguous names', 'Seven relation codes'];
    const targets = ['Gravity index', 'Local Moran’s I', 'City in state', 'Spatial predicate'];
    $('#flow-example').innerHTML = `<b>${inputs[t]}</b><small>${['Entities only','Add task instruction',context[t]][state.prompt]}</small>`;
    $('#example-prompt').textContent = example();
    $('.gp-prompt summary').textContent = `Example prompt · ${tasks[t]} / ${prompts[state.prompt]}`;
    $('#flow-stack').innerHTML = `<div>Input · ${state.model === 0 ? '[CLS]' : 'last token'}</div>
      <div class="flow-blocks"><span>Layer 1</span><strong></strong><span>Layer ${m.layers}</span></div>
      <div>Output</div>`;
    $('#flow-vector').textContent = m.hidden < 1000 ? 'Full vector · 896 dimensions' : `PCA · ${m.hidden.toLocaleString('en-US')} → 1,000`;
    all('#flow-nets button').forEach((b, i) => {
      b.setAttribute('aria-pressed', i === state.probe);
      b.querySelector('small').textContent = i ? '256 units · ReLU' : t < 2 ? 'Ridge regression' : 'Logistic regression';
    });
    $('#flow-target').textContent = `${targets[t]} · ${t < 2 ? 'value' : t === 2 ? '2 classes' : '7 classes'}`;
    $('#flow-score').innerHTML = `<small>${metric(t)}</small><strong></strong>`;
    document.dispatchEvent(new CustomEvent('geoprobe:experiment', {detail:{...state}}));
    flowCursor = plot($('#flow-plot'), {
      lines: curve ? [{ values: curve, color: ink, strong: true, step: 1 }] : [],
      yMin: t === 2 ? .47 : -.025, yMax: [.9, .68, .92, .8][t], xMax: m.layers,
      pick: v => moveLayer(Math.round(v)), small: true, height: 68
    });
  }

  const selection = () => {
    const value = $('#compare-model').value;
    const ids = value === 'paper' ? paperGroup : value === 'none' ? [] : [Number(value)];
    return [...new Set([state.model, ...ids])];
  };
  let cursors;
  function curves() {
    const t = state.task;
    const ids = selection();
    const normalized = $('#layer-axis').value === 'depth';
    const max = normalized ? 1 : Math.max(...ids.map(i => models[i].layers));
    const axis = normalized ? 'Normalized depth' : 'Layer number';
    const xTicks = [0,.25,.5,.75,1].map(v => v*max);
    const yAxes = [
      [-.025, .89, [0,.2,.4,.6,.8]], [-.035, .66, [0,.2,.4,.6]],
      [.48, .92, [.5,.6,.7,.8,.9]], [.1, .79, [.2,.4,.6]]
    ];
    const [yMin, yMax, ticks] = yAxes[t];
    const hasGap = ids.some(i => !series(i, 2));
    $('#curve-title').textContent = `${metric(t)} · ${focus().name}`;
    $('#curve-story').textContent = curveNote[t];
    $('#curve-ref').href = `assets/research/geoprobe/geoprobe-paper.pdf#page=${pages[t]}`;
    $('#curve-ref').textContent = `View printed Fig. ${3+t}`;
    $('#missing').hidden = !hasGap;
    $('#missing').textContent = hasGap ? 'Qwen2-72B has no verified complex-prompt linear curve for containment. Its 29-row file duplicates the 7B run. The printed score remains available in Table 4.' : '';
    $('#curve-legend').innerHTML = ids.map(i => `<button data-model="${i}" aria-pressed="${i===state.model}">${dot(modelColor(i))}${models[i].name}</button>`).join('');
    $('#curves').innerHTML = prompts.map((p, i) =>
      `<div class="gp-plot-card ${i === state.prompt ? 'chosen' : ''}"><button data-select-prompt="${i}" class="plot-title"><span>${p} prompt</span><strong></strong></button><div class="gp-plot"></div><div class="chart-foot"></div></div>`).join('');
    cursors = all('#curves .gp-plot').map((host, p) => {
      const lines = ids.slice().reverse().filter(i => series(i, p)).map(i => ({
        values: series(i, p), color: modelColor(i), step: normalized ? 1/models[i].layers : 1,
        strong: i === state.model, fade: i !== state.model && ids.length > 2
      }));
      return plot(host, { lines, yMin, yMax, ticks, xMax: max, xTicks, axis,
        pick: v => moveLayer(Math.round(normalized ? v * focus().layers : v)) });
    });
    updateCursor();
  }

  function updateCursor() {
    const m = focus();
    const { layer, prompt, task, probe } = state;
    const depth = layer / m.layers;
    const selected = series();
    const value = selected?.[layer];
    all('[data-layer]').forEach(range => { range.max = m.layers; range.value = layer; });
    all('[data-layer-label]').forEach(el => { el.textContent = `Layer ${layer} / ${m.layers}`; });
    $('[data-depth]').textContent = `${Math.round(depth * 100)}% depth`;
    $('.flow-blocks strong').textContent = layer ? `Reading layer ${layer}` : 'Embedding';
    $('.flow-blocks').style.setProperty('--position', `${depth*100}%`);
    $('#flow-score strong').textContent = selected ? fmt(value) : 'No curve';
    flowCursor(layer);
    const comparison = $('#compare-model').value;
    const normalized = $('#layer-axis').value === 'depth';
    all('#curves .gp-plot-card').forEach((card, p) => {
      const curve = series(state.model, p);
      cursors[p](normalized ? depth : layer);
      card.querySelector('button').setAttribute('aria-pressed', p === prompt);
      card.classList.toggle('chosen', p === prompt);
      const score = card.querySelector('strong');
      score.style.color = modelColor(state.model);
      score.textContent = fmt(curve?.[layer]);
      const foot = card.querySelector('.chart-foot');
      if (comparison !== 'paper' && comparison !== 'none' && +comparison !== state.model) {
        const other = models[+comparison];
        const j = normalized ? Math.round(depth*other.layers) : layer;
        const v = series(+comparison,p)?.[j];
        const info = j > other.layers ? `ends at L${other.layers}` : `L${j} &nbsp; ${fmt(v)}`;
        foot.innerHTML = `${dot(modelColor(+comparison))}${other.name} · ${info}`;
      } else if (curve) {
        const i = maxIndex(curve);
        foot.textContent = `Curve peak ${fmt(curve[i])} at layer ${i}`;
      } else foot.textContent = 'Focus curve unavailable';
    });
    $('#best-layer').disabled = !selected;
    const table = m.table[prompt][2*task+probe];
    const current = selected ? `Layer ${layer} scores ${fmt(value)}` : 'Layer score unavailable';
    $('#layer-out').textContent = `${current} · Table 4 reports ${fmt(table)}`;
  }

  function stopSweep() {
    clearInterval(sweep);
    sweep = null;
    all('[data-sweep]').forEach(b => {
      b.setAttribute('aria-pressed', 'false');
      b.textContent = '▶ Play layers';
    });
  }
  function moveLayer(value) {
    if (sweep) stopSweep();
    state.layer = clamp(value, focus().layers);
    updateCursor();
  }
  function playLayers() {
    if (sweep) return stopSweep();
    moveLayer(0);
    all('[data-sweep]').forEach(b => {
      b.setAttribute('aria-pressed', 'true');
      b.textContent = 'Ⅱ Pause';
    });
    sweep = setInterval(() => {
      state.layer++;
      updateCursor();
      if (state.layer >= focus().layers) stopSweep();
    }, 5400/focus().layers);
  }

  function setExperiment(change) {
    stopSweep();
    const depth = state.layer / focus().layers;
    const previous = state.model;
    Object.assign(state, change);
    if (change.layer == null) state.layer = Math.round(depth*focus().layers);
    state.layer = clamp(state.layer, focus().layers);
    const compare = $('#compare-model');
    if (compare.value === String(state.model)) {
      compare.value = previous === state.model ? 'none' : String(previous);
    }
    for (const opt of compare.options) opt.disabled = opt.value === String(state.model);
    for (const el of all('[data-bind]')) {
      const value = state[el.dataset.bind];
      if (el.matches('select')) el.value = value;
      else [...el.children].forEach((b, i) => b.setAttribute('aria-pressed', value === i));
    }
    framework();
    curves();
    if ($('#mean-group').value === 'focus') averages();
  }

  function initControls() {
    const choices = { model: models.map(m => m.name), prompt: prompts, task: tasks, probe: probes };
    all('[data-bind]').forEach(el => {
      const key = el.dataset.bind;
      if (el.matches('select')) {
        el.innerHTML = options(choices[key]);
        el.onchange = () => setExperiment({[key]: Number(el.value)});
      } else {
        el.innerHTML = choices[key].map((v, i) => `<button type="button">${key === 'task' ? '<small>Fig. '+(i+3)+'</small>' : ''}${v}</button>`).join('');
        [...el.children].forEach((b, i) => { b.onclick = () => setExperiment({[key]:i}); });
      }
    });
    $('#flow-nets').innerHTML = probes.map((name, i) => `<button type="button">${net(i)}<span>${name} probe<small></small></span></button>`).join('');
    all('#flow-nets button').forEach((button, probe) => { button.onclick = () => setExperiment({probe}); });
    all('[data-layer]').forEach(el => { el.oninput = () => moveLayer(+el.value); });
    all('[data-sweep]').forEach(el => { el.onclick = playLayers; });
    $('#compare-model').innerHTML = '<option value="paper">Paper’s seven models</option><option value="none">Focus only</option>' + options(choices.model);
    $('#compare-model').onchange = $('#layer-axis').onchange = curves;
    $('#curve-legend').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      setExperiment({model:+b.dataset.model});
      if (e.detail === 0) $('#curve-legend button').focus();
    };
    $('#curves').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      setExperiment({prompt:+b.dataset.selectPrompt});
      if (e.detail === 0) $('#curves button[aria-pressed=true]').focus();
    };
    $('#best-layer').onclick = () => moveLayer(maxIndex(series()));
    $('#share-view').onclick = async event => {
      const button = event.currentTarget;
      const link = new URL(location.href);
      link.hash = 'results';
      link.search = new URLSearchParams({...state, compare:$('#compare-model').value, axis:$('#layer-axis').value});
      try {
        await navigator.clipboard.writeText(link.href);
        button.textContent = 'Link copied';
      } catch {
        window.prompt('Copy this figure link', link.href);
      }
      setTimeout(() => { button.textContent = 'Copy view link'; }, 2000);
    };
    all('[data-finding]').forEach(link => {
      link.onclick = e => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        const view = new URL(link.href).searchParams;
        $('#compare-model').value = view.get('compare');
        $('#layer-axis').value = 'depth';
        setExperiment({task:+view.get('task'), model:+view.get('model'), probe:0,
          prompt:+view.get('prompt'), layer:+view.get('layer')});
        location.hash = 'results';
        $('#results').scrollIntoView();
        $('#focus-model').focus({preventScroll:true});
      };
    });
    const params = new URLSearchParams(location.search);
    const change = {};
    for (const [key, values] of Object.entries(choices)) {
      const v = params.get(key);
      if (v && values[+v] != null) change[key] = +v;
    }
    if (/^\d+$/.test(params.get('layer'))) change.layer = Number(params.get('layer'));
    for (const [key, id] of [['compare','#compare-model'],['axis','#layer-axis']]) {
      if ([...$(id).options].some(o => o.value === params.get(key))) $(id).value = params.get(key);
    }
    setExperiment(change);
  }

  // Compute Figure 7 from the paper's model roster. Keep the denominators
  // explicit when a model has no usable curve for the chosen experiment.
  const depths = Array.from({length:101}, (_, i) => i/100);
  function summarize(curves) {
    if (!curves.length) return null;
    const values = [], low = [], high = [];
    for (const d of depths) {
      const xs = curves.map(curve => {
        const k = d * (curve.length - 1);
        const j = Math.floor(k);
        return curve[j] + (k-j)*(curve[Math.ceil(k)]-curve[j]);
      });
      const mean = xs.reduce((sum, v) => sum + v, 0) / xs.length;
      const sd = xs.length > 1 ? Math.sqrt(xs.reduce((sum,v) => sum + (v-mean)**2,0)/(xs.length-1)) : 0;
      values.push(mean);
      low.push(mean-sd);
      high.push(mean+sd);
    }
    return { values, low, high, step:.01, n: curves.length };
  }

  let moveMean;
  function averages() {
    const group = $('#mean-group').value;
    const members = group === 'focus' ? [focus()] : models.filter(m => m.name.startsWith(group));
    const probe = $('#mean-probe').selectedIndex;
    $('#bands').disabled = members.length < 2;
    $('#mean-plots').innerHTML = tasks.map((name,t) =>
      `<div class="gp-mean"><h3><span>(${'abcd'[t]}) ${name}</span><small>${metric(t)}</small></h3>
        <div class="gp-plot"></div><div class="mean-values"></div></div>`).join('');
    const update = all('#mean-plots .gp-mean').map((card,t) => {
      const stats = prompts.map((_,p) => summarize(members.map(m => m.series[t][probe][p]).filter(Boolean)));
      const lines = stats.map((s,p) => s && ({ ...s, color:promptColors[p],
        low: $('#bands').checked && members.length > 1 ? s.low : null })).filter(Boolean);
      const floor = [.0, .0, .5, .1][t];
      const yMin = Math.min(floor, ...lines.flatMap(l => l.low || l.values))-.012;
      const yMax = Math.max(...lines.flatMap(l => l.low ? l.high : l.values))+.018;
      const step = yMax - yMin > .63 ? .2 : yMax - yMin > .3 ? .1 : .05;
      const ticks = [];
      for (let v = Math.ceil(yMin/step)*step; v < yMax; v+=step) ticks.push(+v.toFixed(2));
      const move = plot(card.querySelector('.gp-plot'), { lines, yMin, yMax, ticks, xMax:1,
        xTicks:[0,.25,.5,.75,1], axis:'Normalized depth', height:186, pick:v => moveMean(Math.round(v*100)) });
      return n => {
        move(n/100);
        card.querySelector('.mean-values').innerHTML = stats.map((s,i) =>
          `<span>${dot(promptColors[i])}${prompts[i]} <b>${fmt(s?.values[n])}</b>${s?.n !== members.length ? ' (n='+(s?.n || 0)+')' : ''}</span>`).join('');
      };
    });
    $('#mean-n').textContent = members.length === 1 ? members[0].name : `${members.length} models`;
    moveMean = n => {
      $('#mean-depth').value = n;
      $('#depth-value').textContent = n+'%';
      update.forEach(fn => fn(n));
    };
    moveMean(+$('#mean-depth').value);
  }

  let component = 1000;
  function renderPca() {
    const delta = $('#pca-delta').checked;
    const kValues = Object.keys(pca).map(Number);
    const lines = kValues.map((k,i) => ({
      color:pcaColors[i], values:pca[k].map((v,j) => v-(delta?pca[5000][j]:0)), step:20,
      markers:true, strong:k===component, dash:['none','6 4','3 3','8 3 2 3'][i]
    })).sort((a,b) => Number(a.strong)-Number(b.strong));
    $('#pca-axis').textContent = delta ? 'Difference in test R²' : 'Test R²';
    const move = plot($('#pca-plot'), {lines, xMax:80, xTicks:[0,20,40,60,80], axis:'Layer number',
      yMin:delta ? -.012 : -.03, yMax:delta ? .001 : .66, height:268,
      ticks:delta ? [-.012,-.009,-.006,-.003,0] : [0,.2,.4,.6],
      pick:v => selectLayer(Math.round(v/20)*20)});
    $('#pca-keys').innerHTML = kValues.map((k,i) =>
      `<button type="button" aria-pressed="${k===component}">${dot(pcaColors[i])} k = ${k.toLocaleString('en-US')}<b></b></button>`).join('');
    const keys = all('#pca-keys button');
    keys.forEach((b,i) => {
      b.onclick = e => {
        component = kValues[i];
        renderPca();
        if (e.detail === 0) $('#pca-keys [aria-pressed=true]').focus();
      };
    });
    function selectLayer(layer) {
      move(layer);
      $('#pca-layer').value = layer;
      $('#pca-depth').textContent = layer;
      const j = layer/20;
      keys.forEach((b,i) => { b.querySelector('b').textContent = fmt(pca[kValues[i]][j]-(delta?pca[5000][j]:0), 5); });
      const value = pca[component][j];
      $('#pca-out').textContent = `At layer ${layer}, k = ${component.toLocaleString('en-US')} gives R² = ${fmt(value,5)}. The gap from 5,000 components is ${fmt(Math.abs(value-pca[5000][j]),5)}.`;
    }
    $('#pca-layer').oninput = e => selectLayer(+e.target.value);
    selectLayer(+$('#pca-layer').value);
  }

  function download(filename, rows) {
    const blob = new Blob([rows.map(row => row.join(',')).join('\r\n')+'\r\n'], {type:'text/csv;charset=utf-8'});
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  function exportCurves() {
    const rows = [['model','task','prompt','probe','layer','normalized_depth','metric','score']];
    for (const i of selection()) {
      prompts.forEach((p,j) => {
        series(i,j)?.forEach((score,l) => {
          rows.push([models[i].name,tasks[state.task],p,probes[state.probe],l,l/models[i].layers,metric(state.task),score]);
        });
      });
    }
    download('geoprobe-layers.csv',rows);
  }

  function exportTable() {
    const rows = [['model','task','prompt','probe','metric','published_score']];
    models.forEach(m => tasks.forEach((t,i) => prompts.forEach((p,j) => probes.forEach((b,k) => {
      rows.push([m.name,t,p,b,metric(i),fmt(m.table[j][i*2+k])]);
    }))));
    download('geoprobe-table-4.csv',rows);
  }

  function table() {
    const t = +$('#table-task').value;
    const sort = +$('#table-order').value - 1;
    const records = models.map((m,i) => ({id:i, name:m.name, scores:m.table.flatMap(row => row.slice(2*t,2*t+2))}));
    const values = records.flatMap(r => r.scores);
    const low = Math.min(...values), high = Math.max(...values);
    if (sort >= 0) records.sort((a,b) => b.scores[sort]-a.scores[sort]);
    $('#table-note').textContent = `${metric(t)} · Published range ${fmt(low)} to ${fmt(high)}`;
    const header = `<thead><tr><th rowspan="2" scope="col">Model</th>${prompts.map(p => `<th colspan="2" scope="colgroup">${p}</th>`).join('')}</tr>
      <tr>${prompts.map(() => '<th scope="col">Linear</th><th scope="col">MLP</th>').join('')}</tr></thead>`;
    const body = records.map(r => {
      const cells = r.scores.map((score,i) => {
        const ratio = (score-low)/(high-low);
        const label = [r.name, prompts[Math.floor(i/2)], probes[i%2], fmt(score)].join(' · ');
        return `<td><button data-model="${r.id}" data-col="${i}" aria-label="${label}" style="background:rgba(3,103,102,${.02 + .95*ratio});color:${ratio>.715?'white':'#0a1d2f'}">${fmt(score)}</button></td>`;
      }).join('');
      return `<tr><th scope="row">${r.name.replaceAll('-', '-<wbr>')}</th>${cells}</tr>`;
    });
    $('#score-table').innerHTML = `<caption class="sr-only">${tasks[t]} · Table 4</caption>${header}<tbody>${body.join('')}</tbody>`;
  }

  async function start() {
    const response = await fetch('assets/research/geoprobe/scores.json');
    if (!response.ok) throw new Error('Scores unavailable');
    ({ models, pca } = await response.json());
    initControls();
    $('#download-data').onclick = exportCurves;
    $('#export-table').onclick = exportTable;
    $('#table-task').innerHTML = options(tasks);
    $('#table-task').value = 3;
    $('#table-order').innerHTML = options(['Paper order', ...prompts.flatMap(p => probes.map(b => p+' · '+b))]);
    $('#table-task').onchange = $('#table-order').onchange = table;
    $('#score-table').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      const col = +b.dataset.col;
      const task = +$('#table-task').value;
      const model = +b.dataset.model;
      const prompt = Math.floor(col/2), probe = col%2;
      const curve = models[model].series[task][probe][prompt];
      setExperiment({ task, model, prompt, probe, layer:curve ? maxIndex(curve) : models[model].layers });
      location.hash = 'results';
      $('#results').scrollIntoView();
      $('#focus-model').focus({preventScroll:true});
    };
    table();
    $('#mean-group').onchange = $('#mean-probe').onchange = $('#bands').onchange = averages;
    $('#mean-depth').oninput = e => moveMean(+e.target.value);
    $('#pca-delta').onchange = renderPca;
    averages();
    renderPca();
    let size = window.innerWidth;
    let frame;
    window.addEventListener('resize', () => {
      if (size === window.innerWidth) return;
      size = window.innerWidth;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { framework(); curves(); averages(); renderPca(); });
    });
  }

  start().catch(error => {
    console.error(error);
    $('#data-error').hidden = false;
    $('#data-error').innerHTML = 'The figure data could not be loaded. <a href="assets/research/geoprobe/geoprobe-paper.pdf">View the original figures in the paper.</a>';
  });
})();
