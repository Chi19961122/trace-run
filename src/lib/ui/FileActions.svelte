<script lang="ts">
	import { goto } from '$app/navigation';
	import type { Run } from '$lib/domain/types';
	import { reload, savePreview, store } from '$lib/state/runs.svelte';
	import { removeFile, saveFile } from '$lib/storage/db';
	import Icon from './Icon.svelte';
	import { say } from './toast.svelte';

	let { run, detail = false }: { run: Run; detail?: boolean } = $props();
	let busy = $state(false);
	const previewing = $derived(store.preview?.run.id === run.id);

	async function save() {
		if (busy || !previewing) return;
		busy = true;
		const id = run.id;
		try {
			await savePreview();
			if (!detail && store.runs[0]?.id !== id) await goto('/run?id=' + id);
			say('已存到這個瀏覽器');
		} catch (e) {
			if (e instanceof Error && e.name === 'ConstraintError') say('已有相同時間和距離的紀錄，這次未儲存');
			else say('無法儲存，請檢查瀏覽器設定或剩餘空間');
		} finally { busy = false; }
	}

	async function close() {
		store.preview = undefined;
		if (detail) await goto('/', { replaceState: true });
	}

	async function remove() {
		if (busy || previewing) return;
		busy = true;
		try {
			const removed = await removeFile(run.id);
			await reload();
			await goto('/', { replaceState: true });
			say('已從這個瀏覽器移除', {
				label: '復原',
				run: async () => {
					try { await saveFile(removed.run, removed.shape); await reload(); }
					catch { say('無法復原，請重新匯入'); }
				}
			});
		} catch { say('沒有刪掉，請再試一次'); }
		finally { busy = false; }
	}
</script>

{#if previewing}
	<section class="box" aria-label="這一趟的預覽">
		<div>
			<b>尚未儲存</b>
			<button class="icon" aria-label="關閉預覽" disabled={busy} onclick={close}><Icon name="close" size={20} /></button>
		</div>
		<div class="options">
			<button class="btn" disabled={busy} onclick={save}>存到此瀏覽器</button>
			<a class="btn primary" href={'/share?log=' + run.id + '&from=' + encodeURIComponent(detail ? '/run?id=' + run.id : '/')}>
				<Icon name="share" size={20} stroke={2.3} />分享
			</a>
		</div>
		<small>儲存後，共用瀏覽器的人也能查看。</small>
	</section>
{:else if detail}
	<section class="box" aria-label="已存到此瀏覽器">
		<div>
			<b><Icon name="check" size={18} />已存到此瀏覽器</b>
			<button class="icon delete" aria-label="從此瀏覽器移除這一趟" disabled={busy} onclick={remove}><Icon name="trash" size={20} /></button>
		</div>
		<p>換裝置不會同步，清除網站資料會移除紀錄。</p>
	</section>
{/if}

<style>
	section { padding: 12px 18px 18px; }
	div, b { display: flex; align-items: center; gap: 8px; }
	div { justify-content: space-between; }
	.icon { margin-right: -10px; }
	p, small { display: block; color: var(--muted); font-size: 0.875rem; line-height: 1.6; }
	.options { margin-block: 16px 12px; flex-wrap: wrap; }
	.btn { flex: 1; padding: 0 12px; }
	small { font-size: 0.8125rem; }
	.delete { color: var(--danger-text); }
</style>
