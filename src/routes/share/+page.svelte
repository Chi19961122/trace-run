<script lang="ts">
	import { page } from '$app/state';
	import { afterNavigate } from '$app/navigation';
	import { demoRun } from '$lib/domain/demo-run';
	import { draft } from '$lib/state/public-draft.svelte';
	import { findRun, store } from '$lib/state/runs.svelte';
	import { safeBackPath } from '$lib/share-card/studio/model';
	import ShareSheet from '$lib/ui/ShareSheet.svelte';

	const id = $derived(page.url.searchParams.get('log')?.trim() || null);
	const demo = $derived(id === 'demo' ? demoRun() : undefined);
	const manual = $derived(id && draft.active?.id === id ? draft.active : undefined);
	const run = $derived(demo?.run ?? manual ?? findRun(id));
	const back = $derived(safeBackPath(page.url.searchParams.get('from'), id));
	let canGoBack = $state(false);
	afterNavigate(({ from }) => {
		canGoBack = (from?.route.id === '/' && back === '/') ||
			(from?.route.id === '/run' && from.url.searchParams.get('id') === id);
	});
</script>

<svelte:head><title>分享卡 | TRACE</title></svelte:head>

{#if run}
	{#key run.id}
		<ShareSheet {run} {back} {canGoBack} demoShape={demo?.shape} />
	{/key}
{:else if !store.ready}
	<main class="empty" role="status">讀取紀錄中…</main>
{:else}
	<main class="empty">
		<h1>找不到這筆紀錄</h1>
		<a class="btn" href="/">回到首頁</a>
	</main>
{/if}

<style>
	.empty {
		display: grid;
		justify-items: center;
		align-content: center;
		gap: 1.25rem;
		min-height: 85dvh;
	}
</style>
