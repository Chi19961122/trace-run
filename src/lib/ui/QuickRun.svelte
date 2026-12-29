<script lang="ts">
	import { goto } from '$app/navigation';
	import { localDate } from '$lib/domain/stats';
	import { blankRun, matches, readRun, type Fields } from '$lib/domain/quick-run';
	import type { Run } from '$lib/domain/types';
	import { formatClock } from '$lib/share-card/horizon-card';
	import { draft } from '$lib/state/public-draft.svelte';
	import { store } from '$lib/state/runs.svelte';
	import { db, newestFirst } from '$lib/storage/db';
	import Icon from './Icon.svelte';
	import ImportRun from './ImportRun.svelte';

	let today = $state(localDate());
	let remember = $state(false);
	let busy = $state(false), error = $state('');
	let badField = $state<keyof Fields>();
	let form: HTMLFormElement;
	const result = $derived(readRun(draft.fields, today));
	const saved = $derived(store.runs.find(r => r.id === draft.savedId));
	const alreadySaved = $derived(matches(saved, result));
	const date = $derived(draft.fields.date || today);
	const time = [['hours', '時'], ['minutes', '分'], ['seconds', '秒']] as const;
	const pace = $derived('meters' in result ? formatClock(result.seconds * 1000 / result.meters) : '—');

	function clearError() {
		error = '';
		badField = undefined;
	}
	function reset() {
		clearError();
		draft.fields = blankRun();
		draft.active = undefined;
		draft.savedId = '';
		remember = false;
		form.querySelector<HTMLInputElement>('[name=km]')?.focus();
	}
	async function create(event: SubmitEvent) {
		event.preventDefault();
		if (busy || !store.ready) return;
		today = localDate();
		const input = readRun(draft.fields, today);
		if ('error' in input) {
			error = input.error;
			badField = input.field;
			form.querySelector<HTMLInputElement>('[name=' + input.field + ']')?.focus();
			return;
		}
		busy = true;
		clearError();
		try {
			const run: Run = matches(saved, input) ? saved : {
				id: crypto.randomUUID(), source: 'manual', date: input.date,
				distanceMeters: input.meters, durationSeconds: input.seconds
			};
			if (remember && !alreadySaved) {
				const shoe = store.shoes.find(s => s.isDefault && !s.archived && s.startedAt <= run.date);
				if (shoe) run.shoeId = shoe.id;
				try {
					await db.manualRuns.add(run);
				} catch {
					error = '無法儲存，取消勾選仍可製作';
					return;
				}
				draft.savedId = run.id;
				store.runs = [run, ...store.runs].sort(newestFirst);
			}
			remember = false;
			draft.active = run.id === draft.savedId ? undefined : run;
			await goto('/share?log=' + run.id + '&from=/');
		} catch {
			error = '無法開啟圖卡，請再試一次';
		} finally {
			busy = false;
		}
	}
</script>

<svelte:document onvisibilitychange={() => { if (!document.hidden) today = localDate(); }} />

