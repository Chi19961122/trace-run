<script module lang="ts">
	/** 切到別頁再回來，停在原本看的月份。 */
	let kept: { year: number; month: number } | undefined;
</script>

<script lang="ts">
	import { replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { mileageLevel, runTime } from '$lib/domain/insight';
	import { localDate, monthDays, monthlyDistance } from '$lib/domain/stats';
	import type { Run } from '$lib/domain/types';
	import { formatClock } from '$lib/share-card/horizon-card';
	import { store } from '$lib/state/runs.svelte';
	import Bars from '$lib/ui/Bars.svelte';
	import Icon from '$lib/ui/Icon.svelte';
	import RunForm from '$lib/ui/RunForm.svelte';
	import Sheet from '$lib/ui/Sheet.svelte';
	import TabBar from '$lib/ui/TabBar.svelte';

	const opened = localDate();
	let today = $state(opened);
	const thisYear = $derived(Number(today.slice(0, 4))), thisMonth = $derived(Number(today.slice(5, 7)));
	// 從單趟返回時，SvelteKit 還原的是原始網址和切月後的歷史狀態。
	const requested = 'month' in page.state && typeof page.state.month === 'string'
		? page.state.month : page.url.searchParams.get('month');
	const initial = requested && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(requested) && requested <= opened.slice(0, 7)
		? { year: Number(requested.slice(0, 4)), month: Number(requested.slice(5)) }
		: kept ?? { year: Number(opened.slice(0, 4)), month: Number(opened.slice(5, 7)) };
	let adding = $state(false), pickingMonth = $state(false);
	let at = $state(initial);
	// 同一個頁面在 /runs 和 /runs?month=… 間移動也要保留各筆歷史的月份。
	export const snapshot = {
		capture: () => ({ calendar: { ...at } }),
		restore: (saved: { calendar: typeof initial }) => {
			if (saved?.calendar) at = saved.calendar;
		}
	};
	$effect(() => { kept = { ...at }; });

	const firstYear = $derived(Math.min(initial.year, Number(store.runs.at(-1)?.date.slice(0, 4) ?? thisYear)));
	const months = $derived(monthlyDistance(store.runs, at.year));
	const total = $derived(months.reduce((a, b) => a + b, 0));
	const key = $derived(`${at.year}-${String(at.month).padStart(2, '0')}`);
	const list = $derived(store.runs.filter((r) => r.date.startsWith(key)));
	const byDay = $derived.by(() => { const m = new Map<string, Run[]>(); for (const r of list) m.set(r.date, [...(m.get(r.date) ?? []), r]); return m; });
	const km = (m: number, digits = 1) => (m / 1000).toFixed(digits);
	const dayLabel = (date: string) => `${Number(date.slice(5, 7))} 月 ${Number(date.slice(8))} 日`;
	let pickingRun = $state(false), pickedDate = $state(opened);
	const pickedRuns = $derived(byDay.get(pickedDate) ?? []);
	let pickerYear = $state(initial.year);
	function showDate(date: string) {
		pickMonth(Number(date.slice(5, 7)) - 1, Number(date.slice(0, 4)));
	}
	function refreshDay() {
		if (document.hidden) return;
		const follow = !pickingMonth && !pickingRun && key === today.slice(0, 7);
		today = localDate();
		if (follow && key !== today.slice(0, 7)) showDate(today);
	}
	const choices = $derived(months.map((m, i) => ({
		value: m, label: String(i + 1), name: `${i + 1} 月，${km(m)} 公里`,
		off: at.year === thisYear && i + 1 > thisMonth
	})));
	const pickerMonths = $derived(pickerYear === at.year ? months : monthlyDistance(store.runs, pickerYear));
	function pickMonth(i: number, year = at.year) {
		at = { year, month: i + 1 };
		pickingMonth = false;
		if (page.url.searchParams.has('month')) {
			const url = new URL(page.url);
			url.searchParams.set('month', key);
			replaceState(url, { ...page.state, month: key });
		}
	}

	function shift(by: number) {
		const n = at.year * 12 + at.month - 1 + by, y = Math.floor(n / 12);
		if (n > thisYear * 12 + thisMonth - 1 || y < firstYear) return;
		pickMonth(n % 12, y);
	}
	function year(by: number) {
		const y = at.year + by;
		pickMonth((y === thisYear ? Math.min(at.month, thisMonth) : at.month) - 1, y);
	}
	let start: Touch | undefined;
	function swipe(e: TouchEvent) {
		if (!start || e.touches.length) return;
		const dx = e.changedTouches[0].clientX - start.clientX, dy = e.changedTouches[0].clientY - start.clientY;
		start = undefined;
		if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 2) shift(dx > 0 ? -1 : 1);
	}
