<script lang="ts">
	import { localDate } from '$lib/domain/stats';
	import type { PerceivedEffort, Run, WeatherCondition, WorkoutType } from '$lib/domain/types';
	import { formatClock } from '$lib/share-card/horizon-card';
	import { reload, store } from '$lib/state/runs.svelte';
	import { db } from '$lib/storage/db';
	import Icon, { type IconName } from './Icon.svelte';
	import ShoeForm from './ShoeForm.svelte';
	import ShoePicker from './ShoePicker.svelte';
	import { say } from './toast.svelte';

	let { run, onclose, ondelete, onsaved }: {
		run?: Run; onclose: () => void; ondelete?: () => void; onsaved?: (date: string) => void;
	} = $props();
	let addingShoe = $state(false), saving = $state(false);
	const types: Array<[WorkoutType, string]> = [['easy', '輕鬆跑'], ['recovery', '恢復跑'], ['long', '長跑'], ['tempo', '節奏跑'], ['interval', '間歇跑'], ['race', '比賽']];
	const efforts: Array<[PerceivedEffort, string, IconName]> = [['easy', '輕鬆', 'easy'], ['normal', '剛好', 'normal'], ['hard', '吃力', 'hard']];
	const weathers: Array<[WeatherCondition, string, IconName]> = [['sunny', '晴', 'sun'], ['cloudy', '多雲', 'cloud'], ['rainy', '雨', 'rain'], ['windy', '有風', 'wind'], ['indoor', '室內', 'indoor']];

	// svelte-ignore state_referenced_locally
	const old = run, s = old?.durationSeconds ?? 0;
	let form = $state({
		date: old?.date ?? localDate(), km: old ? old.distanceMeters / 1000 : undefined,
		h: Math.floor(s / 3600) || undefined, min: old ? Math.floor(s / 60) % 60 : undefined, sec: old ? s % 60 : undefined,
		type: old?.workoutType ?? ('' as WorkoutType | ''), effort: old?.perceivedEffort ?? ('' as PerceivedEffort | ''), shoe: old ? (old.shoeId ?? '') : (store.shoes.find((x) => x.isDefault)?.id ?? ''),
		weather: old?.weather ?? ('' as WeatherCondition | ''), temp: old?.temperatureC, notes: old?.notes ?? ''
	});
	let error = $state(''), more = $state(Boolean(old?.workoutType || old?.perceivedEffort || old?.weather || old?.temperatureC !== undefined || old?.notes));
	const meters = $derived(Math.round((form.km ?? 0) * 1000));
	const seconds = $derived((form.h ?? 0) * 3600 + (form.min ?? 0) * 60 + (form.sec ?? 0));
	const timeError = $derived.by(() => {
		if ([form.h, form.min, form.sec].some((n) => n != null && (!Number.isInteger(n) || n < 0))) return '時間請填 0 以上的整數';
		if ((form.sec ?? 0) > 59) return '秒數請填 0 到 59';
		return '';
	});

	async function save(event: SubmitEvent) {
		event.preventDefault();
		if (saving) return;
		if (timeError) { error = timeError; return; }
		if (!(meters > 0 && seconds > 0)) { error = '請填距離和時間'; return; }
		if (!form.date || form.date > localDate()) { error = '日期不能是未來'; return; }
		const next: Run = { id: old?.id ?? crypto.randomUUID(), source: 'manual', date: form.date, distanceMeters: meters, durationSeconds: seconds };
		if (form.type) next.workoutType = form.type;
		if (form.effort) next.perceivedEffort = form.effort;
		if (form.shoe) next.shoeId = form.shoe;
		if (form.weather) next.weather = form.weather;
		if (form.temp != null) next.temperatureC = Math.round(form.temp);
		if (form.notes.trim()) next.notes = form.notes.trim();
		saving = true;
		try {
			await db.manualRuns.put(next);
			await reload();
			onsaved?.(next.date);
			onclose();
			if (!old) say(`${(meters / 1000).toFixed(1)} km ✓`);
		} catch { error = '沒有存進去，請再試一次'; }
		finally { saving = false; }
	}

	async function remove() {
		if (!old) return;
		const kept = $state.snapshot(old);
		try {
			await db.manualRuns.delete(old.id); onclose(); ondelete?.(); await reload();
			say('已刪除', { label: '復原', run: async () => { await db.manualRuns.put(kept); await reload(); } });
		} catch { error = '沒有刪掉，請再試一次'; }
	}
</script>

