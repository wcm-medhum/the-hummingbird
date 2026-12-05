<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import '@fontsource/cormorant-garamond/300.css';
	import '@fontsource/cormorant-garamond/300-italic.css';
	import '@fontsource/cormorant-garamond/400.css';
	import '@fontsource/cormorant-garamond/400-italic.css';
	import '@fontsource/eb-garamond/400.css';
	import '@fontsource/eb-garamond/400-italic.css';
	import '@fontsource/syncopate/400.css';
	import '../app.css';

	let { children } = $props();

	// The home page opens on a full-screen ink wash, so its header floats over the ink
	// (in coral) and the page lays out its own sections edge to edge.
	const home = $derived(page.route.id === '/');

	const links = [
		{ href: '/archive', label: 'Archive' },
		{ href: '/about', label: 'About' }
	] as const;
</script>

<svelte:head>
	<title>The Hummingbird</title>
</svelte:head>

<header class:home>
	{#if !home}
		<a class="wordmark" href={resolve('/')}>The Hummingbird</a>
	{/if}
	<nav>
		{#each links as link (link.href)}
			<a
				href={resolve(link.href)}
				aria-current={page.url.pathname.startsWith(resolve(link.href)) ? 'page' : undefined}
			>
				{link.label}
			</a>
		{/each}
	</nav>
</header>

<main class:home>
	{@render children()}
</main>

<footer>
	<a class="name" href={resolve('/')}>The Hummingbird</a>
	<span>Weill Cornell Medicine</span>
</footer>

<style>
	header {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 1rem;
		padding: 1.5rem clamp(1.5rem, 7vw, 8rem);
	}
	header.home {
		/* Sits on top of the opening ink and scrolls away with the page */
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		z-index: 9;
		justify-content: flex-end;
		color: var(--coral);
	}
	.wordmark {
		font-family: var(--font-display);
		font-size: 1.5rem;
		font-style: italic;
		text-decoration: none;
	}
	nav {
		display: flex;
		gap: 2rem;
	}
	nav a {
		font-family: var(--font-label);
		font-size: 0.66rem;
		letter-spacing: 0.22em;
		text-transform: uppercase;
		text-decoration: none;
	}
	nav a:hover,
	nav a[aria-current='page'] {
		text-decoration: underline;
		text-underline-offset: 0.5em;
	}

	main {
		max-width: 52rem;
		margin: 0 auto;
		padding: 3rem clamp(1rem, 5vw, 4rem) 6rem;
		min-height: 70vh;
	}
	main.home {
		max-width: none;
		margin: 0;
		padding: 0;
	}

	footer {
		position: relative;
		z-index: 1;
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 1rem;
		flex-wrap: wrap;
		padding: 1.6rem clamp(1.5rem, 7vw, 8rem);
		background: var(--ink);
		color: rgb(243 238 227 / 0.7);
		font-size: 0.9rem;
	}
	footer .name {
		font-family: var(--font-display);
		font-style: italic;
		font-size: 1.15rem;
		color: var(--paper);
		text-decoration: none;
	}
</style>