</script>

<svelte:document onvisibilitychange={refreshDay} />
<svelte:head><title>紀錄 | TRACE</title></svelte:head>

<main class="wrap">
	<section class="overview">
		<header>
			<h1>
				<button class="month-pick" aria-haspopup="dialog" aria-expanded={pickingMonth} aria-label={`${at.month} 月，選擇月份`} onclick={() => { pickerYear = at.year; pickingMonth = true; }}>
					{at.month} 月<span class="sr">的紀錄</span><Icon name="open" size={20} stroke={2.4} />
				</button>
			</h1>
			<div class="year">
				{#if firstYear < thisYear}<button aria-label="前一年" disabled={at.year <= firstYear} onclick={() => year(-1)}><Icon name="left" size={18} stroke={2.2} /></button>{/if}
				<p><b>{at.year}</b><small aria-label={`全年 ${Math.round(total / 1000)} 公里`}>全年 {Math.round(total / 1000).toLocaleString('en')} km</small></p>
				{#if firstYear < thisYear}<button aria-label="後一年" disabled={at.year >= thisYear} onclick={() => year(1)}><Icon name="right" size={18} stroke={2.2} /></button>{/if}
			</div>
		</header>
		<div class="sum" aria-live="polite" aria-atomic="true">
			<p><b class="figure">{km(months[at.month - 1])}</b> <span class="unit">km</span></p>
			<p class="muted">{list.length} 趟</p>
		</div>
		<div class="months"><Bars height={76} selected={at.month - 1} onpick={pickMonth} items={choices} /></div>
	</section>

	{#key key}
		<section class="box in" aria-label="每日里程" ontouchstart={(e) => { start = e.touches.length === 1 ? e.touches[0] : undefined; }} ontouchend={swipe}>
			<div class="section-head">
				<h2>每日里程<small>（km）</small></h2>
				{#if byDay.size}<span>{byDay.size} 天</span>{/if}
			</div>
			<div class="week" aria-hidden="true">{#each '一二三四五六日' as d (d)}<span>{d}</span>{/each}</div>
			<ul class="days" aria-label={`${at.month} 月每一天`}>
				{#each monthDays(at.year, at.month) as d, i (d ?? i)}
					{@const day = d ? byDay.get(d) : undefined}
					{#if !d}<li aria-hidden="true"></li>
					{:else if day}
						{@const sum = day.reduce((a, b) => a + b.distanceMeters, 0)}
						{@const distance = km(sum)}
						{@const label = `${dayLabel(d)}，${distance} 公里`}
						{#snippet cell()}
							<span>{Number(d.slice(8))}{#if day.length > 1}<small aria-hidden="true">×{day.length}</small>{/if}</span>
							<b class:long={distance.length >= 5} style:background={`var(--mileage-${mileageLevel(sum)})`}>{distance}</b>
						{/snippet}
						<li class:today={d === today}>
							{#if day.length > 1}
								<button aria-current={d === today ? 'date' : undefined} aria-label={`${label}，${day.length} 趟，選擇單趟`}
									aria-haspopup="dialog" aria-expanded={pickingRun && pickedDate === d} onclick={() => { pickedDate = d; pickingRun = true; }}>
									{@render cell()}
								</button>
							{:else}
								<a class="press" aria-current={d === today ? 'date' : undefined} href={`/run?id=${day[0].id}`} aria-label={`${label}，看這一趟`}>
									{@render cell()}
								</a>
							{/if}
						</li>
					{:else}<li class:today={d === today} class:ahead={d > today}><span aria-current={d === today ? 'date' : undefined}>{Number(d.slice(8))}</span></li>{/if}
				{/each}
			</ul>
		</section>

		{#if !list.length && !store.ready}<i class="spin" aria-label="正在讀取"></i>{/if}
	{/key}
</main>

<Sheet quiet bind:open={pickingMonth} title="選擇月份">
	<div class="picker-title year">
		{#if firstYear < thisYear}<button aria-label="前一年" disabled={pickerYear <= firstYear} onclick={() => pickerYear--}><Icon name="left" size={18} /></button>{/if}
		<b aria-live="polite">{pickerYear} 年</b>
		{#if firstYear < thisYear}<button aria-label="後一年" disabled={pickerYear >= thisYear} onclick={() => pickerYear++}><Icon name="right" size={18} /></button>{/if}
		<small aria-hidden="true">km</small>
	</div>
	<div class="picker">
		{#each pickerMonths as meters, i (i)}
			{@const off = pickerYear === thisYear && i + 1 > thisMonth}
			<button disabled={off} aria-pressed={at.year === pickerYear && at.month === i + 1} aria-label={off ? `${i + 1} 月` : `${i + 1} 月，${km(meters)} 公里`} onclick={() => pickMonth(i, pickerYear)}>
				<b>{i + 1} 月</b>
				{#if !off}<small>{km(meters)}</small>{/if}
			</button>
		{/each}
	</div>
</Sheet>
<Sheet bind:open={pickingRun} title={`${dayLabel(pickedDate)}，${pickedRuns.length} 趟`}>
	<ul class="runs tnum">
		{#each pickedRuns as run (run.id)}
			{@const start = runTime(run)}
			{@const when = start ? `${start} 開跑` : run.source === 'manual' ? '手動紀錄' : '匯入紀錄'}
			{@const distance = km(run.distanceMeters, 2)}
			{@const duration = formatClock(run.durationSeconds)}
			<li>
				<a class="press" href={`/run?id=${run.id}`} aria-label={`${run.date}，${when}，${distance} 公里，用時 ${duration}`}>
					<div><b>{distance} <small>km</small></b><small>{when}</small></div>
					<span>{duration}<small>用時</small></span>
					<Icon name="right" size={18} />
				</a>
			</li>
		{/each}
	</ul>
</Sheet>
<TabBar onadd={() => (adding = true)} />
<Sheet bind:open={adding} title="手動紀錄"><RunForm onsaved={showDate} onclose={() => (adding = false)} /></Sheet>

<style>
	main { padding-bottom: calc(var(--dock) + 28px); }
	.overview {
		margin-inline: calc(-1 * var(--gutter));
		padding: calc(20px + env(safe-area-inset-top)) var(--edge) 22px;
		background: var(--surface);
	}
	header { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; min-height: 48px; }
	h1 { font-size: min(1.875rem, 10vw); font-weight: 800; line-height: 1.3; }
	.month-pick { display: flex; align-items: center; gap: 8px; white-space: nowrap; letter-spacing: -0.035em; }
	.month-pick :global(svg) { color: var(--muted); }
	.year { display: flex; align-items: center; }
	header .year { margin-left: auto; }
	header .year:has(button) { margin-right: -12px; }
	.year button { display: grid; place-items: center; flex: none; width: 44px; }
	.year button:disabled { opacity: 0.3; }
	.year p { text-align: right; line-height: 1.3; }
	.year b { display: block; font-weight: 800; }
	.year small { display: block; margin-top: 3px; color: var(--muted); font-size: 0.8125rem; font-weight: 600; }

	.sum { display: flex; align-items: baseline; flex-wrap: wrap; column-gap: 8px; margin-block: 26px 24px; }
	.sum .figure { font-size: clamp(2.625rem, 14vw, 3.5rem); letter-spacing: -0.065em; line-height: 1.07; }
	.sum .unit { margin: 0; color: var(--muted); font-size: 0.875rem; font-weight: 600; }
	.sum .muted { margin-left: auto; font-size: 0.9375rem; font-weight: 600; }

	.in { margin: 16px -4px 0; padding: 20px 8px; animation: in 320ms var(--ease); }
	@keyframes in { from { opacity: 0; transform: translateY(8px); } }
	.section-head { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: 6px; margin: 0 8px 18px; }
	.section-head h2 { font-size: 1.0625rem; font-weight: 800; letter-spacing: -0.02em; }
	.section-head small, .section-head span { color: var(--muted); font-size: 0.8125rem; font-weight: 600; }
	.section-head span { margin-left: auto; }
	.week, .days { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); color: var(--muted); text-align: center; }
	.week { margin-bottom: 7px; font-size: 0.75rem; font-weight: 600; }
	.days { font-variant-numeric: tabular-nums; }
	.days li { container-type: inline-size; min-height: max(3.25rem, clamp(50px, 14.5vw, 64px)); }
	.days span { display: block; margin: 3px auto 0; width: fit-content; font-size: 0.8125rem; line-height: 1.1875rem; }
	.days a, .days button {
		display: flex; flex-direction: column; align-items: center; gap: 2px;
		width: 100%; height: 100%; min-height: 44px; scroll-margin-bottom: calc(var(--dock) + 20px);
	}
	.days button span { display: flex; justify-content: center; gap: 2px; padding-inline: 2px; font-size: clamp(12px, 31cqi, 0.8125rem); }
	.days small { color: var(--column-3); font-size: clamp(12px, 28cqi, 0.75rem); font-weight: 750; }
	.days .today small { color: inherit; }
	.days .ahead > span { color: #6e7484; }
	.days .today span { min-width: 1.5rem; border-radius: 2px; background: var(--ink); color: var(--surface); font-weight: 750; }
	.days b {
		width: 90%; border-radius: 3px; color: var(--ink); font-size: min(1rem, 34cqi);
		font-weight: 750; letter-spacing: -0.02em; line-height: 1.375rem;
	}
	.days b.long { font-size: clamp(12px, 27cqi, 0.875rem); }
	.spin { margin: 20px auto; }

	.picker-title {
		margin: -48px 0 10px; padding: 0 44px 11px 0; border-bottom: 1px solid var(--line);
		line-height: 44px; font-size: 1.25rem; pointer-events: none;
	}
	.picker-title button { pointer-events: auto; }
	.picker-title small { margin: 0 12px 0 auto; }
	.picker { display: grid; gap: 4px; grid-template-columns: repeat(3, minmax(0, 1fr)); }
	.picker button { display: grid; place-content: center; gap: 4px; min-height: 68px; border-radius: 4px; }
	.picker b { font-weight: 750; }
	.picker small { color: var(--muted); font-size: 0.75rem; }
	.picker button:disabled { color: var(--muted); }
	.picker [aria-pressed='true'] { color: var(--accent-text); box-shadow: inset 0 0 0 1.5px var(--accent); }
	.picker [aria-pressed='true'] small { color: inherit; }

	.runs li { border-top: 1px solid var(--line); }
	.runs a { display: flex; align-items: center; gap: 10px; padding-block: 12px; }
	.runs div { display: grid; margin-right: auto; }
	.runs b { font-size: 1.125rem; font-weight: 750; }
	.runs small { color: var(--muted); font-size: 0.8125rem; font-weight: 600; }
	.runs span { display: grid; text-align: right; font-weight: 650; }
	.runs :global(svg) { flex: none; color: var(--muted); }

	@media (max-width: 359px) {
		.overview { padding-block: calc(12px + env(safe-area-inset-top)) 18px; }
		.sum { margin-block: 18px 16px; }
		.in { margin-top: 12px; padding-block: 16px; }
		.section-head { margin-bottom: 12px; }
		.days span { font-size: 0.75rem; }
		.days b { width: 94%; }
	}
</style>
