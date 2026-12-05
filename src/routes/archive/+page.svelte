<script lang="ts">
	import { asset, resolve } from '$app/paths';
	import { editions, roman } from '#lib/editions.ts';
</script>

<svelte:head>
	<title>Archive · The Hummingbird</title>
</svelte:head>

<h1>Archive</h1>
<p class="intro">
	Past editions of The Hummingbird, which was published as <em>Ascensus</em> through 2023.
</p>

<ul class="grid">
	{#each editions as edition (edition.slug)}
		<li>
			<a href={resolve('/archive/[slug]', { slug: edition.slug })}>
				<img
					src={asset(edition.cover)}
					alt="Cover of {edition.journal} Volume {roman(edition.volume)}"
					width={edition.width}
					height={edition.height}
					loading="lazy"
				/>
				<span class="title"><em>{edition.journal}</em> · Vol. {roman(edition.volume)}</span>
				<span class="year">{edition.date ?? edition.year}</span>
			</a>
		</li>
	{/each}
</ul>

<style>
	.intro {
		color: var(--ink-soft);
	}
	.grid {
		list-style: none;
		padding: 0;
		margin: 2.5rem 0 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
		gap: 2.5rem 2rem;
	}
	a {
		display: flex;
		flex-direction: column;
		gap: 0.35rem;
		text-decoration: none;
	}
	img {
		width: 100%;
		height: auto;
		aspect-ratio: 2 / 3;
		object-fit: contain;
		object-position: bottom;
		margin-bottom: 0.5rem;
		transition: transform 0.2s ease;
	}
	a:hover img,
	a:focus-visible img {
		transform: translateY(-4px) rotate(-1deg);
	}
	img {
		filter: drop-shadow(0 6px 10px rgb(0 0 0 / 0.15));
	}
	.year {
		font-size: 0.9rem;
		color: var(--ink-soft);
	}
</style>
