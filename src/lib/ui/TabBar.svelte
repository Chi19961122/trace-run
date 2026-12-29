<script lang="ts">
	import { page } from '$app/state';
	import Icon from './Icon.svelte';

	let { latestId, onadd }: { latestId?: string; onadd?: () => void } = $props();
	const inRuns = $derived(page.route.id === '/runs');
</script>

<div class="bar">
	<nav aria-label="主要導覽">
		<a href="/" aria-label="首頁" aria-current={inRuns ? undefined : 'page'} class="home">
			<Icon name="home" size={28} />
		</a>
		{#if onadd}
			<button class="action" type="button" aria-label="新增手動紀錄" onclick={onadd}>
				<i><Icon name="plus" size={26} stroke={2.4} /></i>
			</button>
		{:else if latestId}
			<a class="action press" aria-label="分享這趟" title="開啟最近一趟的分享卡" href={`/share?log=${encodeURIComponent(latestId)}&from=/`}>
				<i><Icon name="share" size={25} stroke={2.2} /></i>
			</a>
		{/if}
		<a href="/runs" aria-label="紀錄" aria-current={inRuns ? 'page' : undefined}>
			{#if inRuns}
				<svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true" stroke-linecap="round">
					<rect x="3" y="5" width="18" height="16" rx="2.5" fill="var(--accent)" />
					<path d="M7.5 3v3M16.5 3v3" stroke="var(--accent)" stroke-width="2" />
					<path d="M4 9.3h16M8 13h.01M12 13h.01M16 13h.01M8 16.6h.01M12 16.6h.01" stroke="var(--surface)" stroke-width="1.8" />
				</svg>
			{:else}
				<Icon name="days" size={28} />
			{/if}
		</a>
	</nav>
</div>

<style>
	.bar {
		position: fixed; inset: auto 0 0; z-index: 10; view-transition-name: dock;
		background: var(--surface);
		box-shadow: 0 -4px 20px rgb(21 32 48 / 0.03);
	}
	nav {
		display: grid; grid-auto-flow: column; grid-auto-columns: 1fr;
		max-width: 34rem; margin: 0 auto env(safe-area-inset-bottom); padding: 0 12px;
	}
	a, button { display: grid; place-items: center; min-height: var(--nav-height); color: var(--muted); }
	.home[aria-current] :global(svg) { fill: var(--accent); stroke: var(--accent); }
	.action i {
		display: grid; place-items: center; width: 50px; height: 50px; border-radius: 50%;
		transform: translateY(-10px);
		background: var(--accent); color: white; box-shadow: 0 0 0 4px var(--surface);
	}
</style>
