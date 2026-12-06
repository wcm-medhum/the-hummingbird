<script lang="ts" module>
	/** Where a bird lives: beside a section of the page, in the margin. */
	export type Perch = {
		/** The section this bird belongs to */
		el: HTMLElement | undefined;
		/** Which edge of the screen it comes from and leaves by: -1 left, 1 right */
		side: -1 | 1;
		/** Horizontal position, as a fraction of the window width */
		x: number;
		/** Vertical position in pixels below the top of the section */
		y: (sectionHeight: number, windowHeight: number) => number;
		/** True for the bird that forms out of the opening ink instead of flying in */
		forms?: boolean;
	};
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { createBirdPainter, type BirdState } from './bird.ts';
	import { createInkWash } from './wash.ts';

	// The home page's moving parts: the opening ink wash, the blot that reveals the paper
	// as you scroll, and the hummingbirds. `children` is the title shown over the ink.
	let { perches, children }: { perches: Perch[]; children: Snippet } = $props();

	let inkCanvas: HTMLCanvasElement;
	let birdCanvas: HTMLCanvasElement;
	let hero: HTMLDivElement;

	const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
	const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
	const smooth = (a: number, b: number, x: number) => {
		const t = clamp((x - a) / (b - a));
		return t * t * (3 - 2 * t);
	};

	/** How far you scroll (in window heights) for the ink to clear completely */
	const REVEAL_SCROLL = 0.9;

	$effect(() => {
		const list = perches;
		if (list.some((p) => !p.el)) return;

		const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
		const wash = createInkWash(inkCanvas);
		const painter = createBirdPainter();
		const ctx = birdCanvas.getContext('2d')!;
		const birds = list.map((perch, i) => ({
			perch,
			state: {
				x: -500, y: -500, dir: -perch.side, tilt: 0, scale: 1,
				gather: 0, burst: 0, phase: i * 2.1, hidden: true
			} as BirdState
		}));

		let vw = 0;
		let vh = 0;
		let dpr = 1;
		const resize = () => {
			// The canvases' own size, not the window's: on phones the window's height changes
			// as the address bar slides in and out, but the canvases keep one fixed height
			// (see the CSS below), so nothing is redrawn at a different shape mid-scroll.
			const w = birdCanvas.clientWidth;
			const h = birdCanvas.clientHeight;
			if (w === vw && h === vh) return;
			vw = w;
			vh = h;
			dpr = Math.min(devicePixelRatio || 1, 2);
			birdCanvas.width = Math.round(vw * dpr);
			birdCanvas.height = Math.round(vh * dpr);
			// The wash is soft, so it doesn't need full retina resolution
			const inkScale = Math.min(dpr, 1.25);
			wash.resize(Math.round(vw * inkScale), Math.round(vh * inkScale));
			for (const b of birds) b.state.scale = clamp(vw / 1600, 0.55, 1);
		};

		let raf = 0;
		let last = performance.now();
		let painted = false;
		const frame = (now: number) => {
			const dt = Math.min(50, now - last);
			last = now;
			const p = clamp(scrollY / (vh * REVEAL_SCROLL)); // 0 = all ink, 1 = paper

			// the ink
			if (p < 1) {
				inkCanvas.style.display = '';
				if (wash.ok) {
					wash.render(p, reduceMotion ? 0 : now / 1000);
					if (!painted) {
						painted = true;
						inkCanvas.style.background = 'none'; // drop the solid stand-in colour
					}
				} else inkCanvas.style.opacity = String(1 - p);
			} else inkCanvas.style.display = 'none';

			// the title drifts up and fades as the ink opens
			hero.style.opacity = String(1 - smooth(0.05, 0.5, p));
			hero.style.transform = `translateY(${-p * vh * 0.25}px)`;
			hero.style.visibility = p > 0.55 ? 'hidden' : '';

			// the birds
			ctx.clearRect(0, 0, birdCanvas.width, birdCanvas.height);
			const turn = 1 - Math.pow(0.002, dt / 1000);
			const t = reduceMotion ? 0 : now;
			for (const { perch, state: b } of birds) {
				const rect = perch.el!.getBoundingClientRect();
				const ay = rect.top + perch.y(rect.height, vh); // the bird's spot on screen
				const yv = ay / vh;
				const arrive = perch.forms ? 1 : smooth(1.1, 0.72, yv); // 0 = still off-screen
				const leave = smooth(0.12, -0.14, yv); // 1 = gone
				const reach = 80 * b.scale + 8; // keep the whole bird on screen on narrow windows
				const home = clamp(vw * perch.x, reach, vw - reach);
				const away = perch.side > 0 ? vw + 150 * b.scale : -150 * b.scale;
				// idle hover: two slow drifts layered so it never quite repeats
				const hx = Math.sin(t * 0.0009 + b.phase) * 9 + Math.sin(t * 0.00031 + b.phase * 2) * 14;
				const hy = Math.sin(t * 0.0013 + b.phase) * 6 + Math.cos(t * 0.00047 + b.phase) * 9;
				b.x = lerp(lerp(away, home, arrive), away, leave) + hx * b.scale;
				b.y = ay + hy * b.scale + (1 - arrive) * 50 - leave * vh * 0.1;
				const moving = (arrive < 0.98 && !perch.forms) || leave > 0.02;
				const want = leave > 0.02 ? perch.side : -perch.side; // faces into the page; turns to leave
				b.dir = lerp(b.dir, want, turn);
				b.tilt = lerp(b.tilt, (moving ? -0.22 : 0) + Math.sin(t * 0.0007 + b.phase) * 0.05, 0.08);
				b.gather = perch.forms ? 1 - smooth(0.55, 1, p) : 0;
				b.burst = Math.max(0, b.burst - dt / 1600);
				b.hidden =
					(!!perch.forms && p < 0.2) || arrive <= 0.001 || leave >= 0.999 || ay < -200 || ay > vh + 200;
				painter.draw(ctx, dpr, b, now, { reduceMotion });
			}
			raf = requestAnimationFrame(frame);
		};

		// Click a bird: it bursts into ink and gathers itself again
		const onClick = (e: MouseEvent) => {
			for (const { state: b } of birds) {
				if (!b.hidden && Math.hypot(e.clientX - b.x, e.clientY - b.y) < 110 * b.scale + 30) b.burst = 1;
			}
		};

		resize();
		addEventListener('resize', resize);
		addEventListener('click', onClick);
		raf = requestAnimationFrame(frame);
		return () => {
			cancelAnimationFrame(raf);
			removeEventListener('resize', resize);
			removeEventListener('click', onClick);
		};
	});
