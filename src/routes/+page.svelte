<script lang="ts">
	import { resolve } from '$app/paths';
</script>

<section class="hero">
	<h1>The Hummingbird</h1>
	<p class="tagline">The medical humanities journal of Weill Cornell Medicine.</p>
	<p>
		<a href={resolve('/archive')}>Read past editions</a>
	</p>
</section>

<style>
	.hero {
		text-align: center;
		padding: 4rem 0;
	}
	h1 {
		font-size: clamp(2.5rem, 8vw, 5rem);
		font-style: italic;
		margin: 0;
	}
	.tagline {
		color: var(--ink-soft);
		font-size: 1.2rem;
	}
</style>
