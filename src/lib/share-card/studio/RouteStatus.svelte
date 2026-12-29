<script lang="ts">
	import Icon from '$lib/ui/Icon.svelte';
	import { hasRoute, privacyText, type CardData, type Privacy } from './model';
	let { data, privacy, named }: { data: CardData; privacy: Privacy; named: boolean } = $props();
	const text = $derived(privacyText(data, privacy));
</script>

<Icon name={!data.hasGps || privacy === 'off' ? 'hide' : 'shield'} size={17} />
{#if !named && privacy === 'cut' && hasRoute(data)}
	<span class="sr">{text}</span><span aria-hidden="true" title={text}>{data.cutMeters} m</span>
{:else}
	{text}
{/if}
