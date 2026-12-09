// Soft wedding background music, made live in the browser (no audio file, no download).
// A tanpura-style drone on Sa–Pa with a slow plucked melody in raag Yaman.
window.AlbumMusic = (() => {
  let ac, master, timer, on = false, step = 0;
  const SA = 196; // G3
  const ratio = { S: 1, R: 9 / 8, G: 5 / 4, M: 45 / 32, P: 3 / 2, D: 27 / 16, N: 15 / 8 };
  const tune = 'S G R G P . M G R S . N, R S . . G M D P . M G . R G R S . . P D N S\' . N D P . M G R G . R S . .'.split(' ');
  const freq = n => { const low = n.endsWith(','), high = n.endsWith("'"); return SA * ratio[n[0]] * (low ? .5 : high ? 2 : 1); };

  function reverb() {
    const len = ac.sampleRate * 3.2, buf = ac.createBuffer(2, len, ac.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3); }
    const cv = ac.createConvolver(); cv.buffer = buf; return cv;
  }
  function pluck(f, t, dur, gain, bright) {
    const o = ac.createOscillator(), o2 = ac.createOscillator(), g = ac.createGain(), lp = ac.createBiquadFilter();
    o.type = 'triangle'; o2.type = 'sine'; o.frequency.value = f; o2.frequency.value = f * 2.003;
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(bright, t); lp.frequency.exponentialRampToValueAtTime(600, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(master);
    o.start(t); o2.start(t); o.stop(t + dur + .05); o2.stop(t + dur + .05);
  }
  function loop() {
    const beat = .62, t0 = ac.currentTime + .05;
    for (let k = 0; k < 8; k++) {
      const t = t0 + k * beat, b = step % 32;
      // tanpura: Pa, Sa, Sa, low Sa every 4 beats, long and soft
      if (b % 4 === 0) [ratio.P * SA / 2, SA, SA, SA / 2].forEach((f, j) => pluck(f, t + j * beat, 3.6, .05, 2400));
      const n = tune[step % tune.length];
      if (n !== '.') pluck(freq(n), t, 1.8, .11, 3800);
      step++;
    }
    timer = setTimeout(loop, 8 * beat * 1000 - 60);
  }
  function start() {
    if (on) return; on = true;
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    ac.resume();
    if (!master) { master = ac.createGain(); const rv = reverb(), wet = ac.createGain(), out = ac.createGain(); wet.gain.value = .45; master.connect(out); master.connect(rv); rv.connect(wet); wet.connect(out); out.connect(ac.destination); }
    master.gain.cancelScheduledValues(ac.currentTime); master.gain.setValueAtTime(0, ac.currentTime); master.gain.linearRampToValueAtTime(.9, ac.currentTime + 2);
    loop();
  }
  function stop() {
    if (!on) return; on = false; clearTimeout(timer);
    master.gain.cancelScheduledValues(ac.currentTime); master.gain.setValueAtTime(master.gain.value, ac.currentTime); master.gain.linearRampToValueAtTime(0, ac.currentTime + 1.2);
  }
  return { start, stop, get on() { return on; } };
})();