<section class="create" aria-label="製作跑步圖卡">
	<div class="heading">
		<h2>跑步圖卡<span>。</span></h2>
		<svg viewBox="0 0 400 110" preserveAspectRatio="none" aria-hidden="true" fill="none">
			{#each [-3,-2,-1,0,1,2,3] as i}
				<path d={`M-1 ${83+i*7}H196 C${245+i*6} ${83+i*7} ${240+i*6} ${27+i*7} 290 ${27+i*7}H401`} stroke="var(--line)" stroke-width="1.6" />
			{/each}
			<path d="M51 83H196 C245 83 240 27 290 27H352" stroke="var(--accent)" stroke-width="5" />
			<circle cx="51" cy="83" r="7" fill="var(--surface)" stroke="var(--accent)" stroke-width="4"/>
			<circle cx="352" cy="27" r="8" fill="var(--ink)" />
		</svg>
	</div>
	<form bind:this={form} onsubmit={create} oninput={clearError} novalidate autocomplete="off">
		<div class="row">
			<label for="km">距離</label>
			<label class="date">
				<Icon name="days" size={16} />
				{date === today ? '今天' : date.replaceAll('-', '/')}<Icon name="open" size={15} />
				<input type="date" aria-label="跑步日期" name="date" value={date} max={today}
					onchange={(e) => draft.fields.date = e.currentTarget.value} disabled={busy} />
			</label>
		</div>
		<div class="distance">
			<input id="km" name="km" aria-label="距離（公里）" type="text" inputmode="decimal" placeholder="0.00"
				enterkeyhint="next" aria-invalid={badField === 'km'} disabled={busy} bind:value={draft.fields.km}
				onkeydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); form.querySelector<HTMLInputElement>('[name=minutes]')?.focus(); } }} />
			<span>km</span>
		</div>
		<div class="row">
			<span>時間</span>
			<span class="pace">配速 <output aria-label="每公里">{pace}</output> /km</span>
		</div>
		<div class="time" role="group" aria-label="時間">
			{#each time as [key, label]}
				<label>
					<input type="text" name={key} inputmode="numeric" placeholder="00" aria-label={label} bind:value={draft.fields[key]}
						aria-invalid={badField === key} disabled={busy} onfocus={(e) => e.currentTarget.select()} />
					<span>{label}</span>
				</label>
			{/each}
		</div>
		<div class="save">
			{#if alreadySaved}
				<span><Icon name="check" size={18} />已存到此瀏覽器</span>
			{:else}
				<label><input type="checkbox" disabled={busy} bind:checked={remember} />存到此瀏覽器</label>
			{/if}
			{#if Object.values(draft.fields).some(Boolean)}
				<button type="button" onclick={reset} disabled={busy}>清空</button>
			{/if}
		</div>
		{#if remember && !alreadySaved}<p class="hint">共用此瀏覽器的人也能查看。</p>{/if}
		{#if error}<p role="alert">{error}</p>{/if}
		<button class="btn primary" disabled={busy || !store.ready} type="submit">{busy ? '製作中…' : '製作圖卡'}</button>
	</form>
	<div class="other">
		<ImportRun />
		<button class="demo" disabled={busy || !store.ready} onclick={() => goto('/share?log=demo&from=/')}>
			<svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9">
				<circle cx="12" cy="12" r="9.6" /><path fill="currentColor" stroke="none" d="M10 7.8v8.4l6.5-4.2z"/>
			</svg>
			試用範例
		</button>
	</div>
</section>

<style>
	.create { display: grid; gap: clamp(16px, 3vh, 30px); padding: 8px 0 16px; }
	.heading { position: relative; margin-inline: calc(-1 * var(--edge)); height: clamp(90px, 14dvh, 138px); }
	.heading svg { position: absolute; inset: 0; width: 100%; height: 100%; }
	h2 { position: absolute; top: 2%; left: var(--edge); font-size: clamp(1.875rem, 8.6vw, 2.5rem); font-weight: 850; letter-spacing: -0.045em; line-height: 1.25; }
	h2 span { color: var(--accent-text); }
	form { min-width: 0; }
	.row, .distance, .save, .save > *, .date, .time label, .demo { display: flex; align-items: center; }
	.row, .save { justify-content: space-between; }
	.row { min-height: 42px; font-weight: 700; }
	.date, .pace { font-size: 0.875rem; color: var(--muted); font-weight: 600; }
	.date { gap: 6px; position: relative; min-height: 44px; }
	.date:focus-within { outline: 2px solid var(--accent-text); outline-offset: 3px; }
	.date input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
	.date input::-webkit-calendar-picker-indicator { position: absolute; inset: 0; width: 100%; height: 100%; cursor: pointer; }
	.distance, .time label { border-radius: 12px; background: var(--surface-raised); box-shadow: inset 0 0 0 2px transparent; }
	.distance { padding: 0 18px; margin: 1px 0 clamp(14px, 2.5vh, 24px); gap: 10px; }
	.distance span { color: var(--muted); font-size: 1.25rem; font-weight: 700; }
	.distance:focus-within, .time label:focus-within { background: var(--surface); box-shadow: inset 0 0 0 2px var(--accent); }
	input[type=text] { min-width: 0; width: 100%; border: 0; outline: 0; padding: 0; background: none; letter-spacing: -0.045em; font-weight: 750; font-size: inherit; font-variant-numeric: tabular-nums; caret-color: var(--accent); }
	input::placeholder { color: var(--muted); opacity: 0.78; }
	.distance { font-size: clamp(2.125rem, 10.5vw, 2.875rem); }
	.distance input { height: clamp(66px, 10dvh, 88px); }
	.pace output { color: var(--ink); font-size: 1.125rem; margin-left: 4px; font-variant-numeric: tabular-nums; }
	.time { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 10px; margin-top: 2px; }
	.time label { padding: 0 12px 0 8px; height: clamp(56px, 8dvh, 68px); font-size: clamp(1.375rem, 6.5vw, 1.75rem); }
	.time input { text-align: center; height: 100%; }
	.time span { font-size: 0.9375rem; font-weight: 600; color: var(--muted); }
	.save { margin: 10px 0 16px; }
	.save > * { min-height: 44px; gap: 8px; font-size: 0.875rem; font-weight: 600; color: var(--muted); }
	.save label { cursor: pointer; }
	.save input { width: 18px; height: 18px; margin: 0; accent-color: var(--accent-text); cursor: pointer; }
	.save button { min-width: 44px; justify-content: end; }
	.hint, [role=alert] { font-size: 0.875rem; color: var(--muted); margin: -10px 0 12px; }
	[role=alert] { color: var(--danger-text); font-weight: 650; }
	.btn { width: 100%; }
	.other { display: grid; grid-template-columns: 1fr 1fr; align-items: center; position: relative; margin-top: -12px; color: var(--ink); }
	.other::after { content: ''; position: absolute; left: 50%; height: 18px; width: 1px; background: var(--line); }
	.demo { justify-content: center; gap: 8px; font-size: 0.9375rem; font-weight: 650; }
	@media (max-height: 720px) {
		.create { gap: 12px; padding-block: 0 4px; }
		.heading { height: 82px; }
		h2 { font-size: 1.75rem; }
		.distance { margin-bottom: 6px; }
		.save { margin: 5px 0 9px; }
		.other { margin-top: 0; }
	}
	@media (max-height: 610px) {
		.heading { height: 56px; }
		.heading svg { height: 60px; }
		h2 { font-size: 1.375rem; }
		.create { gap: 6px; }
		.time label { height: 48px; }
		.distance input { height: 54px; }
		.save { margin: 2px 0 5px; }
		.row { min-height: 36px; }
	}
</style>
