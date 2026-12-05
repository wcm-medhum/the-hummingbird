// The hummingbird, painted in code.
//
// Every mark is a small soft "dab" of ink. A brush stroke is rows of dabs laid down by
// bristles; a wash is a few big faint dabs. Because the bird is nothing but dabs, it can
// gather out of a single drop of ink, or burst apart and re-form.
//
// The painting is the same on every load (seeded random numbers). To change how the bird
// looks, edit the strokes in `paint()` at the bottom of `createBirdPainter`.

type Vec = [number, number];
type Part = 'body' | 'wingN' | 'wingF'; // N = near wing, F = far wing
type InkColor = 'ink' | 'coral';

type Dab = {
	part: Part;
	x: number;
	y: number;
	r: number; // radius
	el: number; // elongation along its direction
	rot: number;
	a: number; // opacity
	spr: HTMLCanvasElement;
	sx: number; // where it flies to in a burst
	sy: number;
	gx: number; // where it sits inside the ink drop
	gy: number;
	ph: number; // random phase, so dabs don't move in unison
};

type StrokeOptions = {
	alpha?: number;
	color?: InkColor;
	/** Which edge of the brush carries more ink (+1 / -1), or 0 for even */
	side?: number;
	/** How soon the brush runs dry, 0..1 */
	dry?: number;
	/** Opacity of the soft wash under the bristle marks (0 = none) */
	wash?: number;
	density?: number;
	spacing?: number;
};

type BlobOptions = { alpha?: number; color?: InkColor; n?: number; r?: number; wash?: number };

/** One bird on screen. The scene updates these every frame; `draw` reads them. */
export type BirdState = {
	x: number; // screen position, CSS pixels
	y: number;
	/** +1 faces right, -1 faces left; values in between look like the bird turning */
	dir: number;
	tilt: number;
	scale: number;
	/** 1 = a drop of ink, 0 = fully formed bird */
	gather: number;
	/** 1 → 0 plays the burst-and-re-form */
	burst: number;
	/** Random-ish offset so two birds don't beat in step */
	phase: number;
	hidden: boolean;
};

export type DrawOptions = {
	reduceMotion: boolean;
	/** Debug: hold the wings at a fixed point in the beat (-1..1) */
	fixedBeat?: number | null;
};

