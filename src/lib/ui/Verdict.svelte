<script lang="ts">
	import type { Verdict } from '$lib/domain/insight';
	import Icon from './Icon.svelte';
	import { say } from './toast.svelte';

	/** 跟平常比：trophy 最快、flag 最遠、箭頭是快或慢幾秒。點一下看說明。 */
	let { verdict }: { verdict: Verdict } = $props();
	const icon = $derived(({ far: 'flag', fast: 'trophy', faster: 'up', slower: 'down', same: 'same', none: 'same' } as const)[verdict.kind]);
</script>

{#if verdict.kind !== 'none'}
	<button class:good={verdict.kind !== 'slower' && verdict.kind !== 'same'} aria-label={verdict.text} onclick={() => say(verdict.text)}>
		<Icon name={icon} size={17} stroke={2.3} />
		{#if verdict.kind === 'faster' || verdict.kind === 'slower'}
			<span>比平常{verdict.kind === 'faster' ? '快' : '慢'} <b>{verdict.seconds} 秒/km</b></span>
		{:else}
			{{ far: '最遠', fast: '最快', same: '跟平常差不多' }[verdict.kind]}
		{/if}
	</button>
{/if}

<style>
	button {
		display: inline-flex; align-items: center; gap: 4px; min-width: 44px; justify-content: center;
		font-size: 0.8125rem; font-weight: 600; padding: 0 8px; border-radius: 22px; color: var(--muted);
	}
	.good { color: var(--accent-text); }
	b { font-weight: 800; white-space: nowrap; }
	@media (max-width: 359px) { button { padding: 0; } }
</style>
