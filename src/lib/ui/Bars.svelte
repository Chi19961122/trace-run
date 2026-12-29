<script lang="ts">
	import { mileageLevel } from '$lib/domain/insight';

	type Bar = { value: number; label: string; name?: string; off?: boolean };
	let { items, selected, height, onpick }: {
		items: Bar[]; selected: number; height: number; onpick?: (i: number) => void
	} = $props();
	const top = $derived(Math.max(...items.map((x) => x.value), 1));
</script>

{#snippet bar(x: Bar)}
	<i class:empty={!x.value} style:height={`${height}px`}>
		<b style:height={x.value ? `max(5px, ${((x.value / top) * 100).toFixed(1)}%)` : '3px'}
			style:background={!onpick && x.value ? `var(--column-${mileageLevel(x.value)})` : undefined}>
			{#if !onpick && x.value}<em>{(x.value / 1000).toFixed(1)}</em>{/if}
		</b>
	</i>
	<span>{x.label}</span>
{/snippet}

<div class="bars" style:grid-template-columns={`repeat(${items.length}, minmax(0, 1fr))`}>
	{#each items as x, i (i)}
		{#if onpick}
			<button type="button" class:on={i === selected} aria-pressed={i === selected} aria-label={x.name} disabled={x.off} onclick={() => onpick(i)}>{@render bar(x)}</button>
		{:else}
			<div class:on={i === selected} aria-hidden="true">{@render bar(x)}</div>
		{/if}
	{/each}
</div>

<style>
	.bars { display: grid; }
	.bars > * { display: grid; justify-items: center; gap: 6px; min-width: 0; padding: 0; container-type: inline-size; }
	i { display: grid; align-items: end; width: min(50%, 13px); }
	b { position: relative; border-radius: 3px 3px 1px 1px; background: var(--bar); }
	span { color: var(--muted); font-size: clamp(12px, 0.8125rem, 60cqi); font-weight: 550; line-height: 1.3; }
	.on span { color: var(--ink); font-weight: 800; }
	button { border-radius: 4px; }
	button:disabled { opacity: 0.55; }
	button.on span { color: var(--accent-text); }
	button.on i:not(.empty) b { background: var(--accent); }
	.bars > div { padding-top: 22px; }
	.bars > div i { width: min(50%, 22px); }
	.bars > div span { font-size: clamp(12px, 0.75rem, 36cqi); }
	em { position: absolute; bottom: calc(100% + 5px); left: 50%; transform: translateX(-50%); font-size: clamp(12px, 0.8125rem, 32cqi); font-style: normal; font-weight: 700; line-height: 1.25; letter-spacing: -0.035em; }
</style>
