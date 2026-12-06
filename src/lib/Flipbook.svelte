<script lang="ts">
	import { asset } from '$app/paths';
	import type { Edition } from './editions.ts';
	import type { PageFlip } from 'page-flip/dist/js/page-flip.module.js';

	let { edition }: { edition: Edition } = $props();

	let mount: HTMLDivElement;
	let below: HTMLDivElement; // controls + hint under the book
	let flip: PageFlip | undefined;
	let current = $state(0); // 0-based index of the left-most visible page
	let portrait = $state(false);
	let ready = $state(false);

	// How many pages ahead/behind to download, so a page is ready before it's turned to
	const PRELOAD_AHEAD = 6;
	const PRELOAD_BEHIND = 2;
	// Narrowest a page may be; below twice this, the book shows one page at a time
	const MIN_PAGE_WIDTH = 150;

	const pageLabel = $derived.by(() => {
		const n = edition.pageCount;
		const first = current + 1;
		// In two-page view, the cover and (sometimes) the back page are shown alone
		const second = !portrait && current > 0 && first < n ? first + 1 : null;
		return second ? `Pages ${first}–${second} of ${n}` : `Page ${first} of ${n}`;
	});

	$effect(() => {
		const ed = edition;
		let cancelled = false;
		let host: HTMLDivElement | undefined;
		let images: HTMLImageElement[] = [];
		let loaded = false;

		// page-flip sizes the book from its container's width (fixed aspect ratio), so to keep
		// the whole book within the window's height we cap the container's width.
		let fittedWidth = 0;
		const fitToWindow = () => {
			if (!host) return;
			// Phones change the window's height as their address bar slides in and out while
			// you scroll. Resizing the book for that makes the page jump, so on touch screens
			// only a change in width (such as rotating the phone) refits it.
			if (matchMedia('(pointer: coarse)').matches && window.innerWidth === fittedWidth) return;
			fittedWidth = window.innerWidth;
			const gap = 16; // matches the 1rem flex gap above the controls
			const breathingRoom = 24;
			const available = Math.max(window.innerHeight - below.offsetHeight - gap - breathingRoom, 200);
			const pageAspect = ed.width / ed.height;
			const twoPages = mount.clientWidth >= MIN_PAGE_WIDTH * 2;
			host.style.maxWidth = `${Math.floor(available * pageAspect * (twoPages ? 2 : 1))}px`;
			if (loaded) flip?.update();
		};

		const loadAround = (index: number) => {
			const from = Math.max(0, index - PRELOAD_BEHIND);
			const to = Math.min(images.length - 1, index + PRELOAD_AHEAD);
			for (let i = from; i <= to; i++) {
				const img = images[i];
				if (!img.src) img.src = img.dataset.src!;
			}
		};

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

			// Page size here only sets the aspect ratio; "stretch" scales it to fit the screen.
			const baseWidth = 500;
			const baseHeight = Math.round((baseWidth * ed.height) / ed.width);

			flip = new PageFlip(host, {
				width: baseWidth,
				height: baseHeight,
				size: 'stretch',
				minWidth: MIN_PAGE_WIDTH,
				maxWidth: 900,
				minHeight: Math.round((MIN_PAGE_WIDTH * ed.height) / ed.width),
				maxHeight: Math.round((900 * ed.height) / ed.width),
				showCover: true,
				usePortrait: true, // one page at a time on narrow screens
				drawShadow: true,
				maxShadowOpacity: 0.4,
				flippingTime: 800,
				mobileScrollSupport: true,
				startPage: 0
			});

			flip.on('flip', (e) => {
				current = e.data;
				loadAround(current);
			});
			flip.on('changeOrientation', (e) => {
				portrait = e.data === 'portrait';
			});

			loadAround(0);
			flip.loadFromHTML(pages);
			loaded = true;

			// loadFromHTML sets page-flip's own max-width, so apply ours after it
			host.style.margin = '0 auto';
			fitToWindow();
			window.addEventListener('resize', fitToWindow);
			portrait = flip.getOrientation() === 'portrait';
			current = 0;
			ready = true;
		})();

		return () => {
			cancelled = true;
			ready = false;
			window.removeEventListener('resize', fitToWindow);
			flip?.destroy();
			flip = undefined;
			host?.remove();
			images = [];
		};
	});

	function onKeydown(e: KeyboardEvent) {
		if (!flip || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
		if (e.key === 'ArrowRight') flip.flipNext();
		if (e.key === 'ArrowLeft') flip.flipPrev();
	}
</script>

<svelte:window onkeydown={onKeydown} />

<div class="flipbook">
	<div
		class="book"
		class:ready
		bind:this={mount}
	></div>

	<div class="below" bind:this={below}>
		<div class="controls" aria-label="Page controls">
			<button onclick={() => flip?.flipPrev()} disabled={!ready || current === 0} aria-label="Previous page">
				←
			</button>
			<span class="label" aria-live="polite">{ready ? pageLabel : 'Loading…'}</span>
			<button
				onclick={() => flip?.flipNext()}
				disabled={!ready || current >= edition.pageCount - (portrait ? 1 : 2)}
				aria-label="Next page"
			>
				→
			</button>
		</div>
		<p class="hint">Click or drag a page corner to turn, or use the arrow keys.</p>
	</div>
</div>

<style>
	.flipbook {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 1rem;
	}
	.book {
		width: 100%;
		/* Reserve space before page-flip measures, so the layout doesn't jump */
		min-height: 50vh;
		/* A turning page swings out past the book's edges. Without this, a phone widens
		   the whole screen to fit it for a moment, then snaps back. */
		overflow: hidden;
		overflow: clip;
	}
	.book.ready {
		min-height: 0;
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
		/* Faint paper tone while the page image downloads */
		background: #fbf9f4;
	}
	.below {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 0.5rem;
	}
	.controls {
		display: flex;
		align-items: center;
		gap: 1.25rem;
	}
	.controls button {
		font: inherit;
		font-size: 1.25rem;
		line-height: 1;
		padding: 0.4rem 0.9rem;
		background: transparent;
		color: var(--ink);
		border: 1px solid var(--ink-soft);
		border-radius: 999px;
		cursor: pointer;
	}
	.controls button:disabled {
		opacity: 0.3;
		cursor: default;
	}
	.label {
		min-width: 11rem;
		text-align: center;
		font-variant-numeric: tabular-nums;
	}
	.hint {
		margin: 0;
		font-size: 0.85rem;
		color: var(--ink-soft);
	}
</style>
