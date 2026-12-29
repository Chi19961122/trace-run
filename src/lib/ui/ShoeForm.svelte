<script lang="ts">
	import { localDate } from '$lib/domain/stats';
	import { reload, store } from '$lib/state/runs.svelte';
	import { addShoe } from '$lib/storage/db';
	import Icon from './Icon.svelte';
	import Sheet from './Sheet.svelte';

	let { open = $bindable(false), onsaved }: { open?: boolean; onsaved?: (id: string) => void } = $props();
	let name = $state(''), used = $state<number>(), since = $state(localDate());
	let error = $state(''), saving = $state(false);
	const negative = $derived((used ?? 0) < 0);

	$effect(() => { if (!open) error = ''; });

	async function add(event: SubmitEvent) {
		event.preventDefault();
		if (saving) return;
		if (!name.trim()) { error = '請填鞋名'; return; }
		if (negative) { error = '已有里程不能是負數'; return; }
		saving = true;
		try {
			await addShoe(name.trim(), Math.round((used ?? 0) * 1000), since || localDate());
			await reload();
			const shoe = store.shoes.find((s) => s.isDefault && !s.archived);
			name = ''; used = undefined; since = localDate(); open = false;
			if (shoe) onsaved?.(shoe.id);
		} catch { error = '沒有存進去，請再試一次'; }
		finally { saving = false; }
	}
</script>

<Sheet bind:open title="新增跑鞋">
	<form onsubmit={add} novalidate>
		<label class="field">鞋名<input aria-label="鞋名" bind:value={name} maxlength="40" aria-invalid={!!error && !name.trim()} /></label>
		<label class="field">已有里程（km）<input aria-label="已有里程，已經跑了幾公里" type="number" inputmode="decimal" min="0" step="any" bind:value={used} placeholder="0" aria-invalid={negative} /></label>
		<label class="field">開始日期<input aria-label="開始日期，從哪天開始自動計算" type="date" bind:value={since} /></label>
		{#if error}<p class="warning" role="alert">{error}</p>{/if}
		<button class="btn primary" aria-label="換上這雙" disabled={saving}><Icon name="check" size={22} stroke={2.6} />換上這雙</button>
	</form>
</Sheet>

<style>
	form { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
	.field { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; color: var(--muted); font-size: 0.9375rem; font-weight: 700; }
	.field input { color: var(--ink); }
	.warning { color: var(--danger-text); }
	form .btn { margin-top: 6px; }
</style>
