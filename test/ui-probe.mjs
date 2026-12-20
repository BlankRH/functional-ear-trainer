#!/usr/bin/env node
// Headless end-to-end probe for the 功能和声 page controls.
// No dependencies: serves a patched copy of index.html with a fake AudioContext and a
// scripted scenario, runs Chrome/Edge headless with virtual time, then asserts the results.
// Usage: node test/ui-probe.mjs        (set CHROME_PATH to choose the browser)
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const PROBE = String.raw`(function(){
  class FakeParam {
    constructor(v){ this.value = v; }
    setValueAtTime(v){ this.value = v; return this; }
    exponentialRampToValueAtTime(v){ this.value = v; return this; }
    linearRampToValueAtTime(v){ this.value = v; return this; }
    cancelScheduledValues(){ return this; }
  }
  class FakeNode {
    constructor(ctx){ this.context = ctx; this.out = []; }
    connect(dest){ this.out.push(dest); return dest; }
    disconnect(){ this.out = []; }
  }
  class FakeGain extends FakeNode { constructor(ctx){ super(ctx); this.gain = new FakeParam(1); } }
  class FakeOsc extends FakeNode {
    constructor(ctx){ super(ctx); this.frequency = new FakeParam(440); this.detune = new FakeParam(0); this.type = 'sine'; this.onended = null; }
    start(t){ this.started = t; }
    stop(t){ this.stopped = t; }
  }
  class FakeBufferSource extends FakeNode {
    constructor(ctx){ super(ctx); this.buffer = null; this.playbackRate = new FakeParam(1); this.onended = null; }
    start(t){ this.started = t; }
    stop(t){ this.stopped = t; }
  }
  class FakeFilter extends FakeNode {
    constructor(ctx){ super(ctx); this.type = 'lowpass'; this.frequency = new FakeParam(350); this.gain = new FakeParam(0); this.Q = new FakeParam(1); }
  }
  class FakeCtx {
    constructor(){ this.sampleRate = 44100; this.state = 'running'; this.destination = new FakeNode(this); this.onstatechange = null; this.__t0 = performance.now(); }
    get currentTime(){ return (performance.now() - this.__t0) / 1000; }
    resume(){ this.state = 'running'; return Promise.resolve(); }
    suspend(){ this.state = 'suspended'; return Promise.resolve(); }
    close(){ this.state = 'closed'; return Promise.resolve(); }
    createGain(){ return new FakeGain(this); }
    createOscillator(){ return new FakeOsc(this); }
    createBufferSource(){ return new FakeBufferSource(this); }
    createBiquadFilter(){ return new FakeFilter(this); }
    decodeAudioData(){ return Promise.reject(new Error('no samples in probe')); }
  }
  window.AudioContext = FakeCtx;
  window.webkitAudioContext = FakeCtx;
})();`;

