<script lang="ts">
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { roman } from '#lib/editions.ts';
	import Flipbook from '#lib/Flipbook.svelte';

	let { data } = $props();
	const edition = $derived(data.edition);
	const name = $derived(`${edition.journal} · Volume ${roman(edition.volume)}`);

	// Closing the reader goes back to wherever you opened it from (the archive or the home
	// page). If you arrived straight from a shared link there's nothing to go back to, so
	// it goes to the archive instead.
	let cameFromSite = false;
	afterNavigate((navigation) => {
		cameFromSite = navigation.from !== null;
	});
	function close(event?: Event) {
		if (cameFromSite) {
			event?.preventDefault();
			history.back();
		} else if (!event) goto(resolve('/archive'));
		// (a click with nowhere to go back to just follows the close button's own link)
	}
</script>

<svelte:head>
	<title>{name} · The Hummingbird</title>
</svelte:head>

{#key edition.slug}
	<Flipbook {edition} closeHref={resolve('/archive')} onclose={close} />
{/key}
