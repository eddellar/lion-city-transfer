/**
 * Full-Stage 60 fps Manga & Ace Attorney Impact VFX Canvas.
 * Renders radial manga speed-lines, dramatic OBJECTION! / TAKE THAT! / CRITICAL! / CASE SOLVED!
 * comic splash bursts (<= 320 ms, zero input locks), hit sparks, Suspicion Clue orbs, and celebration confetti.
 * Zero external URLs, zero engine dependencies.
 */

export type ImpactSplashKind = 'objection' | 'take_that' | 'critical' | 'case_solved';

export interface Point2D {
  x: number;
  y: number;
}

interface MangaSplash {
  kind: ImpactSplashKind;
  en: string;
  cn: string;
  primary: string;
  secondary: string;
  age: number;
  life: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  w: number;
  h: number;
  color: string;
  age: number;
  life: number;
}

interface SuspicionOrb {
  sx: number;
  sy: number;
  cx: number;
  cy: number;
  tx: number;
  ty: number;
  age: number;
  life: number;
}

interface SpeedLineBurst {
  age: number;
  life: number;
  color: string;
  intensity: number;
}

const SPLASH_CONFIG: Record<
  ImpactSplashKind,
  { en: string; cn: string; primary: string; secondary: string; life: number }
> = {
  objection: {
    en: 'OBJECTION!',
    cn: '异议！',
    primary: '#E11D48',
    secondary: '#FBBF24',
    life: 315,
  },
  take_that: {
    en: 'TAKE THAT!',
    cn: '看招！',
    primary: '#0284C7',
    secondary: '#FBBF24',
    life: 315,
  },
  critical: {
    en: 'CRITICAL!',
    cn: '精准反击！',
    primary: '#D97706',
    secondary: '#FEF08A',
    life: 285,
  },
  case_solved: {
    en: 'CASE SOLVED!',
    cn: '真相大白！',
    primary: '#059669',
    secondary: '#FBBF24',
    life: 480,
  },
};

const CONFETTI_COLORS = ['#E11D48', '#F59E0B', '#10B981', '#0EA5E9', '#8B5CF6', '#FBBF24'];

export class VnVfxCanvas {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private width = 1280;
  private height = 720;
  private rafId: number | null = null;
  private lastTs = 0;
  private reducedMotion = false;
  private destroyed = false;

  private flashes: Array<{ color: string; alpha: number }> = [];
  private splashes: MangaSplash[] = [];
  private speedLines: SpeedLineBurst[] = [];
  private sparks: Spark[] = [];
  private orbs: SuspicionOrb[] = [];
  private confetti: ConfettiPiece[] = [];

  private readonly onResizeBound: () => void;
  private readonly onVisibilityBound: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    this.onResizeBound = () => this.resize();
    this.onVisibilityBound = () => this.handleVisibility();

