<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';
	import { goBack } from './nav';

	let { title, quiet = false, back = '/', children }: { title: string; /** 只給螢幕閱讀器。 */ quiet?: boolean; back?: string; children?: Snippet } = $props();
</script>

<header class="wrap">
	<a class="press" href={back} aria-label="返回" onclick={(e) => goBack(e, back)}><Icon name="back" stroke={2.2} /></a>
	{#if quiet}<h1 class="sr">{title}</h1><span></span>{:else}<h1>{title}</h1>{/if}
	<div>{@render children?.()}</div>
</header>

<style>
	header { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; min-height: 56px; padding-top: env(safe-area-inset-top); padding-inline: 12px; } a { display: grid; place-items: center; width: 44px; height: 44px; }
	h1 { font-size: 1.0625rem; font-weight: 700; } div { justify-self: end; } div :global(button) { color: var(--ink); }
</style>
