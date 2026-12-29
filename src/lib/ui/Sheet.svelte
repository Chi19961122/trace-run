<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';

	let { open = $bindable(false), title, quiet = false, children }: { quiet?: boolean; open?: boolean; title: string; children: Snippet } = $props();
	const id = $props.id();
	let el = $state<HTMLDialogElement>();
	$effect(() => {
		if (open && !el?.open) el?.showModal();
		else if (!open && el?.open) el.close();
	});
</script>

<dialog bind:this={el} aria-labelledby={id} onclose={() => (open = false)} onclick={(e) => { if (e.target === el) open = false; }}>
	<div class="body">
		<header><h2 class:sr={quiet} {id}>{title}</h2><button type="button" aria-label="關閉" onclick={() => (open = false)}><Icon name="close" size={20} /></button></header>
		{#if open}{@render children()}{/if}
	</div>
</dialog>

<style>
	dialog { width: min(100%, 30rem); max-width: none; max-height: 92dvh; margin: auto auto 0; padding: 0; overflow: auto; overscroll-behavior: contain; border: 0; border-radius: 18px 18px 0 0; background: var(--surface); color: var(--ink); transform: translateY(100%); transition: transform 260ms var(--ease), overlay 260ms allow-discrete, display 260ms allow-discrete; }
	dialog[open] { transform: none; }
	@starting-style { dialog[open] { transform: translateY(100%); } }
	dialog::backdrop { background: rgb(28 34 51 / 0); transition: background-color 260ms ease, overlay 260ms allow-discrete, display 260ms allow-discrete; }
	dialog[open]::backdrop { background: rgb(28 34 51 / 0.42); }
	@starting-style { dialog[open]::backdrop { background: rgb(28 34 51 / 0); } }
	.body { padding: 16px var(--gutter) calc(20px + env(safe-area-inset-bottom)); }
	header { display: flex; align-items: center; justify-content: end; margin: -4px 0 4px; }
	h2 { margin-right: auto; font-size: 1.125rem; font-weight: 750; }
	header button { flex: none; display: grid; place-items: center; width: 44px; margin-right: -8px; border-radius: 22px; color: var(--muted); }
	@media (min-width: 640px) { dialog { margin-bottom: 24px; border-radius: 18px; } }
</style>
