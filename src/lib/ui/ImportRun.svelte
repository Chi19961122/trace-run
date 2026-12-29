<script lang="ts">
	import { importActivity, MAX_IMPORT_BYTES } from '$lib/domain/activity-import';
	import { store } from '$lib/state/runs.svelte';
	import Icon from './Icon.svelte';
	import { onDestroy } from 'svelte';
	import { say } from './toast.svelte';

	let { compact = false }: { compact?: boolean } = $props();
	let input: HTMLInputElement;
	let busy = $state(false);
	let disposed = false;
	onDestroy(() => { disposed = true; });

	async function openFile() {
		const file = input.files?.[0];
		input.value = '';
		if (!file || busy) return;
		busy = true;
		try {
			if (file.size > MAX_IMPORT_BYTES) throw new Error('請選擇 12 MB 以內的檔案');
			const buffer = await file.arrayBuffer();
			if (disposed) return;
			store.preview = importActivity(file.name, new Uint8Array(buffer));
			window.scrollTo(0, 0);
		} catch (e) {
			if (disposed) return;
			const error = e instanceof Error && e.name === 'Error' ? e.message : '讀不到檔案，請換一個再試';
			say(error);
		} finally {
			busy = false;
		}
	}
</script>

<input hidden type="file" accept=".fit,.gpx" aria-label="選擇 FIT 或 GPX 檔案" bind:this={input} onchange={openFile} />
{#if !compact}
	<button type="button" class="inline" aria-label="匯入跑步檔案" disabled={busy || !store.ready} onclick={() => input.click()}>
		{#if busy}<i class="spin"></i>{:else}<Icon name="save" size={19} stroke={2.1} />匯入 FIT／GPX{/if}
	</button>
{:else}
	<button class="import" aria-label="匯入跑步檔案" disabled={busy} onclick={() => input.click()}>
		{#if busy}<i class="spin"></i>{:else}<Icon name="save" size={20} stroke={2.2} /><span>匯入</span>{/if}
	</button>
{/if}

<style>
	.inline { display: inline-flex; align-items: center; justify-content: center; gap: 7px; font-size: 0.9375rem; font-weight: 650; }
	.import { display: inline-flex; align-items: center; gap: 4px; font-size: 0.875rem; font-weight: 700; }
	@media (max-width: 370px) {
		.import { min-width: 44px; justify-content: center; }
		.import span { display: none; }
	}
</style>