const TEST = String.raw`(async function(){
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const $ = id => document.getElementById(id);
  const out = { errors: [] };
  window.addEventListener('error', e => out.errors.push('err: ' + e.message));
  window.addEventListener('unhandledrejection', e => out.errors.push('rej: ' + ((e.reason && e.reason.message) || e.reason)));
  const origTone = window.tone;
  window.__tones = [];
  window.tone = function(m, t, d, v, style){ window.__tones.push([m, t, d, v, style || 0]); return origTone(m, t, d, v, style); };
  const take = () => { const x = window.__tones; window.__tones = []; return x; };
  const norm = list => { if (!list.length) return []; const t0 = list[0][1]; return list.map(x => [x[0], +((x[1] - t0)).toFixed(3), +x[2].toFixed(4), +x[3].toFixed(4), x[4]]); };
  const labels = () => ({ play: $('play').textContent, only: $('only').textContent, resolution: $('resolution').textContent, stop: $('stop').textContent });
  const rowOf = el => el && el.parentElement ? Array.from(el.parentElement.querySelectorAll('button')).map(b => b.id) : [];

  $('instrument').value = 'synth';
  $('instrument').dispatchEvent(new Event('change', { bubbles: true }));
  await sleep(100);

  // --- structure ---
  out.hasReplay = !!document.getElementById('replay');
  out.resolutionRow = rowOf($('resolution'));
  out.onlyRow = rowOf($('only'));
  out.changeRow = rowOf($('change'));
  out.onlyInDetails = !!$('only').closest('.degreeTools');
  out.replayIndexInResolutionRow = out.resolutionRow.indexOf('replay');
  out.initialZh = labels();
  out.resDisabledInitial = $('resolution').disabled;

  // --- quiz, note mode, zh ---
  take();
  $('play').click();
  await sleep(3000);
  out.labelDuringFirstPlay = labels().play;
  await sleep(22000);
  const first = take();
  out.firstPlay = { n: first.length, labelAfterHeard: labels().play };

  $('play').click();
  await sleep(3000);
  out.labelDuringReplay = labels().play;
  await sleep(22000);
  const replay = take();
  out.replay = { n: replay.length, labelAfterReplay: labels().play, sameAsFirstPlay: JSON.stringify(norm(first)) === JSON.stringify(norm(replay)) };

  take();
  $('only').click();
  await sleep(3000);
  const onlyTones = take();
  out.onlyNote = { n: onlyTones.length, tones: onlyTones.map(x => [x[0], +x[2].toFixed(2), +x[3].toFixed(2)]), labelAfterOnly: labels().play };

  take();
  $('resolution').click();
  await sleep(1500);
  out.resBeforeAnswer = { disabledWas: true, nowDisabled: $('resolution').disabled, tones: take().length };

  document.querySelector('#degrees button').click();
  await sleep(300);
  out.afterAnswer = { label: labels().play, resDisabled: $('resolution').disabled };
  take();
  $('resolution').click();
  await sleep(22000);
  const resTones = take();
  out.resolution = { n: resTones.length, labelAfter: labels().play, sameAsReplay: JSON.stringify(norm(resTones)) === JSON.stringify(norm(replay)), tail: resTones.slice(-5).map(x => [x[0], +x[2].toFixed(2)]) };

  $('next').click();
  await sleep(150);
  out.afterNext = { label: labels().play, resDisabled: $('resolution').disabled, degreeButtons: document.querySelectorAll('#degrees button').length };

  // --- language switch zh -> en in quiz ---
  $('langToggle').click();
  await sleep(150);
  out.enFresh = labels();
  out.enResDisabled = $('resolution').disabled;
  take();
  $('play').click();
  await sleep(3000);
  out.enDuringFirstPlay = labels().play;
  await sleep(22000);
  out.enAfterHeard = { label: labels().play, tones: take().length };
  document.querySelector('#degrees button').click();
  await sleep(300);
  out.enAfterAnswer = labels();
  $('langToggle').click();
  await sleep(150);
  out.zhAfterAnswer = labels();

  $('next').click();
  await sleep(150);
  out.zhFreshAgain = labels();
  $('langToggle').click();
  await sleep(150);
  out.enFreshAgain = labels();

  // --- listen mode labels ---
  document.querySelector('#tabs button[data-mode="listen"]').click();
  await sleep(150);
  out.enListen = labels();
  $('langToggle').click();
  await sleep(150);
  out.zhListen = labels();
  document.querySelector('#tabs button[data-mode="quiz"]').click();
  await sleep(150);
  out.zhQuizBack = labels();

  // --- chord degree mode labels + playback ---
  $('degreeType').value = 'chord';
  $('degreeType').dispatchEvent(new Event('change', { bubbles: true }));
  await sleep(200);
  out.zhChordQuiz = labels();
  $('langToggle').click();
  await sleep(150);
  out.enChordQuiz = labels();
  $('langToggle').click();
  await sleep(150);
  out.zhChordQuiz2 = labels();
  take();
  $('play').click();
  await sleep(3000);
  out.chordDuringFirstPlay = labels().play;
  await sleep(25000);
  out.chordPlay = { n: take().length, labelAfterHeard: labels().play };
  take();
  $('only').click();
  await sleep(3000);
  out.chordOnly = { n: take().length, labelAfterOnly: labels().play };

  // back to note mode
  $('degreeType').value = 'note';
  $('degreeType').dispatchEvent(new Event('change', { bubbles: true }));
  await sleep(200);
  out.finalZhQuiz = labels();
  out.finalAudioStatus = $('audioStatus').textContent;
  out.finalSampleStatus = $('sampleStatus').textContent;
  out.langNow = document.documentElement.lang;

  // --- merged incoming features: instruments, alt tensions, refs, listen alt, chord roots ---
  out.instrumentOptions = Array.from($('instrument').options).map(o => o.value);
  document.querySelector('#bottomNav button[data-page="ic"]').click();
  await sleep(200);
  out.icAltTab = !!document.querySelector('#icTabs button[data-ic="alt"]');
  document.querySelector('#icTabs button[data-ic="alt"]').click();
  await sleep(200);
  out.altUiZh = {
    poolLabel: $('icPoolLabel').textContent,
    altChordHidden: $('icAltChordWrap').hidden,
    altVoicingHidden: $('icAltVoicingWrap').hidden,
    autoHidden: $('icAutoLabel').hidden,
    rangeOptions: Array.from($('icRange').options).map(o => o.value),
    answerLabels: Array.from(document.querySelectorAll('#icAnswers button')).map(b => b.textContent),
    feedback: $('icFeedback').textContent
  };
  take();
  $('icPlay').click();
  await sleep(3000);
  out.altHeardFeedback = $('icFeedback').textContent;
  await sleep(6000);
  take();
  document.querySelector('#icAnswers button').click();
  await sleep(200);
  out.altAnswered = { feedback: $('icFeedback').textContent, splitDisabled: $('icSplit').disabled };
  $('langToggle').click();
  await sleep(200);
  out.altUiEn = {
    poolLabel: $('icPoolLabel').textContent,
    answerLabels: Array.from(document.querySelectorAll('#icAnswers button')).map(b => b.textContent),
    feedback: $('icFeedback').textContent,
    altChordOptions: Array.from($('icAltChord').options).map(o => o.textContent),
    poolOptions: Array.from($('icPool').options).map(o => o.textContent)
  };
  document.querySelector('#icTabs button[data-ic="chord"]').click();
  await sleep(200);
  $('refEvery').value = '1';
  $('refEvery').dispatchEvent(new Event('change', { bubbles: true }));
  await sleep(200);
  out.refUiEn = { panelHidden: $('refPanel').hidden, refKind: $('refKind').value, refKindText: $('refKind').selectedOptions[0].textContent, feedback: $('icFeedback').textContent };
  take();
  $('icPlay').click();
  await sleep(9000);
  const refTones = take();
  out.refsPlayed = { n: refTones.length, feedback: $('icFeedback').textContent };
  $('langToggle').click();
  await sleep(200);
  out.refUiZh = { feedback: $('icFeedback').textContent, poolLabel: $('icPoolLabel').textContent };
  $('refEvery').value = '0';
  $('refEvery').dispatchEvent(new Event('change', { bubbles: true }));
  await sleep(100);
  document.querySelector('#icTabs button[data-ic="listen"]').click();
  await sleep(200);
  out.listenTabsZh = Array.from(document.querySelectorAll('#listenTabs button')).map(b => b.textContent);
  document.querySelector('#listenTabs button[data-listen="alt"]').click();
  await sleep(200);
  out.listenAltZh = {
    intro: $('listenIntro').textContent,
    chords: Array.from(document.querySelectorAll('#listenChords button')).map(b => b.textContent),
    altChordWrapHidden: $('listenAltChordWrap').hidden,
    feedback: $('listenFeedback').textContent
  };
  take();
  document.querySelector('#listenChords button').click();
  await sleep(3000);
  out.listenAltPlayed = { feedback: $('listenFeedback').textContent, replayDisabled: $('listenReplay').disabled, tones: take().length };
  $('langToggle').click();
  await sleep(200);
  out.listenAltEn = { intro: $('listenIntro').textContent, chords: Array.from(document.querySelectorAll('#listenChords button')).map(b => b.textContent) };
  $('langToggle').click();
  await sleep(200);
  document.querySelector('#bottomNav button[data-page="degree"]').click();
  await sleep(200);
  $('degreeType').value = 'chord';
  $('degreeType').dispatchEvent(new Event('change', { bubbles: true }));
  await sleep(200);
  out.chordRootZh = {
    noteHidden: $('degreeNoteTargetSetting').hidden,
    rootHidden: $('degreeChordRootSetting').hidden,
    rootOptions: Array.from($('degreeChordRoot').options).map(o => o.textContent),
    rootValue: $('degreeChordRoot').value
  };
  $('langToggle').click();
  await sleep(200);
  out.chordRootEn = { rootOptions: Array.from($('degreeChordRoot').options).map(o => o.textContent), label: $('degreeChordRootSetting').textContent };
  $('langToggle').click();
  await sleep(200);

  // --- merged upstream: review triads + chord-pool stats localisation ---
  document.querySelector('#bottomNav button[data-page="ic"]').click();
  await sleep(200);
  document.querySelector('#icTabs button[data-ic="chord"]').click();
  await sleep(200);
  $('refEvery').value = '0';
  $('refEvery').dispatchEvent(new Event('change', { bubbles: true }));
  $('icPool').value = 'sevenths';
  $('icPool').dispatchEvent(new Event('change', { bubbles: true }));
  await sleep(200);
  take();
  $('icPlay').click();
  await sleep(7000);
  document.querySelector('#icAnswers button').click();
  await sleep(200);
  out.reviewZh = {
    hidden: $('icTriad').hidden,
    labels: Array.from(document.querySelectorAll('#icTriad button')).map(b => b.textContent),
    split: $('icSplit').textContent,
    replay: $('icReplay').textContent
  };
  const reviewBtn = document.querySelector('#icTriad button');
  if (reviewBtn) { reviewBtn.click(); await sleep(400); }
  out.reviewZh.splitAfter = $('icSplit').textContent;
  $('langToggle').click();
  await sleep(200);
  out.reviewEn = {
    labels: Array.from(document.querySelectorAll('#icTriad button')).map(b => b.textContent),
    split: $('icSplit').textContent,
    replay: $('icReplay').textContent
  };
  $('langToggle').click();
  await sleep(200);
  document.querySelector('#bottomNav button[data-page="stats"]').click();
  await sleep(250);
  out.chordPoolZh = {
    panelHidden: $('chordStatsPanel').hidden,
    label: document.querySelector('#chordStatsPanel label').firstChild.textContent,
    options: Array.from($('chordStatsPool').options).map(o => o.textContent),
    reset: $('learnReset').textContent,
    note: $('learnHistoryNote').textContent
  };
  $('langToggle').click();
  await sleep(250);
  out.chordPoolEn = {
    label: document.querySelector('#chordStatsPanel label').firstChild.textContent,
    options: Array.from($('chordStatsPool').options).map(o => o.textContent),
    reset: $('learnReset').textContent,
    note: $('learnHistoryNote').textContent
  };

  const pre = document.createElement('pre');
  pre.id = 'probeOut';
  pre.textContent = JSON.stringify(out, null, 1);
  document.body.append(pre);
  document.title = 'PROBE_DONE';
})();`;
const appHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scriptOpen = appHtml.indexOf('<script>');
const scriptClose = appHtml.lastIndexOf('</script>');
if (scriptOpen < 0 || scriptClose < 0) { console.error('Could not find the inline <script> in index.html'); process.exit(1); }
const closeEnd = scriptClose + '</script>'.length;
const patched = appHtml.slice(0, scriptOpen) + '<script src="_probe.js"></script>' + appHtml.slice(scriptOpen, closeEnd) + '<script src="_test.js"></script>' + appHtml.slice(closeEnd);