    this.resize();
    window.addEventListener('resize', this.onResizeBound, { passive: true });
    document.addEventListener('visibilitychange', this.onVisibilityBound);
  }

  start(): void {
    if (this.destroyed || this.rafId !== null || !this.ctx) return;
    this.lastTs = performance.now();
    const tick = (now: number) => {
      if (this.destroyed) return;
      const dt = Math.min(50, Math.max(0, now - this.lastTs));
      this.lastTs = now;
      this.update(dt);
      this.render();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  stop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.stop();
    window.removeEventListener('resize', this.onResizeBound);
    document.removeEventListener('visibilitychange', this.onVisibilityBound);
  }

  resize(): void {
    const w = Math.max(1, window.innerWidth || 1280);
    const h = Math.max(1, window.innerHeight || 720);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = w;
    this.height = h;
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  /** Dramatic manga comic splash + radial speed-lines (strictly <= 320 ms for duel bursts). */
  triggerSplash(kind: ImpactSplashKind): void {
    const cfg = SPLASH_CONFIG[kind];
    this.splashes.push({
      kind,
      en: cfg.en,
      cn: cfg.cn,
      primary: cfg.primary,
      secondary: cfg.secondary,
      age: 0,
      life: cfg.life,
    });

    if (this.reducedMotion) return;

    this.speedLines.push({
      age: 0,
      life: Math.min(315, cfg.life),
      color: cfg.secondary,
      intensity: kind === 'case_solved' ? 1 : 0.85,
    });

    this.flashes.push({ color: cfg.secondary, alpha: 0.18 });
    this.spawnSparks(this.width * 0.5, this.height * 0.34, cfg.secondary, kind === 'case_solved' ? 28 : 18);

    if (kind === 'case_solved') {
      this.spawnConfetti(56);
    }
  }

  /** Snappy hit sparks on Stage 1 Clue Lock or rapid correct lock. */
  triggerClueLock(origin?: Point2D, isCrit = false): void {
    if (this.reducedMotion) return;
    const x = origin?.x ?? this.width * 0.5;
    const y = origin?.y ?? this.height * 0.42;
    this.spawnSparks(x, y, isCrit ? '#FBBF24' : '#22D3EE', isCrit ? 18 : 11);
    if (isCrit) {
      this.speedLines.push({ age: 0, life: 220, color: '#FBBF24', intensity: 0.55 });
    }
  }

  /** Muted shock ring + glowing amber Suspicion Clue orb arcing into the tray. */
  triggerMissShock(origin?: Point2D, target?: Point2D): void {
    if (this.reducedMotion) return;
    const sx = origin?.x ?? this.width * 0.5;
    const sy = origin?.y ?? this.height * 0.56;
    const tx = target?.x ?? this.width * 0.36;
    const ty = target?.y ?? 68;

    this.flashes.push({ color: '#E11D48', alpha: 0.14 });
    this.orbs.push({
      sx,
      sy,
      cx: (sx + tx) * 0.5 + 36,
      cy: Math.min(sy, ty) - 42,
      tx,
      ty,
      age: 0,
      life: 250,
    });
  }

  /** Emerald sparkle burst when a Suspicion Clue is cleared. */
  triggerCluePurged(origin?: Point2D): void {
    if (this.reducedMotion) return;
    const x = origin?.x ?? this.width * 0.36;
    const y = origin?.y ?? 68;
    this.spawnSparks(x, y, '#10B981', 14);
  }

  private spawnSparks(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
      const spd = 240 + Math.random() * 340;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        age: 0,
        life: 170 + Math.random() * 95,
        size: 2.5 + Math.random() * 3,
        color,
      });
    }
  }

  private spawnConfetti(count: number): void {
    for (let i = 0; i < count; i++) {
      const fromLeft = i % 2 === 0;
      this.confetti.push({
        x: fromLeft ? this.width * 0.18 : this.width * 0.82,
        y: this.height * 0.32,
        vx: (fromLeft ? 1 : -1) * (120 + Math.random() * 320),
        vy: -220 - Math.random() * 280,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 11,
        w: 7 + Math.random() * 6,
        h: 4 + Math.random() * 4,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        age: 0,
        life: 1200 + Math.random() * 450,
      });
    }
  }

  private handleVisibility(): void {
    if (document.hidden) {
      this.stop();
    } else if (!this.destroyed) {
      this.start();
    }
  }

  private update(dtMs: number): void {
    const dtSec = dtMs * 0.001;

    for (let i = this.flashes.length - 1; i >= 0; i--) {
      this.flashes[i].alpha -= dtMs * 0.0011;
      if (this.flashes[i].alpha <= 0.004) this.flashes.splice(i, 1);
    }

    for (let i = this.splashes.length - 1; i >= 0; i--) {
      this.splashes[i].age += dtMs;
      if (this.splashes[i].age >= this.splashes[i].life) this.splashes.splice(i, 1);
    }

    for (let i = this.speedLines.length - 1; i >= 0; i--) {
      this.speedLines[i].age += dtMs;
      if (this.speedLines[i].age >= this.speedLines[i].life) this.speedLines.splice(i, 1);
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.age += dtMs;
      if (s.age >= s.life) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dtSec;
      s.y += s.vy * dtSec;
      s.vx *= 0.91;
      s.vy *= 0.91;
    }

    for (let i = this.orbs.length - 1; i >= 0; i--) {
      this.orbs[i].age += dtMs;
      if (this.orbs[i].age >= this.orbs[i].life) this.orbs.splice(i, 1);
    }

    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const c = this.confetti[i];
      c.age += dtMs;
      if (c.age >= c.life) {
        this.confetti.splice(i, 1);
        continue;
      }
      c.x += c.vx * dtSec;
      c.y += c.vy * dtSec;
      c.vy += 580 * dtSec;
      c.vx *= 0.985;
      c.rot += c.vrot * dtSec;
    }
  }

  private render(): void {
    const ctx = this.ctx;
    if (!ctx) return;

    const w = this.width;
    const h = this.height;
    ctx.clearRect(0, 0, w, h);

    // 1. Edge Flash
    for (const f of this.flashes) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.alpha);
      ctx.fillStyle = f.color;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // 2. Japanese Manga Radial Speed-Lines
    for (const burst of this.speedLines) {
      const t = Math.min(1, burst.age / burst.life);
      const alpha = (1 - t) * 0.42 * burst.intensity;
      const cx = w * 0.5;
      const cy = h * 0.32;
      const outerR = Math.hypot(w, h) * 0.72;
      const innerR = Math.min(w, h) * (0.24 + t * 0.14);
      const spikes = 36;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = burst.color;
      for (let i = 0; i < spikes; i++) {
        const a = (Math.PI * 2 * i) / spikes + t * 0.08;
        const spread = i % 3 === 0 ? 0.022 : 0.011;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * innerR, cy + Math.sin(a) * innerR);
        ctx.lineTo(cx + Math.cos(a - spread) * outerR, cy + Math.sin(a - spread) * outerR);
        ctx.lineTo(cx + Math.cos(a + spread) * outerR, cy + Math.sin(a + spread) * outerR);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. Sparks
    for (const s of this.sparks) {
      const t = Math.min(1, s.age / s.life);
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size * (1 - t * 0.35), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Suspicion Clue Orbs
    for (const o of this.orbs) {
      const t = Math.min(1, o.age / o.life);
      const inv = 1 - t;
      const x = inv * inv * o.sx + 2 * inv * t * o.cx + t * t * o.tx;
      const y = inv * inv * o.sy + 2 * inv * t * o.cy + t * t * o.ty;
      ctx.save();
      ctx.globalAlpha = 0.94 * (1 - t * 0.2);
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(x, y, 7 - t * 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FEF3C7';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // 5. Confetti
    for (const c of this.confetti) {
      const t = Math.min(1, c.age / c.life);
      ctx.save();
      ctx.globalAlpha = t > 0.75 ? (1 - t) * 4 : 0.95;
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
      ctx.restore();
    }

    // 6. Iconic Ace Attorney Comic Splash Burst ("OBJECTION! 异议！")
    for (const sp of this.splashes) {
      const t = Math.min(1, sp.age / sp.life);
      // Punchy pop-in during first 22%, hold, crisp fade-out last 25%
      const scale =
        t < 0.22
          ? 0.55 + (t / 0.22) * 0.55
          : t < 0.36
            ? 1.1 - ((t - 0.22) / 0.14) * 0.1
            : 1 + (t - 0.36) * 0.06;
      const alpha = t > 0.75 ? Math.max(0, (1 - t) / 0.25) : 1;

      const cx = w * 0.5;
      const cy = w < 520 ? h * 0.26 : h * 0.31;
      const rx = Math.min(w * 0.4, 235);
      const ry = Math.min(h * 0.13, 86);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.07);
      ctx.scale(scale, scale);
      ctx.globalAlpha = alpha;

      // Jagged comic starburst polygon
      const pts = 20;
      ctx.beginPath();
      for (let i = 0; i < pts * 2; i++) {
        const a = (Math.PI * i) / pts;
        const mult = i % 2 === 0 ? 1.16 : 0.78;
        const px = Math.cos(a) * rx * mult;
        const py = Math.sin(a) * ry * mult;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();

      const grad = ctx.createLinearGradient(-rx, -ry, rx, ry);
      grad.addColorStop(0, sp.primary);
      grad.addColorStop(1, sp.secondary);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#182038';
      ctx.stroke();

      // Inner white rim highlight
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#FEF3C7';
      ctx.stroke();

      // English Impact Title
      const fontSizeEn = Math.max(24, Math.min(48, Math.round(w * 0.055)));
      ctx.font = `900 ${fontSizeEn}px "Segoe UI", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#182038';
      ctx.strokeText(sp.en, 0, -10);
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(sp.en, 0, -10);

      // Chinese Impact Subtitle
      const fontSizeCn = Math.max(16, Math.min(26, Math.round(w * 0.03)));
      ctx.font = `900 ${fontSizeCn}px "Microsoft YaHei UI", "PingFang SC", sans-serif`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#182038';
      ctx.strokeText(sp.cn, 0, fontSizeEn * 0.56);
      ctx.fillStyle = '#FEF08A';
      ctx.fillText(sp.cn, 0, fontSizeEn * 0.56);

      ctx.restore();
    }
  }
}
