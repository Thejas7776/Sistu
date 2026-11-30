let ctx: AudioContext | null = null;

function reduced() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function vibrate(pattern: number | number[] = 12) {
  try { navigator.vibrate?.(pattern); } catch { /* not supported */ }
}

export function ding() {
  try {
    ctx ??= new AudioContext();
    const audio = ctx;
    if (audio.state === 'suspended') void audio.resume();
    const t = audio.currentTime;
    [{ f: 784, d: 0 }, { f: 1175, d: 0.09 }].forEach(({ f, d }) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      gain.gain.setValueAtTime(0.0001, t + d);
      gain.gain.exponentialRampToValueAtTime(0.18, t + d + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.5);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(t + d);
      osc.stop(t + d + 0.55);
    });
  } catch { /* ignore */ }
}

export function burst(x?: number, y?: number) {
  if (typeof document === 'undefined' || reduced()) return;
  const cx = x ?? window.innerWidth / 2;
  const cy = y ?? window.innerHeight / 2;
  const colors = ['#16786f', '#d8f274', '#e0a21f', '#8bd36f', '#ffffff'];
  for (let i = 0; i < 16; i++) {
    const p = document.createElement('i');
    p.className = 'fx-particle';
    const angle = (Math.PI * 2 * i) / 16 + Math.random() * 0.4;
    const dist = 50 + Math.random() * 60;
    p.style.cssText = `left:${cx}px;top:${cy}px;background:${colors[i % colors.length]};--dx:${Math.cos(angle) * dist}px;--dy:${Math.sin(angle) * dist}px`;
    document.body.appendChild(p);
    setTimeout(() => p.remove(), 800);
  }
}

export function ripple(x: number, y: number) {
  if (typeof document === 'undefined' || reduced()) return;
  const r = document.createElement('i');
  r.className = 'fx-ripple';
  r.style.cssText = `left:${x}px;top:${y}px`;
  document.body.appendChild(r);
  setTimeout(() => r.remove(), 600);
}

export function celebrateDone(x?: number, y?: number) {
  ding();
  vibrate([15, 40, 15]);
  burst(x, y);
}