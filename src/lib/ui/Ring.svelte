<script lang="ts">
	import type { Snippet } from 'svelte';
	let { part, size, thick, children }: { part: number; size: number; thick: number; children?: Snippet } = $props();
	const r = $derived((size - thick) / 2), full = $derived(2 * Math.PI * r);
</script>

<div style:width={`${size}px`} style:height={`${size}px`}>
	<svg width={size} height={size} aria-hidden="true"><circle cx={size / 2} cy={size / 2} {r} stroke="var(--surface-raised)" stroke-width={thick} />{#if part > 0}<circle class="v" cx={size / 2} cy={size / 2} {r} stroke="var(--accent)" stroke-width={thick} stroke-linecap="round" stroke-dasharray={`${full * Math.min(1, part)} ${full}`} />{/if}</svg>
	<div class="in">{@render children?.()}</div>
</div>

<style>
	div { position: relative; flex: none; } svg { fill: none; transform: rotate(-90deg); } .in { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; text-align: center; }
	.v { transition: stroke-dasharray 700ms var(--ease); }
</style>
