/**
 * The 108-bead mala in the HUD: Kora's progress indicator in place of achievements.
 * Every discoverable thing is registered up front; beads fill in proportion as they're found.
 */
export class Mala {
  private all = new Set<string>();
  readonly found = new Set<string>();
  private beads: SVGCircleElement[] = [];
  private count: HTMLElement;
  /** Called when the last bead fills. */
  onComplete: (() => void) | null = null;

  constructor(private el: HTMLElement) {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 100 100');
    svg.setAttribute('aria-hidden', 'true');
    // 108 beads round a loop, with the larger guru bead and tassel at the bottom.
    for (let i = 0; i < 108; i++) {
      const a = Math.PI / 2 + ((i + 0.5) / 108) * Math.PI * 2;
      const c = document.createElementNS(NS, 'circle');
      c.setAttribute('cx', (50 + Math.cos(a) * 40).toFixed(2));
      c.setAttribute('cy', (46 + Math.sin(a) * 40).toFixed(2));
      c.setAttribute('r', '1.55');
      c.setAttribute('class', 'bead');
      svg.append(c);
      this.beads.push(c);
    }
    const guru = document.createElementNS(NS, 'circle');
    guru.setAttribute('cx', '50');
    guru.setAttribute('cy', '89');
    guru.setAttribute('r', '3.4');
    guru.setAttribute('class', 'guru');
    svg.append(guru);
    this.count = document.createElement('span');
    this.count.className = 'mala-count';
    el.append(svg, this.count);
    this.render();
  }

  register(...keys: string[]) {
    for (const k of keys) this.all.add(k);
    this.render();
  }

  /** Returns true the first time something is found. */
  discover(key: string) {
    if (!this.all.has(key) || this.found.has(key)) return false;
    this.found.add(key);
    this.render();
    if (this.found.size === this.all.size) this.onComplete?.();
    return true;
  }

  get beadsFilled() {
    return this.all.size ? Math.round((108 * this.found.size) / this.all.size) : 0;
  }

  private render() {
    const n = this.beadsFilled;
    this.beads.forEach((b, i) => b.classList.toggle('on', i < n));
    this.count.textContent = String(n);
    const label = `Mala: ${n} of 108 beads. ${this.found.size} of ${this.all.size} discoveries.`;
    this.el.setAttribute('aria-label', label);
    this.el.title = label;
  }
}
