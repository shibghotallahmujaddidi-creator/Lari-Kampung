// Semua suara dibuat langsung (tanpa file): angklung, bintang, lompat, langkah.
let A, out, music, timer, step = 0; export const snd = { muted: false };
export function unlock() { if (A) { A.resume(); return; } A = new (window.AudioContext || window.webkitAudioContext)(); out = A.createGain(); out.gain.value = snd.muted ? 0 : .8; const c = A.createDynamicsCompressor(); out.connect(c).connect(A.destination); music = A.createGain(); music.gain.value = .3; music.connect(out); }
export function mute(m) { snd.muted = m; if (out) out.gain.value = m ? 0 : .8; if (m) speechSynthesis?.cancel?.(); }
function bamboo(f, t, v = .3, to = out) { for (const [k, a, d] of [[1, 1, .5], [2.76, .3, .16], [2, .35, .3]]) { const o = A.createOscillator(), g = A.createGain(); o.frequency.value = f * k; o.type = 'sine'; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * a, t + .005); g.gain.exponentialRampToValueAtTime(.0004, t + d); o.connect(g).connect(to); o.start(t); o.stop(t + d + .05); } }
function noise(t, d, f, v, type = 'bandpass', f2 = f, to = out) { const n = A.sampleRate * d, b = A.createBuffer(1, n, A.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++)x[i] = Math.random() * 2 - 1; const s = A.createBufferSource(); s.buffer = b; const q = A.createBiquadFilter(); q.type = type; q.frequency.setValueAtTime(f, t); q.frequency.exponentialRampToValueAtTime(f2, t + d); const g = A.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0005, t + d); s.connect(q).connect(g).connect(to); s.start(t); }
const N = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5]; let combo = 0, lastStar = 0;
export const play = {
  star() { if (!A) return; const t = A.currentTime; combo = t - lastStar < .9 ? Math.min(combo + 1, 7) : 0; lastStar = t; bamboo(N[combo], t, .3); bamboo(N[combo] * 2, t + .05, .13); },
  jump() { if (!A) return; const t = A.currentTime; noise(t, .32, 500, .3, 'bandpass', 2200); const o = A.createOscillator(), g = A.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(760, t + .2); g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + .25); o.connect(g).connect(out); o.start(t); o.stop(t + .3); },
  land() { if (A) noise(A.currentTime, .12, 240, .4, 'lowpass', 90); },
  foot() { if (A) noise(A.currentTime, .05, 900, .07, 'lowpass', 300); },
  bump() { if (!A) return; const t = A.currentTime; noise(t, .22, 500, .7, 'lowpass', 90); bamboo(196, t, .3); bamboo(165, t + .13, .28); },
  tick(hi) { if (A) bamboo(hi ? 1046 : 659, A.currentTime, .45); },
  win() { if (A) [0, 2, 3, 5, 3, 5, 7].forEach((n, i) => bamboo(N[n], A.currentTime + i * .13, .35)); },
};
const MEL = [3, -1, 4, 3, 2, -1, 0, -1, 2, 3, 4, -1, 3, -1, -1, -1, 4, -1, 5, 4, 3, -1, 2, -1, 0, 2, 3, 2, 0, -1, -1, -1], BAS = [130.8, 130.8, 174.6, 196];
export function startMusic(bpm = 116) { if (!A) return; stopMusic(); let next = A.currentTime + .1; const s8 = 30 / bpm; timer = setInterval(() => { if (next < A.currentTime - .5) next = A.currentTime + .05; while (next < A.currentTime + .25) { const i = step % 32, m = MEL[i]; if (m >= 0) bamboo(N[m] / (step % 128 > 63 ? 1 : 2) * 1, next, .34, music); if (i % 4 === 0) bamboo(BAS[Math.floor(step / 8) % 4], next, .5, music); if (i % 4 === 2) { bamboo(BAS[Math.floor(step / 8) % 4] * 3, next, .13, music); } if (i % 2) noise(next, .04, 7000, .1, 'highpass', 7000, music); if (i % 8 === 4) noise(next, .09, 1800, .22, 'bandpass', 900, music); step++; next += s8; } }, 60); }
export function stopMusic() { clearInterval(timer); }
// Suara pemandu untuk anak yang belum bisa membaca
let voice; export function say(t, force = false) { try { if (snd.muted || !window.speechSynthesis) return; const S = speechSynthesis; voice = voice || S.getVoices().find(v => /^id/i.test(v.lang)); if (!voice) return; if (S.speaking && !force) return; S.cancel(); const u = new SpeechSynthesisUtterance(t); u.voice = voice; u.lang = 'id-ID'; u.rate = 1; u.pitch = 1.15; S.speak(u); } catch { } }
try { speechSynthesis.getVoices(); } catch { }
