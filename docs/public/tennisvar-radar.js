(() => {
  const root = document.getElementById('tennisvar-radar-preview');
  const node = document.getElementById('tennisvar-radar-chart');
  if (!root || !node || !window.echarts) return;
  const chart = echarts.init(node, null, {renderer: 'svg'});
  const metrics = ['T-F1@8', 'T-F1@16', 'T-IoU@4', 'F-Acc@8', 'F-Acc@16', 'Hier. F1', 'Key Acc.', 'ROUGE-L', 'CIDEr', 'BLEU-4'];
  const fullNames = ['Temporal F1@8', 'Temporal F1@16', 'Temporal IoU@4', 'Frame accuracy@8', 'Frame accuracy@16', 'Hierarchical tactic F1', 'Key-action accuracy', 'ROUGE-L', 'CIDEr', 'BLEU-4'];
  const models = [
    {name: 'TennisVAR', symbol: 'circle', line: 'solid', color: 1},
    {name: 'Qwen3-VL-8B · SFT', symbol: 'rect', line: 'dashed', color: 2},
    {name: 'InternVL3-8B · SFT', symbol: 'triangle', line: 'dotted', color: 3},
    {name: 'Qwen2.5-VL-7B · SFT', symbol: 'diamond', line: 'solid', color: 4},
    {name: 'GPT-5.5 · Zero-shot', symbol: 'diamond', line: 'dashed', color: 5},
    {name: 'Gemini-3.1-Pro · Zero-shot', symbol: 'rect', line: 'solid', color: 6},
    {name: 'Claude-Sonnet-4.6 · Zero-shot', symbol: 'triangle', line: 'dotted', color: 5},
    {name: 'Qwen3-VL-8B · Zero-shot', symbol: 'circle', line: 'dotted', color: 2},
    {name: 'Gemini-3-Pro · Zero-shot', symbol: 'diamond', line: 'dashed', color: 6},
    {name: 'Claude-Opus-4.6 · Zero-shot', symbol: 'rect', line: 'solid', color: 5},
    {name: 'Qwen2.5-VL-7B · Zero-shot', symbol: 'triangle', line: 'dashed', color: 4},
    {name: 'Qwen2.5-VL-3B · Zero-shot', symbol: 'rect', line: 'dotted', color: 4},
    {name: 'DeepSeek-VL2 · Zero-shot', symbol: 'circle', line: 'dashed', color: 3},
    {name: 'Llama-4-Maverick · Zero-shot', symbol: 'triangle', line: 'solid', color: 6},
    {name: 'Llama-4-Scout · Zero-shot', symbol: 'diamond', line: 'dotted', color: 3}
  ];
  models.forEach(m => { m.group = m.name === 'TennisVAR' ? 'ours' : m.name.includes('SFT') ? 'sft' : /^(GPT|Gemini|Claude)/.test(m.name) ? 'closed' : 'open'; });
  // Read the main table so the chart and published numbers stay in sync.
  const rows = [...document.querySelectorAll('.main-results tbody tr')].filter(row => row.cells.length === 12);
  models.forEach(model => {
    const baseName = model.name.split(' · ')[0];
    const row = rows.find(candidate => {
      const label = candidate.cells[0].textContent.trim();
      const setting = candidate.parentElement.getAttribute('aria-label') || '';
      if (model.group === 'ours') return label === 'TennisVAR (Ours)';
      return label === baseName && (model.group === 'sft'
        ? setting === 'Supervised fine-tuning'
        : setting === (model.group === 'open' ? 'Open-source zero-shot' : 'Closed-source zero-shot'));
    });
    if (!row) throw new Error('Missing benchmark row: ' + model.name);
    model.values = [...row.cells].slice(1, 11).map(cell => Number(cell.textContent.trim()));
    if (model.values.some(value => !Number.isFinite(value))) throw new Error('Invalid benchmark values: ' + model.name);
  });
  const maxima = [80,80,60,50,55,75,55,60,30,40];
  const knots = maxima.map(max => [0,0.2,5,20,max * 0.75,max]);
  function project(value, axis) {
    if (mode === 'raw') return value;
    const ticks = knots[axis];
    for (let j = 1; j < ticks.length; j++) {
      if (value <= ticks[j]) return 20 * (j - 1 + (value - ticks[j - 1]) / (ticks[j] - ticks[j - 1]));
    }
    return 100;
  }
  const probe = document.createElement('span');
  probe.hidden = true;
  root.appendChild(probe);
  function color(token) {
    probe.style.color = 'var(' + token + ')';
    return getComputedStyle(probe).color;
  }
  let selected = {};
  let mode = 'detail';
  let group = 'all';
  let firstRender = true;
  function render(animate = false) {
    const active = models.filter(m => group === 'all' || m.group === group || m.group === 'ours');
    const w = node.clientWidth;
    const compact = w < 480;
    const radius = compact ? Math.max(60, (w - 160) / 2) : Math.min((w - 180) / 2, 250);
    const cx = w / 2, cy = radius + (compact ? 66 : 52);
    const legendTop = cy + radius + 66;
    const fs = parseFloat(getComputedStyle(root).fontSize) || 14;
    const legendGroups = [
      {id: 'sft', title: group === 'closed' || group === 'open' ? 'TennisVAR' : 'TennisVAR & SFT', models: active.filter(m => m.group === 'ours' || m.group === 'sft')},
      {id: 'closed', title: 'Closed-source · Zero-shot', models: active.filter(m => m.group === 'closed')},
      {id: 'open', title: 'Open-source · Zero-shot', models: active.filter(m => m.group === 'open')}
    ].filter(entry => entry.models.length);
    const columns = w >= 680;
    const columnWidth = columns ? (w - 48) / legendGroups.length : Math.min(300, w - 32);
    let stackTop = legendTop;
    legendGroups.forEach((entry, index) => {
      entry.left = columns ? 24 + index * columnWidth : (w - columnWidth) / 2;
      entry.top = columns ? legendTop : stackTop;
      entry.height = 28 + entry.models.length * (fs + 12);
      stackTop += entry.height + 20;
    });
    const height = Math.ceil((columns ? legendTop + Math.max(...legendGroups.map(entry => entry.height)) : stackTop - 20) + 20);
    node.style.height = height + 'px';
    chart.resize();
    const ink = color('--foreground'), muted = color('--muted-foreground');
    const border = color('--border');
    const seriesColors = active.map(m => color('--viz-series-' + m.color));
    root.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    document.getElementById('radar-group').value = group;
    document.getElementById('radar-scale-description').textContent = mode === 'raw' ? 'Linear scale · All axes 0–100' : 'Expanded center · Nonlinear axes · Original scores';
    const ticks = [];
    legendGroups.forEach(entry => ticks.push({
      type: 'text', silent: true, x: entry.left, y: entry.top,
      style: {text: entry.title, fill: ink, font: '15px Georgia, "Times New Roman", serif'}
    }));
    if (mode === 'detail') {
      [0.2,5,20].forEach((value, j) => {
        const r = radius * (j + 1) / 5;
        ticks.push({type: 'text', silent: true, x: cx - r * .309, y: cy - r * .951, style: {text: String(value), fill: muted, fontSize: Math.max(11,fs - 2), align: 'center', verticalAlign: 'middle', backgroundColor: color('--background'), padding: [1,2]}});
      });
      metrics.forEach((_, i) => {
        if (compact) return;
        const angle = Math.PI / 2 + i * Math.PI * 2 / 10;
        [4].forEach(j => {
          const r = radius * j / 5;
          ticks.push({type: 'text', silent: true, x: cx + r * Math.cos(angle) + 9 * Math.sin(angle), y: cy - r * Math.sin(angle) + 9 * Math.cos(angle), style: {text: String(knots[i][j]), fill: muted, fontSize: Math.max(11,fs - 2), align: 'center', verticalAlign: 'middle', backgroundColor: color('--background'), padding: [1,2]}});
        });
      });
    } else {
      [20,40,60,80,100].forEach(v => ticks.push({type: 'text', silent: true, x: cx - radius * v / 100 * .309, y: cy - radius * v / 100 * .951, style: {text: String(v), fill: muted, fontSize: Math.max(11,fs - 2), align: 'center', verticalAlign: 'middle', backgroundColor: color('--background'), padding: [1,2]}}));
    }
    chart.setOption({
      animation: !firstRender && animate === true && !matchMedia('(prefers-reduced-motion: reduce)').matches,
      animationDurationUpdate: 450,
      backgroundColor: 'transparent',
      textStyle: {fontFamily: getComputedStyle(root).fontFamily, fontSize: fs},
      tooltip: {
        trigger: 'item', confine: true,
        backgroundColor: color('--popover'), borderColor: border,
        textStyle: {color: color('--popover-foreground'), fontSize: fs},
        formatter: p => '<strong>' + p.name + '</strong><br>' + fullNames.map((label, i) => label + ': ' + p.data.rawValues[i].toFixed(2)).join('<br>')
      },
      legend: legendGroups.map(entry => ({
        id: entry.id, orient: 'vertical', top: entry.top + 26, left: entry.left - 5,
        width: columnWidth - 12, itemWidth: 18, itemHeight: 9,
        itemGap: 12, selected,
        textStyle: {color: ink, fontSize: fs},
        formatter: name => name.split(' · ')[0],
        data: entry.models.map(m => ({name: m.name, icon: m.symbol}))
      })),
      radar: {
        center: [cx, cy], radius, startAngle: 90, splitNumber: 5,
        shape: 'polygon', axisNameGap: w < 480 ? 8 : 14,
        indicator: metrics.map((name, i) => ({name: mode === 'detail' ? name + '\n0–' + maxima[i] : name, max: 100, min: 0})),
        axisName: {color: ink, fontFamily: 'Georgia, "Times New Roman", serif', fontSize: 14, lineHeight: 18},
        axisLine: {lineStyle: {color: border, width: 1}},
        splitLine: {lineStyle: {color: border, width: 1}},
        splitArea: {show: false}
      },
      graphic: ticks,
      series: [{
        type: 'radar', emphasis: {focus: 'self'},
        data: active.map((m, i) => ({
          name: m.name, value: m.values.map(project), rawValues: m.values, symbol: m.symbol, symbolSize: i ? 4 : 6,
          lineStyle: {color: seriesColors[i], width: i ? 1.5 : 3, type: m.line, opacity: i ? .85 : 1},
          itemStyle: {color: seriesColors[i]},
          areaStyle: {color: seriesColors[i], opacity: i ? 0 : .045},
          label: {show: false}
        }))
      }]
    }, {replaceMerge: ['graphic', 'legend', 'series']});
    firstRender = false;
  }
  chart.on('legendselectchanged', event => {
    selected = {...selected, ...event.selected};
  });
  root.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click', () => {mode = button.dataset.mode; render(true);}));
  document.getElementById('radar-group').addEventListener('change', event => {group = event.target.value; render(true);});
  new ResizeObserver(() => render()).observe(node);
  new MutationObserver(() => render()).observe(document.documentElement, {attributes: true, attributeFilter: ['class','style','data-theme']});
  render();
})();