const routes = {
  '/': ['text/html; charset=utf-8', patched],
  '/index.html': ['text/html; charset=utf-8', patched],
  '/_probe.js': ['text/javascript; charset=utf-8', PROBE],
  '/_test.js': ['text/javascript; charset=utf-8', TEST],
};
const server = http.createServer((req, res) => {
  const hit = routes[new URL(req.url, 'http://127.0.0.1').pathname];
  if (!hit) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'Content-Type': hit[0], 'Cache-Control': 'no-store' });
  res.end(hit[1]);
});

function findBrowser(){
  const env = process.env.CHROME_PATH || process.env.BROWSER_PATH;
  const list = process.platform === 'win32' ? [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ] : process.platform === 'darwin' ? [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
  ] : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'];
  for (const p of [env, ...list]) { try { if (p && fs.statSync(p).isFile()) return p; } catch {} }
  for (const name of ['google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge']) {
    const w = spawnSync('which', [name], { encoding: 'utf8' });
    if (w.status === 0 && w.stdout.trim()) return w.stdout.trim();
  }
  return null;
}

const browser = findBrowser();
if (!browser) { console.error('No Chrome/Edge found. Set CHROME_PATH to a Chromium-based browser.'); process.exit(1); }

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ear-probe-'));
const args = ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-extensions', `--user-data-dir=${profile}`, '--virtual-time-budget=400000', '--dump-dom', `http://127.0.0.1:${port}/index.html`];
// Chromium must run asynchronously: the HTTP server above lives in this process and has to
// keep answering requests while the browser loads the page.
const run = await new Promise(resolve => {
  const child = spawn(browser, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = '';
  child.stdout.setEncoding('utf8'); child.stderr.setEncoding('utf8');
  child.stdout.on('data', d => { stdout += d; });
  child.stderr.on('data', d => { stderr += d; });
  const timer = setTimeout(() => { child.kill(); resolve({ status: 'timeout', signal: null, stdout, stderr }); }, 240000);
  child.on('error', err => { clearTimeout(timer); resolve({ status: 'spawn-error', signal: null, stdout, stderr: stderr + '\n' + err.message }); });
  child.on('close', (code, signal) => { clearTimeout(timer); resolve({ status: code, signal, stdout, stderr }); });
});
server.close();
fs.rmSync(profile, { recursive: true, force: true });

const match = /<pre id="probeOut">([\s\S]*?)<\/pre>/.exec(run.stdout || '');
if (!match) {
  console.error('Probe did not finish (exit=' + run.status + ', signal=' + run.signal + ').');
  if (run.stderr) console.error(String(run.stderr).split('\n').slice(-15).join('\n'));
  process.exit(1);
}
const raw = match[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
let r;
try { r = JSON.parse(raw); } catch (err) { console.error('Could not parse probe output: ' + err.message); console.error(raw.slice(0, 1000)); process.exit(1); }
const lines = [];
const log = s => { lines.push(s); console.log(s); };
let fail = 0;
function check(name, ok, detail){
  log((ok ? 'PASS  ' : 'FAIL  ') + name);
  if (!ok) { fail++; if (detail !== undefined) log('      got: ' + JSON.stringify(detail)); }
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

check('no #replay button remains', r.hasReplay === false, r.hasReplay);
check('resolution row is only/resolution/stop', eq(r.resolutionRow, ['only', 'resolution', 'stop']), r.resolutionRow);
check('仅听目标音 moved out of 更多试听 (details has only #change)', r.onlyInDetails === false && eq(r.changeRow, ['change']), [r.onlyInDetails, r.changeRow]);
check('zh initial labels', r.initialZh.play === '▶ 播放题目' && r.initialZh.only === '仅听目标音' && r.initialZh.resolution === '听解决' && r.initialZh.stop === '停止', r.initialZh);
check('听解决 is disabled before answering and silent', r.resDisabledInitial === true && r.resBeforeAnswer.nowDisabled === true && r.resBeforeAnswer.tones === 0, r.resBeforeAnswer);
check('play label stays 播放题目 while first question is sounding', r.labelDuringFirstPlay === '▶ 播放题目', r.labelDuringFirstPlay);
check('play label switches to 重播 once heard', r.firstPlay.labelAfterHeard === '▶ 重播' && r.firstPlay.n > 0, r.firstPlay);
check('second #play click replays the same audio and keeps 重播', r.replay.sameAsFirstPlay === true && r.replay.n === r.firstPlay.n && r.labelDuringReplay === '▶ 重播' && r.replay.labelAfterReplay === '▶ 重播', r.replay);
check('仅听目标音 plays a single target note', r.onlyNote.n === 1 && r.onlyNote.tones[0][1] === 1.4 && r.onlyNote.tones[0][2] === 0.24, r.onlyNote);
check('answering keeps 重播 label and enables 听解决', r.afterAnswer.label === '▶ 重播' && r.afterAnswer.resDisabled === false, r.afterAnswer);
check('听解决 plays a resolution tail (≠ question audio) and keeps 重播', r.resolution.n > 0 && r.resolution.sameAsReplay === false && r.resolution.labelAfter === '▶ 重播', r.resolution);
check('下一题 resets label to 播放题目 and disables 听解决', r.afterNext.label === '▶ 播放题目' && r.afterNext.resDisabled === true, r.afterNext);
check('en quiz labels', r.enFresh.play === '▶ Play question' && r.enFresh.only === 'Target note only' && r.enFresh.resolution === 'Resolve' && r.enFresh.stop === 'Stop', r.enFresh);
check('en: 播放题目 → Replay after heard', r.enDuringFirstPlay === '▶ Play question' && r.enAfterHeard.label === '▶ Replay', [r.enDuringFirstPlay, r.enAfterHeard]);
check('en after answer', r.enAfterAnswer.play === '▶ Replay' && r.enAfterAnswer.only === 'Target note only' && r.enAfterAnswer.resolution === 'Resolve', r.enAfterAnswer);
check('zh after answer', r.zhAfterAnswer.play === '▶ 重播' && r.zhAfterAnswer.only === '仅听目标音' && r.zhAfterAnswer.resolution === '听解决', r.zhAfterAnswer);
check('next question labels in zh and en', r.zhFreshAgain.play === '▶ 播放题目' && r.enFreshAgain.play === '▶ Play question' && r.enFreshAgain.only === 'Target note only', [r.zhFreshAgain, r.enFreshAgain]);
check('listen mode labels (en/zh)', r.enListen.play === '▶ Play all degrees in order' && r.zhListen.play === '▶ 依次播放所有音级' && r.zhQuizBack.play === '▶ 播放题目', [r.enListen, r.zhListen, r.zhQuizBack]);
check('chord degree labels (zh/en)', r.zhChordQuiz.only === '仅听目标和弦' && r.zhChordQuiz.resolution === '听回主和弦' && r.enChordQuiz.only === 'Target chord only' && r.enChordQuiz.resolution === 'Resolve to tonic' && r.zhChordQuiz2.only === '仅听目标和弦', [r.zhChordQuiz, r.enChordQuiz, r.zhChordQuiz2]);
check('chord quiz: 播放题目 → 重播 and 仅听目标和弦 plays chord', r.chordDuringFirstPlay === '▶ 播放题目' && r.chordPlay.labelAfterHeard === '▶ 重播' && r.chordOnly.n >= 3, [r.chordPlay, r.chordOnly]);
check('final zh labels and no runtime errors', r.finalZhQuiz.play === '▶ 播放题目' && r.finalZhQuiz.only === '仅听目标音' && r.errors.length === 0, r.errors);
check('instrument list includes clear piano and sine', eq(r.instrumentOptions, ['piano', 'clear', 'model', 'synth', 'sine']), r.instrumentOptions);
check('alt tension mode UI (zh)', r.icAltTab === true && r.altUiZh.poolLabel === '变化音种类' && r.altUiZh.altChordHidden === false && r.altUiZh.autoHidden === true && eq(r.altUiZh.rangeOptions, ['48']) && r.altUiZh.answerLabels.some(x => x.includes('大九')), r.altUiZh);
check('alt tension play and answer', r.altHeardFeedback.includes('请选择听到的') && r.altAnswered.feedback.includes('根音起算半音') && r.altAnswered.splitDisabled === false, r.altAnswered);
check('alt tension mode switches to English', r.altUiEn.poolLabel === 'Tension type' && r.altUiEn.feedback.includes('Semitones from root') && r.altUiEn.answerLabels.some(x => x.includes('Major 9')) && r.altUiEn.altChordOptions.some(x => x.includes('Dominant 7th')) && r.altUiEn.poolOptions.some(x => x.includes('Natural extensions')), r.altUiEn);
check('reference chord panel localised and audible', r.refUiEn.panelHidden === false && r.refUiEn.refKindText === 'Maj7 → min7' && r.refUiEn.feedback.includes('Reference order') && r.refsPlayed.n >= 11 && r.refsPlayed.feedback.includes('Choose the chord'), [r.refUiEn, r.refsPlayed]);
check('reference prompt switches back to zh', r.refUiZh.feedback.includes('参考顺序') && r.refUiZh.poolLabel === '题库', r.refUiZh);
check('free listen alt tab (zh)', eq(r.listenTabsZh, ['基础和弦', '变化音']) && r.listenAltZh.altChordWrapHidden === false && r.listenAltZh.intro.includes('原属七') && r.listenAltZh.chords[0].includes('原属七') && r.listenAltZh.feedback === '选择原属七或变化音开始试听。', [r.listenTabsZh, r.listenAltZh]);
check('free listen alt audition works', r.listenAltPlayed.tones > 0 && r.listenAltPlayed.replayDisabled === false && r.listenAltPlayed.feedback.includes('7'), r.listenAltPlayed);
check('free listen alt tab (en)', r.listenAltEn.intro.startsWith('Tap the plain dominant seventh') && r.listenAltEn.chords[0].includes('Plain dominant 7th'), r.listenAltEn);
check('chord degree root setting (zh/en)', r.chordRootZh.noteHidden === true && r.chordRootZh.rootHidden === false && r.chordRootZh.rootOptions.some(x => x.includes('随机根音（C3–B3）')) && r.chordRootZh.rootOptions.some(x => x.includes('固定根音 C3')) && r.chordRootZh.rootValue === 'random3' && r.chordRootEn.rootOptions.some(x => x.includes('Random root (C3–B3)')) && r.chordRootEn.rootOptions.some(x => x.includes('Fixed root C3')) && r.chordRootEn.label.includes('Chord root'), [r.chordRootZh, r.chordRootEn]);

check('review triads localised and split label follows language', r.reviewZh.hidden === false && r.reviewZh.labels.length > 0 && r.reviewZh.labels.every(x => x.includes(' → ')) && r.reviewZh.split === '分解试听' && r.reviewZh.splitAfter.startsWith('分解 ') && r.reviewEn.labels.length === r.reviewZh.labels.length && r.reviewEn.labels.some(x => /Major|Minor|Dominant|Diminished/.test(x)) && r.reviewEn.split.startsWith('Arpeggio ') && r.reviewEn.replay === 'Replay question', [r.reviewZh, r.reviewEn]);
check('chord pool stats localised (zh/en)', r.chordPoolZh && r.chordPoolEn && r.chordPoolZh.panelHidden === false && r.chordPoolZh.label === '和弦题库' && r.chordPoolZh.options.some(x => x.includes('常见七和弦') && x.includes('（当前）')) && r.chordPoolZh.reset === '重置当前和弦题库统计' && r.chordPoolZh.note.includes('按候选和弦组合分别统计') && r.chordPoolEn.label === 'Chord pool' && r.chordPoolEn.options.some(x => x.includes('Common seventh chords') && x.includes('(current)')) && r.chordPoolEn.reset === 'Reset stats for this chord pool' && r.chordPoolEn.note.includes('Stats are grouped by candidate chord set'), [r.chordPoolZh, r.chordPoolEn]);
check('no runtime errors after review and stats scenarios', r.errors.length === 0, r.errors);

log(fail ? '\n' + fail + ' check(s) failed.' : '\nAll checks passed.');
if (process.env.UI_PROBE_OUT) fs.writeFileSync(process.env.UI_PROBE_OUT, lines.join('\n') + '\n', 'utf8');
process.exit(fail ? 1 : 0);




