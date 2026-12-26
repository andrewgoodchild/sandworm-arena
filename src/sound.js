// Synthesized sound: wind that follows the pace, a rumble for each rival and
// short notes for events. Nothing is created until the first user gesture.
function makeSound(rivals) {
  let audio,
    volume,
    windFilter,
    windLevel,
    pan,
    rumbles = [];
  let muted = false,
    playing = false,
    pace = 1;

  function unlock() {
    if (!window.AudioContext) return;
    try {
      if (!audio) createAudio();
      audio.resume().catch(() => {});
      mix();
    } catch (error) {
      // A browser may refuse a new audio context. Keep the game playable.
      audio?.close?.().catch(() => {});
      audio = volume = null;
      rumbles = [];
      console.warn('Sound unavailable', error);
    }
  }
  function createAudio() {
    audio = new window.AudioContext();
    volume = audio.createGain();
    volume.connect(audio.destination);
    const wind = audio.createBuffer(1, 3 * audio.sampleRate, audio.sampleRate);
    const data = wind.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = audio.createBufferSource();
    source.buffer = wind;
    source.loop = true;
    // The bass rolls underneath a brighter rush of air that follows the rider.
    const band = audio.createBiquadFilter();
    band.type = 'lowpass';
    band.frequency.value = 240;
    const lfo = audio.createOscillator(),
      depth = audio.createGain();
    depth.gain.value = 110;
    lfo.frequency.value = 0.13;
    lfo.connect(depth).connect(band.frequency);
    lfo.start();
    windFilter = audio.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.Q.value = 0.65;
    windLevel = audio.createGain();
    windLevel.gain.value = 0;
    pan = audio.createStereoPanner();
    source.connect(band).connect(volume);
    source.connect(windFilter).connect(windLevel).connect(pan).connect(volume);
    source.start();
    rumbles = Array.from({ length: rivals }, (_, i) => {
      // A low, slightly detuned pair beats underneath filtered sand noise.
      // Keep one voice per rival so simultaneous passes stay distinguishable.
      const gain = audio.createGain(),
        stereo = audio.createStereoPanner();
      gain.gain.value = 0;
      gain.connect(stereo).connect(volume);
      const grit = audio.createBiquadFilter();
      grit.type = 'lowpass';
      grit.frequency.value = 195 + i * 23;
      grit.Q.value = 3;
      source.connect(grit).connect(gain);
      for (const hz of [57 + i * 9, 60 + i * 9]) {
        const tone = audio.createOscillator(),
          level = audio.createGain();
        tone.type = 'triangle';
        tone.frequency.value = hz;
        level.gain.value = 0.24;
        tone.connect(level).connect(gain);
        tone.start();
      }
      return { level: gain.gain, pan: stereo.pan };
    });
  }
  // Pan each rival by where its nearby segments sit relative to the gaze.
  function rumble(board, previous, t, gaze) {
    if (!rumbles.length || muted || !playing) return;
    for (const voice of rumbles.slice(board.sandworms.length - 1))
      voice.level.setTargetAtTime(0, audio.currentTime, 0.064);
    const a = previous.sandworms[0].body[0],
      b = board.sandworms[0].body[0];
    const x = a.x + (b.x - a.x) * t,
      y = a.y + (b.y - a.y) * t;
    const rightX = Math.cos(gaze),
      rightY = Math.sin(gaze),
      now = audio.currentTime;
    for (let i = 1; i < board.sandworms.length; i++) {
      const s = board.sandworms[i],
        old = previous.sandworms[i].body,
        voice = rumbles[i - 1];
      let strength = 0,
        balance = 0,
        weight = 0;
      if (!s.death)
        for (let j = 0; j < s.body.length; j++) {
          const p = old[j] || old.at(-1),
            q = s.body[j];
          const dx = p.x + (q.x - p.x) * t - x,
            dy = p.y + (q.y - p.y) * t - y;
          const distance = Math.hypot(dx, dy);
          if (distance >= 4.5) continue;
          const near = Math.min(1, (4.5 - distance) / 3.5);
          const loudness = near * near * (j === 0 ? 1 : 0.62);
          strength = Math.max(strength, loudness);
          balance += (loudness * (dx * rightX + dy * rightY)) / Math.max(0.1, distance);
          weight += loudness;
        }
      voice.level.setTargetAtTime(0.62 * strength, now, 0.064);
      voice.pan.setTargetAtTime(weight ? (0.94 * balance) / weight : 0, now, 0.048);
    }
  }
  function mix() {
    if (!volume) return;
    const now = audio.currentTime;
    volume.gain.setTargetAtTime(muted ? 0 : playing ? 0.34 : 0.07, now, 0.05);
    windLevel.gain.cancelScheduledValues(now);
    windLevel.gain.setTargetAtTime(playing ? 0.38 * pace : 0, now, 0.1);
    windFilter.frequency.cancelScheduledValues(now);
    windFilter.frequency.setTargetAtTime(450 + pace * 650, now, 0.12);
    pan.pan.cancelScheduledValues(now);
    pan.pan.setTargetAtTime(0, now, 0.05);
    if (muted || !playing) for (const voice of rumbles) voice.level.setTargetAtTime(0, now, 0.035);
  }
  // A turn throws the wind across to the outside ear.
  function gust(turn, duration) {
    if (!audio || muted) return;
    const now = audio.currentTime;
    const sweep = (param, peak, base) => {
      param.cancelScheduledValues(now);
      param.setTargetAtTime(peak, now, duration * 0.1);
      param.setTargetAtTime(base, now + duration * 0.28, duration * 0.2);
    };
    sweep(pan.pan, -turn * 0.58, 0);
    sweep(windFilter.frequency, 1450 + pace * 650, 450 + pace * 650);
    sweep(windLevel.gain, 0.38 * pace + 0.22, 0.38 * pace);
  }
  function note(start, end, seconds, level = 0.25, type = 'sine', delay = 0) {
    if (!audio || muted) return;
    const at = audio.currentTime + delay,
      osc = audio.createOscillator(),
      gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(start, at);
    osc.frequency.exponentialRampToValueAtTime(end, at + seconds);
    gain.gain.setValueAtTime(0.001, at);
    gain.gain.exponentialRampToValueAtTime(level, at + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.001, at + seconds);
    osc.connect(gain).connect(volume);
    osc.start(at);
    osc.stop(at + seconds + 0.03);
  }
  function update(nowPlaying, nowPace) {
    playing = nowPlaying;
    pace = nowPace;
    mix();
  }
  function toggleMute() {
    muted = !muted;
    unlock();
    note(300, 600, 0.21);
    return muted;
  }
  return { unlock, update, rumble, gust, note, toggleMute };
}
