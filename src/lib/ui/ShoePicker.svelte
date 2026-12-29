<script lang="ts">
	import { store } from '$lib/state/runs.svelte';
	import Icon from './Icon.svelte';
	import ShoeForm from './ShoeForm.svelte';

	let { value, onpick, onadd }: { value: string; onpick: (id: string) => void; onadd?: () => void } = $props();
	let adding = $state(false);
	const shoes = $derived(store.shoes.filter((s) => !s.archived || s.id === value));
</script>

<div class="chips" role="group" aria-label="跑鞋">
	{#each shoes as s (s.id)}
		<button type="button" class="chip" aria-pressed={value === s.id} onclick={() => onpick(s.id)}>
			<Icon name={value === s.id ? 'check' : 'shoe'} size={18} stroke={2.2} />
			<span>{s.name}</span>
		</button>
	{/each}
	{#if shoes.length}
		<button type="button" class="chip" aria-pressed={value === ''} onclick={() => onpick('')}>
			<Icon name={value === '' ? 'check' : 'none'} size={18} stroke={2.2} />
			沒有
		</button>
	{:else}
		<button type="button" class="chip add" onclick={onadd ?? (() => (adding = true))}><Icon name="plus" size={18} stroke={2.4} />新增跑鞋</button>
	{/if}
</div>

{#if !onadd}<ShoeForm bind:open={adding} onsaved={onpick} />{/if}

<style>
	.chip { gap: 6px; padding: 7px 12px; overflow-wrap: anywhere; text-align: left; font-weight: 700; }
	.chip :global(svg) { flex: none; }
	.chip.add { padding-inline: 0; background: none; color: var(--accent-text); }
</style>
