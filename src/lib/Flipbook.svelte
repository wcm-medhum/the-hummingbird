<script lang="ts">
	import { asset } from '$app/paths';
	import { roman, type Edition } from './editions.ts';
	import type { PageFlip } from 'page-flip/dist/js/page-flip.module.js';

	// The full-window reader for one edition: the book on a dark background, with a close
	// button, arrows at the sides, and a toolbar underneath. Page turning comes from the
	// page-flip library; the zooming, panning and layout around it are ours.
	let {
		edition,
		closeHref,
		onclose
	}: {
		edition: Edition;
		/** Where the close button leads */
		closeHref: string;
		/** Called when the reader is closed. `event` is the click, if it was closed by clicking. */
		onclose: (event?: Event) => void;
	} = $props();

	let viewer: HTMLDivElement;
	let stage: HTMLDivElement; // the area the book sits in
	let mount: HTMLDivElement;
	let zoomLayer: HTMLDivElement;
	let flip: PageFlip | undefined;

	let current = $state(0); // 0-based index of the left-most visible page
	let single = $state(false); // one page at a time (narrow or tall screens)
	let ready = $state(false);

	// Zoom: 1 = the whole book fits. tx/ty = how far the book is dragged off-centre, in pixels.
	let zoom = $state(1);
	let tx = $state(0);
	let ty = $state(0);
	let gliding = $state(false); // animate the next zoom change (buttons, double-click)
	const MAX_ZOOM = 4;

	let isFullscreen = $state(false);
	let canFullscreen = $state(false);

	// Sizes in pixels, updated by fit()
	let bookW = 0;
	let bookH = 0;
	let stageW = 0;
	let stageH = 0;

	// How many pages ahead/behind to download, so a page is ready before it's turned to
	const PRELOAD_AHEAD = 6;
	const PRELOAD_BEHIND = 2;

	const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

	const lastTurn = $derived(edition.pageCount - (single ? 1 : 2));
	// In two-page view, the cover and (sometimes) the back page are shown alone
	const secondPage = $derived(!single && current > 0 && current + 2 <= edition.pageCount ? current + 2 : null);

	$effect(() => {
		const ed = edition;
		let cancelled = false;
		let host: HTMLDivElement | undefined;
		let images: HTMLImageElement[] = [];
		const pageAspect = ed.width / ed.height;

		// Size the book to fill the stage, and choose between one page and a two-page spread.
		const fit = () => {
			if (!host || !flip) return;
			const rect = stage.getBoundingClientRect();
			stageW = rect.width;
			stageH = rect.height;
			const gutter = stageW >= 700 ? 76 : 8; // room for the side arrows
			const w = Math.max(stageW - gutter * 2, 120);
			const h = Math.max(stageH - 16, 120);
			const spreadHeight = Math.min(w / (2 * pageAspect), h);
			const singleHeight = Math.min(w / pageAspect, h);
			// Show one page when that makes it much bigger than a spread would be (phones held upright)
			const one = singleHeight > spreadHeight * 1.45;
			bookH = Math.floor(one ? singleHeight : spreadHeight);
			const pageW = Math.floor(bookH * pageAspect);
			bookW = one ? pageW : pageW * 2;
			host.style.width = `${bookW}px`;
			// page-flip shows a single page when the book is narrower than 2 x minWidth,
			// so this setting is how we tell it which layout we chose.
			flip.getSettings().minWidth = one ? 1e6 : 1;
			flip.update();
			single = one;
			clampPan();
			syncCornerCurl();
		};

		const loadAround = (index: number) => {
			const from = Math.max(0, index - PRELOAD_BEHIND);
			const to = Math.min(images.length - 1, index + PRELOAD_AHEAD);
			for (let i = from; i <= to; i++) {
				const img = images[i];
				if (!img.src) img.src = img.dataset.src!;
			}
		};

		const resizeWatcher = new ResizeObserver(() => fit());

		(async () => {
			// page-flip touches `window`, so load it in the browser only
			const { PageFlip } = await import('page-flip/dist/js/page-flip.module.js');
			if (cancelled) return;

			// page-flip moves these elements around and removes `host` on destroy,
			// so they're created here rather than in Svelte's markup.
			host = document.createElement('div');
			mount.appendChild(host);

			const pages = Array.from({ length: ed.pageCount }, (_, i) => {
				const page = document.createElement('div');
				page.className = 'flip-page';
				if (i === 0 || i === ed.pageCount - 1) page.dataset.density = 'hard';
				const img = document.createElement('img');
				img.dataset.src = asset(ed.pageImage(i + 1));
				img.alt = `${ed.journal} Volume ${ed.volume}, page ${i + 1}`;
				img.draggable = false;
				page.appendChild(img);
				images.push(img);
				return page;
			});

			// Page size here only sets the aspect ratio; fit() sets the real size.
			const baseWidth = 500;
			const baseHeight = Math.round((baseWidth * ed.height) / ed.width);

			flip = new PageFlip(host, {
				width: baseWidth,
				height: baseHeight,
				size: 'stretch',
				minWidth: 1,
				maxWidth: 10000,
				minHeight: 1,
				maxHeight: 10000,
				showCover: true,
				usePortrait: true,
				drawShadow: true,
				maxShadowOpacity: 0.4,
				flippingTime: matchMedia('(prefers-reduced-motion: reduce)').matches ? 250 : 800,
				// The reader doesn't scroll, so touches on the book are always for the book
				mobileScrollSupport: false,
				startPage: 0
			});

			// A plain click in the middle of a page shouldn't turn it (double-click zooms instead);
			// dragging a page, clicking a corner, swiping and the arrows still do. page-flip has
			// a setting for this, but in one-page view it also blocks turning back, so the
			// click is filtered here instead.
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			const f = flip as any;
			const userStop = f.userStop.bind(f);
			f.userStop = (pos: { x: number; y: number }, isSwipe = false) => {
				const plainClick = f.isUserTouch && !isSwipe && !f.isUserMove;
				if (plainClick && !f.getFlipController().isPointOnCorners(pos)) f.isUserTouch = false;
				else userStop(pos, isSwipe);
			};

			flip.on('flip', (e) => {
				current = e.data;
				loadAround(current);
			});

			loadAround(0);
			flip.loadFromHTML(pages);

			// loadFromHTML sets page-flip's own size limits, so clear them before fitting
			host.style.maxWidth = 'none';
			host.style.minWidth = '0';
			host.style.minHeight = '0';
			fit();
			resizeWatcher.observe(stage);
			current = 0;
			ready = true;
		})();

		return () => {
			cancelled = true;
			ready = false;
			resizeWatcher.disconnect();
			flip?.destroy();
			flip = undefined;
			host?.remove();
			images = [];
		};
	});

	// ---- zooming and panning ----

	/** Keep the book from being dragged out of view. */
	function clampPan() {
		const maxX = Math.max(0, (bookW * zoom - stageW) / 2);
		const maxY = Math.max(0, (bookH * zoom - stageH) / 2);
		tx = clamp(tx, -maxX, maxX);
		ty = clamp(ty, -maxY, maxY);
	}

	/** Zoom to `next`, keeping the point at (clientX, clientY) under the cursor or fingers. */
	function zoomTo(next: number, clientX?: number, clientY?: number, glide = false) {
		next = clamp(next, 1, MAX_ZOOM);
		if (next < 1.03) next = 1;
		const rect = stage.getBoundingClientRect();
		const cx = (clientX ?? rect.left + rect.width / 2) - (rect.left + rect.width / 2);
		const cy = (clientY ?? rect.top + rect.height / 2) - (rect.top + rect.height / 2);
		const k = next / zoom;
		tx = cx - (cx - tx) * k;
		ty = cy - (cy - ty) * k;
		zoom = next;
		if (zoom === 1) tx = ty = 0;
		clampPan();
		gliding = glide;
		syncCornerCurl();
	}

	/** page-flip curls a page corner under the mouse. That only makes sense for the two-page
	 *  book at normal size: zoomed in its idea of where the mouse is would be wrong, and in
	 *  one-page view pages slide instead of curling. */
	function syncCornerCurl() {
		if (flip) flip.getSettings().showPageCorners = zoom === 1 && !single;
	}

	// ---- turning pages ----

	/** Go forward (1) or back (-1). The two-page book turns a page; one-page view slides. */
	function turn(dir: 1 | -1) {
		if (!flip || !ready) return;
		if (!single) {
			if (dir > 0) flip.flipNext();
			else flip.flipPrev();
			return;
		}
		const target = current + dir;
		if (target < 0 || target >= edition.pageCount) return;

		// Leave a copy of the page we're on in place, switch the book to the new page
		// straight away, then slide the copy out one side as the book slides in from the other.
		const leaving = mount.querySelectorAll<HTMLImageElement>('.flip-page img')[current];
		const ghost = document.createElement('img');
		ghost.className = 'ghost';
		ghost.alt = '';
		ghost.draggable = false;
		if (leaving?.src) ghost.src = leaving.src;
		flip.turnToPage(target);
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		zoomLayer.appendChild(ghost);
		const distance = bookW + 28;
		const timing = { duration: 300, easing: 'cubic-bezier(0.3, 0, 0.2, 1)' };
		const out = ghost.animate({ transform: ['none', `translateX(${-dir * distance}px)`] }, timing);
		out.onfinish = out.oncancel = () => ghost.remove();
		mount.animate({ transform: [`translateX(${dir * distance}px)`, 'none'] }, timing);
	}

	/** Make page-flip forget a touch it has started tracking (a second finger means a pinch). */
	function releaseFlipTouch() {
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
		const f = flip as any;
		if (!f) return;
		if (f.ui) f.ui.touchPoint = null;
		if (f.isUserTouch) {
			f.isUserTouch = false;
			if (f.isUserMove) f.getFlipController?.().stopMove?.();
		}
	}

	const pointers = new Map<number, { x: number; y: number }>();
	let pinch: { distance: number; zoom: number; x: number; y: number } | null = null;
	let tap: { x: number; y: number; time: number; moved: boolean } | null = null;
	let lastTap = { x: 0, y: 0, time: 0 };

	function twoFingers() {
		const [a, b] = [...pointers.values()];
		return { distance: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
	}

	function onPointerDown(e: PointerEvent) {
		if ((e.target as Element).closest('button, a')) return;
		if (e.pointerType === 'mouse' && e.button !== 0) return;
		pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
		gliding = false;
		if (pointers.size === 1) {
			tap = { x: e.clientX, y: e.clientY, time: performance.now(), moved: false };
		} else if (pointers.size === 2) {
			tap = null;
			pinch = { ...twoFingers(), zoom };
			releaseFlipTouch();
		}
	}

	function onPointerMove(e: PointerEvent) {
		const p = pointers.get(e.pointerId);
		if (!p) return;
		const dx = e.clientX - p.x;
		const dy = e.clientY - p.y;
		p.x = e.clientX;
		p.y = e.clientY;
		if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 8) tap.moved = true;
		if (pinch && pointers.size >= 2) {
			const now = twoFingers();
			tx += now.x - pinch.x;
			ty += now.y - pinch.y;
			pinch.x = now.x;
			pinch.y = now.y;
			zoomTo((pinch.zoom * now.distance) / pinch.distance, now.x, now.y);
		} else if (pointers.size === 1 && zoom > 1) {
			tx += dx;
			ty += dy;
			clampPan();
		}
	}

	function onPointerUp(e: PointerEvent) {
		if (!pointers.delete(e.pointerId)) return;
		if (pointers.size < 2) pinch = null;
		if (tap && pointers.size === 0) {
			const now = performance.now();
			if (!tap.moved && now - tap.time < 300) {
				// a double-click or double-tap zooms in on that spot, or back out
				if (now - lastTap.time < 350 && Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < 40) {
					zoomTo(zoom > 1 ? 1 : 2.2, tap.x, tap.y, true);
					lastTap.time = 0;
				} else lastTap = { x: tap.x, y: tap.y, time: now };
			} else if (tap.moved && single && zoom === 1) {
				// one-page view: a sideways swipe goes to the next or previous page
				const dx = e.clientX - tap.x;
				const dy = e.clientY - tap.y;
				if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.2 && now - tap.time < 700) turn(dx < 0 ? 1 : -1);
			}
			tap = null;
		}
	}

	$effect(() => {
		// These need options Svelte's own event attributes don't offer
		const onWheel = (e: WheelEvent) => {
			e.preventDefault(); // scrolling zooms the book; the reader itself never scrolls
			const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
			// trackpad pinches arrive as small ctrl+wheel steps, so they get a stronger effect
			zoomTo(zoom * Math.exp(-delta * (e.ctrlKey ? 0.012 : 0.0022)), e.clientX, e.clientY);
		};
		// A second finger means a pinch: don't let page-flip start tracking it
		const onTouchStart = (e: TouchEvent) => {
			if (e.touches.length >= 2) e.stopPropagation();
		};
		const onFullscreenChange = () => (isFullscreen = document.fullscreenElement === viewer);
		canFullscreen = !!document.fullscreenEnabled;

		stage.addEventListener('wheel', onWheel, { passive: false });
		stage.addEventListener('touchstart', onTouchStart, { capture: true });
		addEventListener('pointermove', onPointerMove);
		addEventListener('pointerup', onPointerUp);
		addEventListener('pointercancel', onPointerUp);
		document.addEventListener('fullscreenchange', onFullscreenChange);

		// The reader fills the window, so the page behind it shouldn't scroll
		const root = document.documentElement;
		const previousOverflow = root.style.overflow;
		root.style.overflow = 'hidden';

		return () => {
			stage.removeEventListener('wheel', onWheel);
			stage.removeEventListener('touchstart', onTouchStart, { capture: true });
			removeEventListener('pointermove', onPointerMove);
			removeEventListener('pointerup', onPointerUp);
			removeEventListener('pointercancel', onPointerUp);
			document.removeEventListener('fullscreenchange', onFullscreenChange);
			root.style.overflow = previousOverflow;
		};
	});

	// ---- controls ----

	function toggleFullscreen() {
		if (document.fullscreenElement) document.exitFullscreen();
		else viewer.requestFullscreen?.();
	}

	function jumpToPage(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const n = parseInt(input.value, 10);
		if (flip && Number.isFinite(n)) flip.turnToPage(clamp(n, 1, edition.pageCount) - 1);
		input.value = String(current + 1);
		input.blur();
	}

	function onKeydown(e: KeyboardEvent) {
		if (!flip || e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey) return;
		if (e.key === 'ArrowRight') turn(1);
		else if (e.key === 'ArrowLeft') turn(-1);
		else if (e.key === '+' || e.key === '=') zoomTo(zoom * 1.5, undefined, undefined, true);
		else if (e.key === '-') zoomTo(zoom / 1.5, undefined, undefined, true);
		else if (e.key === '0') zoomTo(1, undefined, undefined, true);
		else if (e.key === 'Escape') {
			if (zoom > 1) zoomTo(1, undefined, undefined, true);
			else onclose();
		}
	}
