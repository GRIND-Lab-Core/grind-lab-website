(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const names = ['Llama-3-8B', 'Qwen3-8B', 'Llama-3-70B', 'Qwen2-72B'];
  const levels = ['Naïve', 'Simple', 'Complex'];
  const tasks = ['Gravity', 'Local Moran’s I', 'Containment'];
  const stories = [
    'The blue scale shows mean absolute gravity-index error. Darker counties have larger errors. Compare the same model with and without the population and coordinate inputs.',
    'Darker purple indicates a larger average error for local Moran’s I. The model gets the focal city’s income only in the complex prompt.',
    'Yellow indicates a higher share of correct city–state predictions. Compare the complex prompt with the two simpler prompts for the same model.'
  ];
  const colors = [
    ['#f5faff','#c5deee','#7dbbda','#3487bf','#064883'],
    ['#f4fbff','#bfdae9','#97b1d2','#9064a4','#500052'],
    ['#440154','#3b528b','#21918c','#5ec962','#fde725']
  ];
  const limits = [40,8,1];
  const missing = '#f4d79c';
  const scales = colors.map(stops => Array.from({length:257},(_,i) => {
    const position = i/256*(stops.length-1);
    const a = Math.min(stops.length-2,Math.floor(position));
    const rgb = [1,3,5].map(j => {
      const start = parseInt(stops[a].slice(j,j+2),16);
      const end = parseInt(stops[a+1].slice(j,j+2),16);
      return Math.round(start+(end-start)*(position-a));
    });
    return 'rgb('+rgb.join(',')+')';
  }));
  let task = 0, view = 11, county, pinned = null;
  let data, paths, thumbs, tiles;
  const stops = [0, .25, .5, 1, 2, 4, 8];
  const contrast = $('#map-contrast');
  function shade(value, t = task) {
    if (value == null) return missing;
    let f = Math.min(1, value/limits[t]);
    if (t === 1 && contrast.checked && f < 1) {
      const j = stops.findIndex(stop => stop > value);
      const progress = (value - stops[j-1]) / (stops[j]-stops[j-1]);
      f = (j-1+progress)/(stops.length-1);
    }
    return scales[t][Math.round(256*f)];
  }
  const score = value => value == null ? 'No data' : value.toFixed(3);

  function showCounty(i) {
    if (county != null) paths[county].classList.remove('is-county');
    county = i;
    if (i == null) return;
    paths[i].classList.add('is-county');
    $('#county-value').textContent = data.counties[i][1]+' · '+score(data.maps[task][view][i]);
    $('#map-status').textContent = data.counties[i][1] + (pinned == null ? ' · Select a county to keep it in view.' : ' · Selected. Click again or reset to release.');
    tiles.forEach((button,j) => {
      const value = score(data.maps[task][j][i]);
      button.querySelector('span').textContent = value;
      button.setAttribute('aria-label', names[Math.floor(j/3)]+' · '+levels[j%3]+' · '+data.counties[i][1]+' · '+value);
    });
  }

  function enlarge(index) {
    view = index;
    $('#map-title').textContent = names[Math.floor(index/3)]+' · '+levels[index%3]+' prompt';
    tiles.forEach((b,j) => b.setAttribute('aria-pressed',j === view));
    const values = data.maps[task][view];
    paths.forEach((path,i) => path.setAttribute('fill',shade(values[i])));
    showCounty(county);
  }

  function drawMaps(t) {
    task = t;
    [...$('#map-tasks').children].forEach((b,i) => b.setAttribute('aria-pressed',i === task));
    $('#map-story').textContent = stories[t];
    $('#map-ref').href = 'assets/research/geoprobe/geoprobe-paper.pdf#page='+[15,16,18][t];
    $('#map-ref').textContent = `View printed Fig. ${t+3}`;
    $('#contrast-setting').hidden = t !== 1;
    const ticks = t === 1 && contrast.checked ? stops : [0, limits[t]];
    const ramp = `<div class="map-ramp"><i style="background:linear-gradient(90deg,${colors[t].join(',')})"></i>
      <div>${ticks.map(v => `<span>${v}</span>`).join('')}</div></div>`;
    $('#map-scale').innerHTML = `<b>${t===2?'Fraction correct':'Mean absolute error'}</b> ${ramp} <span><i style="background:${missing}"></i> No data</span>`;
    // Draw all 12 miniature county views for this task from the same paths.
    const [width, height] = data.size;
    tiles.forEach((tile,j) => {
      const canvas = tile.querySelector('canvas');
      const ctx = canvas.getContext('2d');
      ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
      ctx.clearRect(0,0,width,height);
      ctx.lineWidth = 3;
      data.maps[t][j].forEach((v,i) => {
        ctx.fillStyle = ctx.strokeStyle = shade(v);
        ctx.stroke(thumbs[i]);
        ctx.fill(thumbs[i], 'evenodd');
      });
    });
    enlarge(view);
  }

  // Only link the matching geographic panel for the four base models with
  // released maps. Map files are independent of any selected hidden layer.
  let experiment;
  function preview() {
    if (!data || !experiment || !thumbs) return;
    const m = [5,16,9,18].indexOf(experiment.model);
    const available = m !== -1 && experiment.task < 3 && !experiment.probe;
    const anchor = $('#flow-map');
    anchor.hidden = !available;
    if (!available) return;
    const index = 3*m + experiment.prompt;
    const canvas = anchor.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    const [width,height] = data.size;
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    ctx.clearRect(0,0,width,height);
    ctx.lineWidth = 6;
    data.maps[experiment.task][index].forEach((v,i) => {
      ctx.fillStyle = ctx.strokeStyle = shade(v, experiment.task);
      ctx.stroke(thumbs[i]);
      ctx.fill(thumbs[i],'evenodd');
    });
    anchor.onclick = () => {
      if (task !== experiment.task) drawMaps(experiment.task);
      enlarge(index);
    };
  }
  document.addEventListener('geoprobe:experiment', e => {
    experiment = e.detail;
    preview();
  });

  async function start() {
    const response = await fetch('assets/research/geoprobe/counties.json');
    if (!response.ok) throw new Error('No map data');
    data = await response.json();
    const map = $('#map-large');
    const home = data.counties.findIndex(c => c[0] === '47093');
    const search = $('#county-search');
    map.innerHTML = `<svg viewBox="-6 -6 ${data.size[0]+12} ${data.size[1]+12}" role="img" aria-label="County map of the contiguous United States. Use the county search for keyboard access." fill-rule="evenodd">${data.counties.map((c,i) => `<path data-i="${i}" d="${c[2]}"/>`).join('')}</svg>`;
    paths = [...map.querySelectorAll('path')];
    thumbs = data.counties.map(c => new Path2D(c[2]));
    const countyNames = data.counties.map((c,i) => ({i, name:c[1]})).sort((a,b) => a.name.localeCompare(b.name));
    $('#county-list').innerHTML = countyNames.map(c => `<option value="${c.name}"></option>`).join('');
    const lookup = () => {
      const key = search.value.trim().toLowerCase();
      const match = countyNames.find(c => c.name.toLowerCase() === key);
      if (match) {
        pinned = match.i;
        showCounty(pinned);
      } else if (!key) {
        pinned = null;
        showCounty(home);
      } else {
        $('#county-value').textContent = 'Select a county and state from the list.';
      }
    };
    search.addEventListener('input',lookup);
    search.addEventListener('change',lookup);
    map.addEventListener('pointerover', e => {
      if (pinned == null && e.pointerType !== 'touch' && e.target.dataset.i != null) showCounty(+e.target.dataset.i);
    });
    map.addEventListener('click', e => {
      const i = e.target.dataset.i;
      if (i == null) return;
      pinned = pinned === +i ? null : +i;
      search.value = '';
      showCounty(+i);
    });
    $('#map-tasks').innerHTML = tasks.map((name,t) => `<button><small>Fig. ${t+3}b</small>${name}</button>`).join('');
    [...$('#map-tasks').children].forEach((button,t) => { button.onclick = () => drawMaps(t); });
    $('#map-matrix').innerHTML = '<span></span>'+names.map(n => `<b>${n}</b>`).join('') +
      levels.map((level,p) => `<b>${level}</b>`+names.map((_,m) =>
        `<button type="button" data-map="${m*3+p}"><canvas width="304" height="191" aria-hidden="true"></canvas><span></span></button>`).join('')).join('');
    tiles = [...$('#map-matrix').querySelectorAll('button')].sort((a,b) => +a.dataset.map - +b.dataset.map);
    tiles.forEach((b,i) => { b.onclick = () => enlarge(i); });
    $('#reset-map').onclick = () => {
      search.value = '';
      pinned = null;
      showCounty(home);
      enlarge(11);
    };
    contrast.onchange = () => {
      drawMaps(task);
      preview();
    };
    showCounty(home);
    drawMaps(0);
    preview();
  }

  start().catch(error => {
    console.error(error);
    $('#map-title').textContent = 'County data unavailable. See the linked paper for the original maps.';
  });
})();