const INK: [number, number, number] = [22, 24, 30];
const CORAL: [number, number, number] = [226, 88, 70];

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function rng(seed: number) {
	let s = seed >>> 0;
	return () => {
		s += 0x6d2b79f5;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** One dab: a soft blob with a slightly ragged edge. */
function makeSprite(rgb: [number, number, number], hard: boolean) {
	const c = document.createElement('canvas');
	c.width = c.height = 64;
	const x = c.getContext('2d')!;
	const R = rng(hard ? 7 : 11);
	const g = x.createRadialGradient(32, 32, 0, 32, 32, 30);
	const col = (a: number) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a})`;
	if (hard) {
		g.addColorStop(0, col(1));
		g.addColorStop(0.55, col(0.85));
		g.addColorStop(1, col(0));
	} else {
		g.addColorStop(0, col(0.7));
		g.addColorStop(0.4, col(0.35));
		g.addColorStop(1, col(0));
	}
	x.fillStyle = g;
	x.fillRect(0, 0, 64, 64);
	x.globalCompositeOperation = 'destination-out';
	for (let i = 0; i < (hard ? 26 : 10); i++) {
		// nibble the edge
		const a = R() * 6.283;
		const d = 22 + R() * 9;
		const r = 2 + R() * 4;
		x.beginPath();
		x.arc(32 + Math.cos(a) * d, 32 + Math.sin(a) * d, r, 0, 6.283);
		x.fill();
	}
	return c;
}

const SHOULDER: Record<'wingN' | 'wingF', Vec> = { wingN: [5, -5], wingF: [9, -8] };
/** The arc each wing beats through (radians; -π/2 is straight up) */
const SWEEP: Record<'wingN' | 'wingF', Vec> = { wingN: [-3.07, -1.62], wingF: [-2.72, -1.27] };
/** How many blurred copies of the wing are spread across that arc */
const SMEAR = 7;

/** Browser only: builds the dab sprites and the painting. Call once, then `draw` each frame. */
export function createBirdPainter() {
	const SPR = {
		ink: [makeSprite(INK, false), makeSprite(INK, true)],
		coral: [makeSprite(CORAL, false), makeSprite(CORAL, true)]
	};
	const dabs: Dab[] = [];
	const R = rng(20261205);

	function dab(
		part: Part,
		x: number,
		y: number,
		r: number,
		el: number,
		rot: number,
		a: number,
		spr: HTMLCanvasElement
	) {
		const ang = R() * 6.283;
		const dist = 60 + R() * 260;
		const ga = R() * 6.283;
		const gd = Math.pow(R(), 0.7) * 24;
		dabs.push({
			part, x, y, r, el, rot, a, spr,
			sx: Math.cos(ang) * dist,
			sy: Math.sin(ang) * dist - 40 * R(),
			gx: Math.cos(ga) * gd,
			gy: Math.sin(ga) * gd * 0.92 + 4,
			ph: R() * 6.283
		});
	}

	/** A brush stroke along a curve p0 → p1 (bent toward c), with width w0 → wm → w1. */
	function stroke(part: Part, p0: Vec, c: Vec, p1: Vec, w0: number, wm: number, w1: number, o: StrokeOptions = {}) {
		const { alpha = 0.5, color = 'ink', side = 0, dry = 0.35, wash = 0.07, density = 0.62, spacing = 1.25 } = o;
		const len = Math.hypot(c[0] - p0[0], c[1] - p0[1]) + Math.hypot(p1[0] - c[0], p1[1] - c[1]);
		const steps = Math.max(3, Math.round(len / spacing));
		const nB = Math.max(1, Math.round(Math.max(w0, wm, w1) * density));
		const bristles = Array.from({ length: nB }, (_, j) => ({
			o: nB === 1 ? 0 : j / (nB - 1) - 0.5 + ((R() - 0.5) * 0.6) / nB,
			load: 0.45 + R() * 0.75,
			gapPh: R() * 40,
			gapF: 0.012 + R() * 0.03
		}));
		for (let i = 0; i <= steps; i++) {
			const t = i / steps;
			const u = 1 - t;
			const x = u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0];
			const y = u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1];
			const tx = 2 * u * (c[0] - p0[0]) + 2 * t * (p1[0] - c[0]);
			const ty = 2 * u * (c[1] - p0[1]) + 2 * t * (p1[1] - c[1]);
			const tl = Math.hypot(tx, ty) || 1;
			const nx = -ty / tl;
			const ny = tx / tl;
			const rot = Math.atan2(ty, tx);
			const w = lerp(lerp(w0, wm, t), lerp(wm, w1, t), t);
			if (wash && i % 3 === 0) {
				dab(part, x + (R() - 0.5) * w * 0.3, y + (R() - 0.5) * w * 0.3, w * 0.62, 1.25, rot, wash, SPR[color][0]);
			}
			for (const b of bristles) {
				// dry brush: bristles skip as the ink runs out toward the end of the stroke
				if (Math.sin(i * b.gapF * 6 + b.gapPh) * 0.5 + 0.5 < dry * (0.25 + t * 0.95)) continue;
				const sideK = side ? lerp(1.25, 0.3, clamp(b.o * side + 0.5)) : 1;
				const r = Math.max(0.55, (w / nB) * 0.95);
				dab(
					part,
					x + nx * b.o * w + (R() - 0.5) * 0.4,
					y + ny * b.o * w + (R() - 0.5) * 0.4,
					r, 3.2, rot, alpha * b.load * sideK, SPR[color][1]
				);
			}
		}
	}

	/** A filled, roughly elliptical touch of the brush. */
	function blob(part: Part, cx: number, cy: number, rx: number, ry: number, rot: number, o: BlobOptions = {}) {
		const { alpha = 0.4, color = 'ink', n = 60, r = 1.6, wash = 0.1 } = o;
		const cs = Math.cos(rot);
		const sn = Math.sin(rot);
		if (wash) {
			for (let i = 0; i < 4; i++) {
				dab(part, cx + (R() - 0.5) * rx * 0.5, cy + (R() - 0.5) * ry * 0.5, Math.max(rx, ry) * 0.8, 1.1, rot, wash, SPR[color][0]);
			}
		}
		for (let i = 0; i < n; i++) {
			const a = R() * 6.283;
			const d = Math.sqrt(R());
			const lx = Math.cos(a) * d * rx;
			const ly = Math.sin(a) * d * ry;
			dab(
				part,
				cx + lx * cs - ly * sn,
				cy + lx * sn + ly * cs,
				r * (0.7 + R() * 0.7), 2, rot + (R() - 0.5) * 0.5,
				alpha * (0.5 + R() * 0.7) * (0.6 + d * 0.6), SPR[color][1]
			);
		}
	}

	const qpt = (p0: Vec, c: Vec, p1: Vec, t: number): Vec => {
		const u = 1 - t;
		return [u * u * p0[0] + 2 * u * t * c[0] + t * t * p1[0], u * u * p0[1] + 2 * u * t * c[1] + t * t * p1[1]];
	};

	/** A wing, built pointing along +x from the shoulder; it is rotated every frame. */
	function wing(part: 'wingN' | 'wingF', k: number, alphaK: number) {
		// A hummingbird wing is a narrow blade: feathers root along the leading edge and
		// their tips make the curved trailing edge.
		const lead: [Vec, Vec, Vec] = [[0, 0], [34 * k, 7 * k], [84 * k, 0]];
		const trail: [Vec, Vec, Vec] = [[84 * k, 0], [56 * k, -27 * k], [6 * k, -20 * k]];
		const N = 10;
		for (let i = 0; i < 7; i++) {
			// pale wash filling the blade
			const a0 = qpt(...lead, 0.12 + i * 0.11);
			const b0 = qpt(...trail, 0.9 - i * 0.12);
			dab(part, (a0[0] + b0[0]) / 2, (a0[1] + b0[1]) / 2, 11 * k, 1.5, -0.2, 0.11 * alphaK, SPR.ink[0]);
		}
		for (let i = 0; i < N; i++) {
			const f = i / (N - 1); // 0 = outermost feather (the tip)
			const root = qpt(...lead, lerp(0.6, 0.04, f));
			const tip = qpt(...trail, lerp(0.02, 0.95, Math.pow(f, 0.9)));
			const mid: Vec = [lerp(root[0], tip[0], 0.5) + 3 * k, lerp(root[1], tip[1], 0.5) + 3 * k * (1 - f)];
			stroke(part, root, mid, tip, 2.4 * k, lerp(5, 7.5, f) * k, 1.6 * k, {
				alpha: lerp(0.5, 0.3, f) * alphaK, dry: 0.3, side: -1, wash: 0.06 * alphaK, density: 0.8
			});
		}
		// leading edge
		stroke(part, lead[0], lead[1], lead[2], 5 * k, 3.4 * k, 0.9 * k, { alpha: 0.8 * alphaK, dry: 0.08, wash: 0, density: 0.9 });
	}

	/** The painting itself: facing right, hovering. Order here is paint order (back to front). */
	function paint() {
		wing('wingF', 0.9, 0.5);
		// tail: a fan of five broad feathers off the rump
		const tail: [number, number, number][] = [[-55, 46, 7], [-52, 57, 8], [-45, 66, 9], [-35, 70, 8], [-25, 68, 7]];
		tail.forEach(([x, y, w], i) =>
			stroke('body', [-18, 26], [lerp(-36, -22, i / 4), lerp(34, 46, i / 4)], [x, y], 5, w, 3.5, {
				alpha: 0.5, dry: 0.25, side: i < 2 ? 1 : -1, wash: 0.1
			})
		);
		// body: one fat stroke from the neck to the rump, loaded dark along the back
		stroke('body', [21, -11], [10, 13], [-22, 30], 17, 29, 11, { alpha: 0.42, side: 1, dry: 0.22, wash: 0.11, density: 0.75 });
		blob('body', 6, 16, 13, 7, 2.3, { alpha: 0.08, n: 24, r: 2.6, wash: 0.04 }); // pale belly
		blob('body', 26, -22, 10.5, 9.5, -0.3, { alpha: 0.3, n: 90, r: 1.8, wash: 0.14 }); // head, mid-grey
		stroke('body', [16, -19], [23, -34], [36, -25], 6, 8, 3, { alpha: 0.7, dry: 0.1, side: -1, wash: 0.1, density: 0.9 }); // dark crown
		blob('body', 25, -9.5, 10, 7, 0.75, { alpha: 0.8, color: 'coral', n: 90, r: 1.5, wash: 0.25 }); // throat: the one touch of colour
		stroke('body', [35, -24], [58, -27.5], [86, -26], 2.8, 1.8, 0.45, { alpha: 0.95, dry: 0, wash: 0, density: 1.2, spacing: 1 }); // beak
		blob('body', 30, -23.5, 1.8, 1.8, 0, { alpha: 1, n: 18, r: 1.1, wash: 0 }); // eye
		wing('wingN', 1, 1);
	}
	paint();

	/**
	 * Draw one bird. `dpr` is canvas pixels per CSS pixel; `time` is in milliseconds.
	 * The caller clears the canvas.
	 */
	function draw(ctx: CanvasRenderingContext2D, dpr: number, b: BirdState, time: number, opts: DrawOptions) {
		if (b.hidden) return;
		const g = clamp(b.gather);
		const burst = Math.sin(Math.pow(clamp(b.burst), 0.6) * Math.PI) * 0.9;
		const s = b.scale * dpr;
		const ct = Math.cos(b.tilt);
		const st = Math.sin(b.tilt);
		const beat = opts.fixedBeat ?? Math.sin(time * 0.085 + b.phase);
		const bob = opts.reduceMotion ? 0 : Math.sin(time * 0.0031 + b.phase) * 2;
		const K = opts.reduceMotion ? 1 : SMEAR;
		const gk = g * g * (3 - 2 * g);
		const swirl = Math.sin(gk * Math.PI) * 26;

		const put = (p: Dab, x: number, y: number, rot: number, r: number, al: number, spr: HTMLCanvasElement) => {
			if (g > 0) {
				// the bird unfolds out of one drop of ink
				x = lerp(x, p.gx + Math.cos(p.ph) * swirl, gk);
				y = lerp(y, p.gy + Math.sin(p.ph) * swirl, gk);
			}
			if (burst > 0) {
				// splatter outward and come back
				x += p.sx * burst * 0.75 + Math.sin(time * 0.0012 + p.ph) * 10 * burst;
				y += p.sy * burst * 0.75 + Math.cos(time * 0.001 + p.ph) * 8 * burst;
			}
			r *= 1 + g * 0.9 + burst * 1.2;
			al *= 1 - burst * 0.55;
			// bird space → screen (tilt, facing, scale)
			const X = (x * ct - y * st) * b.dir;
			const Y = x * st + y * ct;
			const rr = rot + b.tilt;
			const cr = Math.cos(rr) * b.dir;
			const sr = Math.sin(rr);
			const ex = r * p.el * s;
			const ey = r * s;
			ctx.setTransform(cr * ex, sr * ex, -sr * ey * b.dir, cr * ey * b.dir, (b.x + X * b.scale) * dpr, (b.y + bob + Y * b.scale) * dpr);
			ctx.globalAlpha = Math.min(1, al);
			ctx.drawImage(spr, -1, -1, 2, 2);
		};

		const frameShift = Math.floor(time * 0.06);
		for (let i = 0; i < dabs.length; i++) {
			const p = dabs[i];
			if (p.part === 'body') {
				put(p, p.x, p.y, p.rot, p.r, p.a, p.spr);
				continue;
			}
			const [lo, hi] = SWEEP[p.part];
			const sh = SHOULDER[p.part];
			const at = (th: number, r: number, al: number, spr: HTMLCanvasElement) => {
				const c = Math.cos(th);
				const sn = Math.sin(th);
				put(p, sh[0] + p.x * c - p.y * sn, sh[1] + p.x * sn + p.y * c, p.rot + th, r, al, spr);
			};
			if (K === 1) {
				at(lerp(lo, hi, 0.35), p.r, p.a, p.spr);
				continue;
			}
			// The wing is too fast to see, so paint it as a soft fan. Each dab lands at one of
			// K angles across the arc (shifting every frame), swollen and faint, denser at the
			// two ends where the wing turns around.
			const k = (i + frameShift) % K;
			const f = (k + 0.5) / K;
			const edge = Math.abs(f * 2 - 1);
			at(lerp(lo, hi, f) + Math.sin(time * 0.021 + i) * 0.05, p.r * 2.1, p.a * (0.5 + edge * 0.5) * 1.15, SPR.ink[0]);
			// ...plus a fainter glimpse of the wing itself, mid-beat
			if (i % 2 === 0) at(lerp(lo, hi, 0.5 + beat * 0.5), p.r * 1.25, p.a * 0.34, p.spr);
		}
		ctx.setTransform(1, 0, 0, 1, 0, 0);
		ctx.globalAlpha = 1;
	}

	return { draw };
}
