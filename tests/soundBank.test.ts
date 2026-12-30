import { expect, it } from 'vitest';
import { sounds } from '../src/ui/soundBank';
import { render, SAMPLE_RATE } from '../src/ui/synthesis';

it('离线合成的音效都有可听信号，留出混音余量，首尾收至静音', () => {
  for (const [name, layers] of Object.entries(sounds)) {
    const pcm = render(layers);
    const rms = Math.sqrt(pcm.reduce((sum, x) => sum + x * x, 0) / pcm.length);
    const peak = pcm.reduce((max, x) => Math.max(max, Math.abs(x)), 0);
    expect(rms, name).toBeGreaterThan(0.01);
    expect(peak, name).toBeLessThan(0.8);
    expect(Math.abs(pcm[0]) + Math.abs(pcm[pcm.length - 1]), name).toBeLessThan(0.001);
  }
});

it('三种进化都在动画结束前收尾，连击与操作声不会拖到下一次动作', () => {
  for (const patch of [sounds.evolve, sounds.evolveFull, sounds.evolveFinal])
    expect(render(patch).length / SAMPLE_RATE).toBeLessThan(1.15);
  for (const patch of [sounds.tap, sounds.pick, sounds.target, sounds.swipe])
    expect(render(patch).length / SAMPLE_RATE).toBeLessThan(0.2);
});
