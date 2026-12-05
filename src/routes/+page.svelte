<script lang="ts">
	import { asset, resolve } from '$app/paths';
	import { editions, roman } from '#lib/editions.ts';
	import InkScene, { type Perch } from '#lib/ink/InkScene.svelte';
	import { SUBMIT_URL } from '#lib/site.ts';

	// The newest edition in src/lib/editions.ts is featured automatically
	const latest = editions[0];

	let issueEl = $state<HTMLElement>();
	let submitEl = $state<HTMLElement>();

	// Two hummingbirds, each kept to the margin beside one section
	const perches: Perch[] = $derived([
		// forms out of the opening ink at the top left
		{ el: issueEl, side: -1, x: 0.085, y: (h, vh) => vh * (h > vh * 1.3 ? 0.08 : 0.2), forms: true },
		// flies in from the right beside "Send us your work"
		// (above the heading on narrow screens, where the heading fills the width)
		{ el: submitEl, side: 1, x: 0.915, y: (h) => h * (innerWidth < 700 ? 0.155 : 0.3) }
	]);
</script>

<InkScene {perches}>
	<div>
		<div class="over">Weill Cornell Medicine</div>
		<h1>The Hummingbird</h1>
		<div class="under">Journal of Humanities</div>
	</div>
	<div class="scroll">Scroll</div>
</InkScene>

<!-- The opening ink covers the first screen; the page proper starts below it -->
<div class="spacer"></div>

{#if latest}
	<section class="issue" bind:this={issueEl}>
		<a class="cover" href={resolve('/archive/[slug]', { slug: latest.slug })}>
			<img
				src={asset(latest.cover)}
				alt="Cover of {latest.journal} Volume {roman(latest.volume)}"
				width={latest.width}
				height={latest.height}
			/>
		</a>
		<div>
			<div class="label">Latest issue</div>
			<h2><em>{latest.journal}</em><br />Volume {roman(latest.volume)}</h2>
			<a class="btn" href={resolve('/archive/[slug]', { slug: latest.slug })}>Read the issue</a>
		</div>
	</section>
{/if}

<section class="submit" bind:this={submitEl}>
	<h2>Send us <em>your</em> work</h2>
	<p>
		We welcome poetry, short fiction, reflective essays, photography, and visual art from every
		member of the Weill Cornell community. Submissions are reviewed by a student editorial board.
	</p>
	<a class="btn" href={SUBMIT_URL} target="_blank" rel="noopener">How to submit</a>
</section>

<style>
	/* --- the title over the ink --- */
	.over,
	.under {
		font-family: var(--font-label);
		font-size: clamp(0.6rem, 0.9vw, 0.8rem);
		letter-spacing: 0.22em;
		text-transform: uppercase;
	}
	h1 {
		font-weight: 300;
		font-style: italic;
		font-size: clamp(3.2rem, 11.5vw, 12rem);
		line-height: 0.95;
		margin: 0.12em 0 0.16em;
		letter-spacing: -0.01em;
	}
	.scroll {
		position: absolute;
		bottom: 2.2rem;
		left: 0;
		right: 0;
		font-size: 0.95rem;
		letter-spacing: 0.04em;
	}
	.scroll::after {
		content: '';
		display: block;
		width: 1px;
		height: 2.2rem;
		margin: 0.6rem auto 0;
		background: currentColor;
	}

	.spacer {
		height: 100vh;
	}

	section {
		position: relative;
		z-index: 1;
		padding: 14vh clamp(1.5rem, 7vw, 8rem);
	}
	h2 {
		font-weight: 300;
		text-transform: uppercase;
	}
	h2 em {
		text-transform: none;
	}

	/* --- latest issue --- */
	.issue {
		min-height: 110vh;
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
		gap: 6vw;
		align-items: center;
	}
	.cover {
		justify-self: center;
		width: min(30vw, 26rem);
		padding: 0.7rem;
		background: #fff;
		transform: rotate(-5deg);
		box-shadow:
			0 1.6rem 3rem -1rem rgb(22 24 30 / 0.35),
			0 0.3rem 0.8rem rgb(22 24 30 / 0.15);
		transition: transform 0.3s ease;
	}
	.cover:hover,
	.cover:focus-visible {
		transform: rotate(-2deg) scale(1.02);
	}
	.cover img {
		display: block;
		width: 100%;
		height: auto;
	}
	.issue h2 {
		font-size: clamp(2.6rem, 6vw, 6.2rem);
		line-height: 0.95;
		margin: 1rem 0 2rem;
	}

	/* --- send us your work --- */
	.submit {
		min-height: 90vh;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		text-align: center;
	}
	.submit h2 {
		font-size: clamp(2.6rem, 7vw, 7.5rem);
		line-height: 0.98;
		margin: 0 0 1rem;
	}
	.submit h2 em {
		color: var(--coral);
	}
	.submit p {
		max-width: 30em;
		margin: 0 0 1.8rem;
		color: #33312e;
	}

	/* Narrow screens: cover above the title */
	@media (max-width: 700px) {
		.issue {
			grid-template-columns: 1fr;
			gap: 3rem;
			text-align: center;
			padding-top: 24vh;
		}
		.cover {
			width: min(64vw, 20rem);
		}
	}
</style>