</script>

<canvas class="ink" bind:this={inkCanvas} aria-hidden="true"></canvas>
<canvas class="birds" bind:this={birdCanvas} aria-hidden="true"></canvas>
<div class="hero" bind:this={hero}>
	{@render children()}
</div>

<style>
	/* Layers, back to front: page content, ink, birds, title */
	canvas {
		position: fixed;
		top: 0;
		left: 0;
		width: 100vw;
		/* On phones the visible height changes as the address bar comes and goes. "lvh" is
		   the height with the bar hidden, and it never changes, so the drawing is never
		   stretched or squashed; with the bar showing, the bottom strip is just out of view. */
		height: 100vh;
		height: 100lvh;
		pointer-events: none;
	}
	.ink {
		z-index: 5;
		/* Solid ink until the first frame is drawn, so the page never flashes bare */
		background: var(--ink);
	}
	.birds {
		z-index: 7;
		/* Ink soaks into the paper rather than sitting on top of it */
		mix-blend-mode: multiply;
	}
	.hero {
		position: fixed;
		top: 0;
		left: 0;
		right: 0;
		/* "svh" is the height with the phone's address bar showing: also fixed, so the
		   title stays put, and it's centred in what you see when the page first opens */
		height: 100vh;
		height: 100svh;
		z-index: 8;
		display: grid;
		place-items: center;
		text-align: center;
		color: var(--coral);
		pointer-events: none;
	}
</style>