<form onsubmit={save} novalidate>
	<label class="km">
		<span>距離</span>
		<input class="figure" aria-label="距離（公里）" type="number" inputmode="decimal" step="0.01" min="0" placeholder="0.0" bind:value={form.km} />
		<b>km</b>
	</label>
	<div class="group" role="group" aria-label="時間">
		<div class="timing">
			<span>時間</span>
			<span class="pace">平均配速 <output aria-label="每公里">{!timeError && meters > 0 && seconds > 0 ? formatClock(seconds / (meters / 1000)) : '—'}</output> /km</span>
		</div>
		<div class="clock">
			<label><input type="number" inputmode="numeric" min="0" placeholder="00" bind:value={form.h} />時</label>
			<label><input type="number" inputmode="numeric" min="0" placeholder="00" bind:value={form.min} />分</label>
			<label><input type="number" inputmode="numeric" min="0" max="59" placeholder="00" bind:value={form.sec} />秒</label>
		</div>
	</div>
	<label class="field">日期<input type="date" bind:value={form.date} max={localDate()} /></label>
	<div class="group">
		<span>跑鞋（選填）</span>
		<ShoePicker value={form.shoe} onadd={() => (addingShoe = true)} onpick={(id) => (form.shoe = id)} />
	</div>
	<button type="button" class="more" aria-expanded={more} aria-label="更多選項，類型、感受、天氣或備註" onclick={() => (more = !more)}>
		更多選項<Icon name={more ? 'shut' : 'open'} size={20} />
	</button>
	{#if more}
		<div class="group" role="group" aria-label="類型">
			<span>類型</span>
			<div class="choices">
				{#each types as [v, l] (v)}
					<button type="button" class="chip" aria-pressed={form.type === v} onclick={() => (form.type = form.type === v ? '' : v)}>{l}</button>
				{/each}
			</div>
		</div>
		<div class="group" role="group" aria-label="感受">
			<span>感受</span>
			<div class="choices">
				{#each efforts as [v, l, icon] (v)}
					<button type="button" class="chip" aria-pressed={form.effort === v} onclick={() => (form.effort = form.effort === v ? '' : v)}><Icon name={icon} size={20} />{l}</button>
				{/each}
			</div>
		</div>
		<div class="group" role="group" aria-label="天氣">
			<span>天氣</span>
			<div class="choices weather">
				{#each weathers as [v, l, icon] (v)}
					<button type="button" class="chip" aria-label={l} aria-pressed={form.weather === v} onclick={() => (form.weather = form.weather === v ? '' : v)}>
						<Icon name={icon} size={20} />{#if form.weather === v}{l}{/if}
					</button>
				{/each}
				<label class="temp"><input aria-label="溫度" type="number" inputmode="numeric" min="-20" max="45" placeholder="–" bind:value={form.temp} />°C</label>
			</div>
		</div>
		<label class="field">備註<input bind:value={form.notes} maxlength="200" /></label>
	{/if}
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	<small class="muted">儲存後只留在這個瀏覽器。</small>
	<div class="actions">
		{#if old}<button type="button" class="btn delete" aria-label="刪除" disabled={saving} onclick={remove}><Icon name="trash" /></button>{/if}
		<button class="btn primary" aria-label="儲存" disabled={saving}><Icon name="check" size={22} stroke={2.6} />儲存</button>
	</div>
</form>

<!-- 新增跑鞋和跑步紀錄分開送出。 -->
<ShoeForm bind:open={addingShoe} onsaved={(id) => (form.shoe = id)} />

<style>
	form, .group, .field { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
	form { container-type: inline-size; gap: 14px; }
	.group, .km, .field { color: var(--muted); font-size: 0.9375rem; font-weight: 700; }
	input { color: var(--ink); }
	input::placeholder { color: var(--muted); opacity: 1; }
	.km { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: baseline; gap: 8px; }
	.km input {
		width: 100%; min-width: 0; min-height: 48px; padding: 0; border: 0; background: none;
		font-size: min(3.375rem, calc((100cqi - 5rem - 16px) / 4.5)) !important; line-height: 1.2; text-align: right;
	}
	.km b { font-size: 1.125rem; }
	.km:focus-within { box-shadow: inset 0 -2px var(--accent); }
	.km input:focus-visible, .clock input:focus-visible, .temp input:focus-visible { outline: none; }
	.timing { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px; }
	.pace { margin-left: auto; font-size: 0.875rem; }
	output { margin-left: 4px; color: var(--ink); font-size: 1.0625rem; font-weight: 800; }
	.clock, .choices { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }
	.clock, .temp { border-radius: 9px; background: var(--surface-raised); }
	.clock label, .temp { display: flex; align-items: center; gap: 4px; padding-inline: 8px; border-radius: 9px; }
	.clock input, .temp input { flex: 1; width: 100%; min-width: 44px; min-height: 48px; padding: 0; border: 0; background: none; text-align: center; }
	.clock input { font-size: min(1.3125rem, 9cqi) !important; }
	.clock label:focus-within, .temp:focus-within { box-shadow: inset 0 0 0 2px var(--accent); background: var(--surface); }
	.more { display: flex; align-items: center; justify-content: space-between; color: var(--ink); font-weight: 700; }
	.choices { gap: 8px; }
	.choices .chip { justify-content: center; gap: 5px; padding: 6px 4px; }
	.weather .chip { min-height: 48px; }
	.temp { padding-inline: 5px; font-size: 0.875rem; }
	.actions { display: flex; gap: 10px; }
	.actions .primary { flex: 1; }
	.delete { width: 54px; padding: 0; }
	.delete, .error { color: var(--danger-text); }
</style>
