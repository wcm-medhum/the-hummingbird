<script lang="ts">
	import { asset, resolve } from '$app/paths';
	import { roman } from '#lib/editions.ts';
	import Flipbook from '#lib/Flipbook.svelte';

	let { data } = $props();
	const edition = $derived(data.edition);
	const name = $derived(`${edition.journal} · Volume ${roman(edition.volume)}`);
</script>

<svelte:head>
	<title>{name} · The Hummingbird</title>
</svelte:head>

<div class="wide">
	<header>
		<a class="back" href={resolve('/archive')}>← Archive</a>
		<h1><em>{edition.journal}</em> · Volume {roman(edition.volume)}</h1>
		<p class="meta">
			{edition.date ?? edition.year}{#if edition.title}&ensp;·&ensp;{edition.title}{/if}
			&ensp;·&ensp;<a href={asset(edition.pdf)} download>Download PDF</a>
		</p>
	</header>

	{#key edition.slug}
		<Flipbook {edition} />
	{/key}
</div>

<style>
	/* Let the book use more of the screen than the normal text column */
	.wide {
		width: min(96vw, 80rem);
		margin-left: calc(50% - min(48vw, 40rem));
	}
	header {
		text-align: center;
		margin-bottom: 2rem;
	}
	.back {
		font-size: 0.95rem;
		color: var(--ink-soft);
		text-decoration: none;
	}
	h1 {
		margin: 0.5rem 0 0.25rem;
	}
	.meta {
		margin: 0;
		color: var(--ink-soft);
	}
</style>
