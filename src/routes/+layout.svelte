<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import '../app.css';

	let { children } = $props();

	const links = [
		{ href: '/', label: 'Home' },
		{ href: '/archive', label: 'Archive' },
		{ href: '/about', label: 'About' }
	] as const;
</script>

<svelte:head>
	<title>The Hummingbird</title>
</svelte:head>

<header>
	<a class="wordmark" href={resolve('/')}>The Hummingbird</a>
	<nav>
		{#each links as link (link.href)}
			<a href={resolve(link.href)} aria-current={page.url.pathname === resolve(link.href) ? 'page' : undefined}>
				{link.label}
			</a>
		{/each}
	</nav>
</header>

<main>
	{@render children()}
</main>

<footer>
	<p>A student-run medical humanities journal · Weill Cornell Medicine</p>
</footer>

<style>
	header {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		flex-wrap: wrap;
		gap: 1rem;
		padding: 1.5rem clamp(1rem, 5vw, 4rem);
		border-bottom: 1px solid var(--ink-faint);
	}
	.wordmark {
		font-size: 1.5rem;
		font-style: italic;
		text-decoration: none;
	}
	nav {
		display: flex;
		gap: 1.5rem;
	}
	nav a {
		text-decoration: none;
	}
	nav a[aria-current='page'] {
		text-decoration: underline;
		text-underline-offset: 0.3em;
	}
	main {
		max-width: 52rem;
		margin: 0 auto;
		padding: 3rem clamp(1rem, 5vw, 4rem);
		min-height: 60vh;
	}
	footer {
		padding: 2rem;
		text-align: center;
		font-size: 0.9rem;
		color: var(--ink-soft);
		border-top: 1px solid var(--ink-faint);
	}
</style>