</script>

<svelte:window onkeydown={onKeydown} />

{#snippet icon(path: string)}
	<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
		<path d={path} />
	</svg>
{/snippet}

<div class="viewer" bind:this={viewer}>
	<div class="top">
		<p class="title">
			<em>{edition.journal}</em> · Volume {roman(edition.volume)}
			<span class="date">{edition.date ?? edition.year}</span>
		</p>
		<a class="tool" href={closeHref} onclick={(e) => onclose(e)} aria-label="Close">
			{@render icon('M6 6l12 12M18 6L6 18')}
		</a>
	</div>

	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="stage" class:zoomed={zoom > 1} class:single bind:this={stage} onpointerdown={onPointerDown}>
		<div
			class="zoom"
			class:gliding
			bind:this={zoomLayer}
			style:transform={zoom === 1 ? undefined : `translate(${tx}px, ${ty}px) scale(${zoom})`}
		>
			<div class="book" bind:this={mount}></div>
		</div>

		{#if !ready}
			<p class="loading">Loading…</p>
		{/if}

		<button class="side prev" onclick={() => turn(-1)} disabled={!ready || current === 0} aria-label="Previous page">
			{@render icon('M15 4l-8 8 8 8')}
		</button>
		<button class="side next" onclick={() => turn(1)} disabled={!ready || current >= lastTurn} aria-label="Next page">
			{@render icon('M9 4l8 8-8 8')}
		</button>
	</div>

	<div class="toolbar" aria-label="Reader controls">
		<button class="tool narrow" onclick={() => turn(-1)} disabled={!ready || current === 0} aria-label="Previous page">
			{@render icon('M15 5l-7 7 7 7')}
		</button>
		<span class="pages">
			<input
				inputmode="numeric"
				value={current + 1}
				onchange={jumpToPage}
				onfocus={(e) => e.currentTarget.select()}
				disabled={!ready}
				aria-label="Page number: type one to jump to it"
			/>{#if secondPage}<span>–{secondPage}</span>{/if}
			<span class="total">/ {edition.pageCount}</span>
		</span>
		<button class="tool narrow" onclick={() => turn(1)} disabled={!ready || current >= lastTurn} aria-label="Next page">
			{@render icon('M9 5l7 7-7 7')}
		</button>
		<span class="divider"></span>
		<button class="tool" onclick={() => zoomTo(zoom / 1.5, undefined, undefined, true)} disabled={zoom === 1} aria-label="Zoom out">
			{@render icon('M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM15.5 15.5L20 20M8 10.5h5')}
		</button>
		<button class="tool" onclick={() => zoomTo(zoom * 1.5, undefined, undefined, true)} disabled={zoom >= MAX_ZOOM} aria-label="Zoom in">
			{@render icon('M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0zM15.5 15.5L20 20M8 10.5h5M10.5 8v5')}
		</button>
		<span class="divider"></span>
		{#if canFullscreen}
			<button class="tool fullscreen" onclick={toggleFullscreen} aria-label={isFullscreen ? 'Leave full screen' : 'Full screen'}>
				{@render icon(isFullscreen ? 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5' : 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5')}
			</button>
		{/if}
		<a class="tool" href={asset(edition.pdf)} download aria-label="Download PDF" title="Download PDF">
			{@render icon('M12 4v11M7 11l5 5 5-5M5 20h14')}
		</a>
	</div>
</div>

<style>
	.viewer {
		position: fixed;
		inset: 0;
		z-index: 20;
		display: flex;
		flex-direction: column;
		background: var(--ink);
		color: var(--paper);
	}

	.top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 1rem;
		padding: 0.6rem 0.9rem 0.4rem 1.4rem;
	}
	.title {
		margin: 0;
		font-family: var(--font-display);
		font-size: 1.2rem;
		line-height: 1.2;
	}
	.date {
		margin-left: 0.7em;
		font-family: var(--font-label);
		font-size: 0.6rem;
		letter-spacing: 0.2em;
		text-transform: uppercase;
		opacity: 0.6;
	}

	.stage {
		position: relative;
		flex: 1;
		min-height: 0;
		display: grid;
		place-items: center;
		/* A turning page swings out past the book's edges; it's shown, but never widens the screen */
		overflow: hidden;
		overflow: clip;
		/* All touches here are ours (turning, pinching, dragging), not the browser's */
		touch-action: none;
		user-select: none;
		-webkit-user-select: none;
	}
	.stage.zoomed {
		cursor: grab;
	}
	.stage.zoomed:active {
		cursor: grabbing;
	}
	.zoom.gliding {
		transition: transform 0.22s ease;
	}
	.zoom {
		position: relative;
	}
	/* While zoomed in, dragging moves the book around instead of turning a page. In one-page
	   view the page never curls: swipes and the arrows slide to the next page instead. */
	.stage.zoomed .book,
	.stage.single .book {
		pointer-events: none;
	}
	/* The copy of the outgoing page that slides away in one-page view (made in script) */
	.zoom :global(.ghost) {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: contain;
		background: #fbf9f4;
		pointer-events: none;
	}
	.loading {
		position: absolute;
		margin: 0;
		opacity: 0.6;
	}

	/* Pages are created in script, so these styles need :global */
	.book :global(.flip-page) {
		background: #fff;
		overflow: hidden;
	}
	.book :global(.flip-page img) {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
		user-select: none;
		-webkit-user-select: none;
		/* Faint paper tone while the page image downloads */
		background: #fbf9f4;
	}

	button,
	.tool {
		font: inherit;
		color: inherit;
		background: none;
		border: 0;
		cursor: pointer;
	}
	.tool {
		display: grid;
		place-items: center;
		width: 2.5rem;
		height: 2.5rem;
		border-radius: 50%;
		transition:
			background 0.15s ease,
			color 0.15s ease;
	}
	.tool:focus-visible {
		background: rgb(243 238 227 / 0.12);
		color: var(--coral);
	}
	/* Hover colours only where there's a mouse: on touch screens they'd stick after a tap */
	@media (hover: hover) {
		.tool:hover {
			background: rgb(243 238 227 / 0.12);
			color: var(--coral);
		}
		.side:hover {
			opacity: 1;
			color: var(--coral);
		}
	}
	button:disabled {
		opacity: 0.25;
		cursor: default;
		pointer-events: none;
	}

	/* The big arrows either side of the book */
	.side {
		position: absolute;
		top: 50%;
		translate: 0 -50%;
		display: grid;
		place-items: center;
		width: 3.5rem;
		height: 5rem;
		opacity: 0.7;
		transition:
			opacity 0.15s ease,
			color 0.15s ease;
	}
	.side :global(svg) {
		width: 40px;
		height: 40px;
	}
	.side:focus-visible {
		opacity: 1;
		color: var(--coral);
	}
	/* Zoomed in, the arrows sit on top of the page, so give them a dark backing to stay visible */
	.stage.zoomed .side {
		background: rgb(22 24 30 / 0.6);
		border-radius: 0.5rem;
		opacity: 1;
	}
	.side.prev {
		left: 0.5rem;
	}
	.side.next {
		right: 0.5rem;
	}

	.toolbar {
		align-self: center;
		display: flex;
		align-items: center;
		gap: 0.15rem;
		margin: 0.5rem 0.5rem 0.8rem;
		padding: 0.2rem 0.6rem;
		border-radius: 999px;
		background: rgb(243 238 227 / 0.07);
	}
	.pages {
		display: flex;
		align-items: baseline;
		padding: 0 0.5rem;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.pages input {
		width: 2.6em;
		padding: 0.15rem 0;
		font: inherit;
		font-variant-numeric: tabular-nums;
		text-align: center;
		color: inherit;
		background: rgb(243 238 227 / 0.1);
		border: 0;
		border-radius: 0.3rem;
	}
	.pages .total {
		margin-left: 0.4em;
		opacity: 0.6;
	}
	.divider {
		width: 1px;
		height: 1.4rem;
		margin: 0 0.35rem;
		background: rgb(243 238 227 / 0.2);
	}
	/* The toolbar's own previous/next buttons are for phones, where there are no side arrows */
	.narrow {
		display: none;
	}

	@media (max-width: 699px) {
		.side {
			display: none;
		}
		.narrow {
			display: grid;
		}
		.top {
			padding-left: 1rem;
		}
		.title {
			font-size: 1.05rem;
		}
		.date {
			display: block;
			margin: 0.2rem 0 0;
		}
		.divider {
			margin: 0 0.1rem;
		}
		.tool {
			width: 2.2rem;
			height: 2.2rem;
		}
		.toolbar {
			gap: 0;
			padding: 0.2rem 0.3rem;
		}
		.pages {
			padding: 0 0.2rem;
		}
		/* No room for it, and the reader already fills a phone's screen */
		.fullscreen {
			display: none;
		}
	}

	/* Short screens (a phone on its side): shrink everything around the book */
	@media (max-height: 520px) {
		.top {
			padding-top: 0.15rem;
			padding-bottom: 0;
		}
		.title {
			font-size: 1rem;
		}
		.date {
			display: inline;
			margin: 0 0 0 0.7em;
		}
		.tool {
			width: 2.1rem;
			height: 2.1rem;
		}
		.toolbar {
			margin: 0.15rem 0.5rem 0.3rem;
			padding-block: 0;
		}
	}
</style>
