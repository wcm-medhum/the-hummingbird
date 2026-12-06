<script lang="ts">
	import { onNavigate } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import '@fontsource/cormorant-garamond/300.css';
	import '@fontsource/cormorant-garamond/300-italic.css';
	import '@fontsource/cormorant-garamond/400.css';
	import '@fontsource/cormorant-garamond/400-italic.css';
	import '@fontsource/eb-garamond/400.css';
	import '@fontsource/eb-garamond/400-italic.css';
	import '@fontsource/syncopate/400.css';
	import { faInstagram } from '@fortawesome/free-brands-svg-icons';
	import { INSTAGRAM_URL } from '#lib/site.ts';
	import '../app.css';

	let { children } = $props();

	// The home page opens on a full-screen ink wash, so its header floats over the ink
	// (in coral) and the page lays out its own sections edge to edge.
	const home = $derived(page.route.id === '/');
	// An edition opens in a full-window reader, which has no site header or footer.
	const reader = $derived(page.route.id === '/archive/[slug]' && !page.error);

	// A quick fade out and in when moving between pages (the animation itself is in app.css).
	// Browsers without view transitions just switch instantly, as before.
	onNavigate((navigation) => {
		if (!document.startViewTransition) return;
		return new Promise((done) => {
			document.startViewTransition(async () => {
				done();
				await navigation.complete;
			});
		});
	});

	// Font Awesome's Instagram icon (fa-instagram), used as a drawing rather than their font
	const [igWidth, igHeight, , , igPath] = faInstagram.icon;

	const links = [
		{ href: '/archive', label: 'Archive' },
		{ href: '/about', label: 'About' }
	] as const;
</script>

<svelte:head>
	<title>The Hummingbird</title>
</svelte:head>

{#if !reader}
<header class:home>
	<!-- On the home page the wordmark is invisible (the big title is right there) but still
	     takes up its space, so the links sit in exactly the same spot on every page. -->
	<a class="wordmark" href={resolve('/')}>The Hummingbird</a>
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
{/if}

<main class:home class:reader>
	{@render children()}
</main>

{#if !reader}
<footer>
	<span class="left">
		<a class="name" href={resolve('/')}>The Hummingbird</a>
		<a class="social" href={INSTAGRAM_URL} target="_blank" rel="noopener" aria-label="Instagram" title="Instagram">
			<svg viewBox="0 0 {igWidth} {igHeight}" aria-hidden="true"><path fill="currentColor" d={igPath as string} /></svg>
		</a>
	</span>
	<span>Weill Cornell Medicine</span>
</footer>
{/if}

<style>
	header {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 1rem;
		padding: 1.5rem clamp(1.5rem, 7vw, 8rem);
	}
	header:not(.home) {
		/* Lets the page fade (in app.css) leave this header in place. It's set here, not in
		   app.css, so it applies to this header only: if a page's own <header> shared the
		   name, the browser would cancel the fade. */
		view-transition-name: header;
	}
	header.home {
		/* Sits on top of the opening ink and scrolls away with the page */
		position: absolute;
		top: 0;
		left: 0;
		right: 0;
		z-index: 9;
		color: var(--coral);
	}
	header.home .wordmark {
		visibility: hidden;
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

	/* Phones: tighten the header so the wordmark and links share one line */
	@media (max-width: 480px) {
		header {
			flex-wrap: nowrap;
			gap: 0.75rem;
			padding-inline: 1rem;
		}
		.wordmark {
			font-size: 1.2rem;
			white-space: nowrap;
		}
		nav {
			gap: 0.8rem;
		}
		nav a {
			font-size: 0.58rem;
			letter-spacing: 0.14em;
		}
	}

	main {
		max-width: 52rem;
		margin: 0 auto;
		padding: 3rem clamp(1rem, 5vw, 4rem) 6rem;
		width: 100%;
		flex: 1; /* takes up any spare height, pushing the footer down */
	}
	main.home,
	main.reader {
		max-width: none;
		margin: 0;
		padding: 0;
	}

	footer {
		position: relative;
		z-index: 1;
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 1rem;
		flex-wrap: wrap;
		padding: 1.6rem clamp(1.5rem, 7vw, 8rem);
		background: var(--ink);
		color: rgb(243 238 227 / 0.7);
		font-size: 0.9rem;
	}
	footer .left {
		display: flex;
		align-items: center;
		gap: 1.1rem;
	}
	footer .social {
		display: flex;
		color: var(--paper);
		transition: color 0.2s ease;
	}
	footer .social:hover,
	footer .social:focus-visible {
		color: var(--coral);
	}
	footer .social svg {
		height: 1.25rem;
	}
	footer .name {
		font-family: var(--font-display);
		font-style: italic;
		font-size: 1.15rem;
		color: var(--paper);
		text-decoration: none;
	}
</style>
