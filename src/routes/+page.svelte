<script lang="ts">
	import { dayName, runTime, shortDate, lastSevenDays, monthCurve, previousMonth } from '$lib/domain/insight';
	import { localDate, monthDays, shoeDistance } from '$lib/domain/stats';
	import type { RunShape } from '$lib/domain/types';
	import { blur, formatClock } from '$lib/share-card/horizon-card';
	import { showShape, store } from '$lib/state/runs.svelte';
	import QuickRun from '$lib/ui/QuickRun.svelte';
	import ImportRun from '$lib/ui/ImportRun.svelte';
	import FileActions from '$lib/ui/FileActions.svelte';
	import Bars from '$lib/ui/Bars.svelte';
	import Icon from '$lib/ui/Icon.svelte';
	import LineChart from '$lib/ui/LineChart.svelte';
	import Ring from '$lib/ui/Ring.svelte';
	import RouteLine, { hasRouteLine } from '$lib/ui/RouteLine.svelte';
	import TabBar from '$lib/ui/TabBar.svelte';
	import { logoPaths } from '$lib/share-card/studio/wordmark';

	let today = $state(localDate());
	const month = $derived(today.slice(0, 7)), day = $derived(Number(today.slice(8))), before = $derived(previousMonth(month));
	let monthly = $state(false);
	export const snapshot = {
		capture: () => monthly,
		restore: (value: boolean) => { monthly = value === true; }
	};
	const km = (m: number, n = 1) => (m / 1000).toFixed(n);
	const run = $derived(store.preview?.run ?? store.runs[0]);
	const when = $derived(run && dayName(run.date, today));
	const week = $derived(lastSevenDays(store.runs, today));
	// 週圖上方預留 22px 放數字，月圖把同一段高度留給曲線。
	const barHeight = 84;
	const daysRun = $derived(week.filter(d => d.meters > 0));
	const weekMonth = $derived(daysRun.at(-1)?.date.slice(0, 7) ?? month);
	const weekMeters = $derived(week.reduce((a, d) => a + d.meters, 0));
	const now = $derived(monthCurve(store.runs, month, day)), daysIn = (m: string) => monthDays(Number(m.slice(0, 4)), Number(m.slice(5))).filter(Boolean).length;
	const dayCount = $derived(daysIn(month));
	const then = $derived(monthCurve(store.runs, before, Math.min(day, daysIn(before))));
	const sameDay = $derived(then.at(-1) ?? 0), gap = $derived(Math.round(((now.at(-1) ?? 0) - sameDay) / 1000));
	const monthLabel = $derived(`${Number(month.slice(5))} 月里程`);
	const delta = $derived(gap ? `，較上月同期${gap > 0 ? '多' : '少'} ${Math.abs(gap)} 公里` : '');
	const shoe = $derived(store.shoes.find((s) => s.isDefault && !s.archived));
	const worn = $derived(shoe ? shoeDistance(shoe, store.runs) : 0);

	let shape = $state.raw<{ id: string; is: RunShape }>();
	$effect(() => {
		const r = run;
		if (!r || r.source === 'manual') return;
		let stop = false;
		// 拿不到就先不畫路線，數字照樣看得到
		void showShape(r.id, (is) => { if (!stop) shape = { id: r.id, is }; }).catch(() => {});
		return () => { stop = true; };
	});
	const drawn = $derived(shape?.id === run?.id ? shape?.is : undefined);
</script>

<svelte:head><title>TRACE</title></svelte:head>

<svelte:document onvisibilitychange={() => { if (!document.hidden) today = localDate(); }} />

{#snippet wordmark()}
	<h1>
		<img src="/icons/trace.svg" width="30" height="30" alt="" />
		<svg viewBox="-2 -3 402 86" role="img" aria-label="TRACE">
			<g fill="currentColor" fill-rule="evenodd" transform="matrix(1,0,-.195,1,15.6,0)">
				{#each logoPaths as d}<path {d} />{/each}
			</g>
		</svg>
	</h1>
{/snippet}

{#if run}
	<main class="wrap home">
		<div class="lead">
			<header>
				{@render wordmark()}
				<div role="status">{#if store.preview}<ImportRun compact />{/if}</div>
				{#if shoe}
					<a class="shoe press" href="/shoes" aria-label={`跑鞋 ${shoe.name}，${km(worn, 0)} 公里`}>
						<Ring part={worn / shoe.reminderDistanceMeters} size={38} thick={3}>
							<Icon name={worn >= shoe.reminderDistanceMeters ? 'alert' : 'shoe'} size={22} />
						</Ring>
						<span>{km(worn, 0)} km</span>
					</a>
				{:else}
					<a class="icon press" href="/shoes" aria-label="跑鞋"><Icon name="shoe" size={26} /></a>
				{/if}
			</header>
			{#if !store.preview}
				<div class="new-entry"><QuickRun /></div>
				<div class="recent">
					<h2>最近一趟</h2>
					<a class="icon press" aria-label="分享這趟" href={`/share?log=${encodeURIComponent(run.id)}&from=/`}>
						<Icon name="share" size={22} />
					</a>
				</div>
			{/if}
			<a class="last" href={`/run?id=${run.id}`} aria-label={`${run.date}，${km(run.distanceMeters, 2)} 公里，看這一趟`} aria-describedby="run-stats">
				<div class="stamp">
					<b>{when}</b>
					{#if runTime(run)}<small>{runTime(run)}</small>{/if}
					<span><Icon name="right" size={20} stroke={2.2} /></span>
				</div>
				{#if drawn && hasRouteLine(drawn.route)}
					<div class="route"><RouteLine route={drawn.route} width={322} height={154} stroke={4.5} /></div>
				{:else if drawn?.heart?.length}
					<div class="hot">
						<small>心率 · bpm</small>
						<LineChart values={blur(drawn.heart, 8)} height={108} width={2.5} />
					</div>
				{/if}
				<p class:long={km(run.distanceMeters, 2).length > 5}>
					<b class="figure">{km(run.distanceMeters, 2)}</b><span class="unit">km</span>
				</p>
			</a>
			<dl class="run-metrics" class:pair={!run.avgHr} id="run-stats">
				<div><dt>時間</dt><dd>{formatClock(run.durationSeconds)}</dd></div>
				<div><dt>平均配速<span class="sr">每公里</span></dt><dd>{formatClock(run.durationSeconds / (run.distanceMeters / 1000))}<span aria-hidden="true">/km</span></dd></div>
				{#if run.avgHr}
					<div class="heart">
						<dt>
							{#if drawn?.heart?.length}
								<a href={`/run?id=${run.id}#heart`} aria-label={`平均心率 ${run.avgHr} bpm`}>平均心率</a>
							{:else}平均心率{/if}
						</dt>
						<dd>{run.avgHr}<span>bpm</span></dd>
					</div>
				{/if}
			</dl>
		</div>

		{#if store.preview}
			<div class="preview"><FileActions {run} /></div>
		{:else}
		<section class="box volume" aria-label="跑量">
			<div class="period">
				<button aria-pressed={!monthly} onclick={() => (monthly = false)}>近 7 天</button>
				<button aria-pressed={monthly} onclick={() => (monthly = true)}>{Number(month.slice(5))} 月</button>
			</div>
			{#if monthly}
				<a class="month press" href={`/runs?month=${month}`} aria-label={`${monthLabel} ${km(now.at(-1) ?? 0)} 公里${delta}，上月同期 ${km(sameDay)} 公里`}>
					<div class="sum">
						<p><b class="figure">{km(now.at(-1) ?? 0)}</b><small>km</small></p>
						<small class="gap">{#if gap}較上月同期 {gap > 0 ? '+' : ''}{gap} km{:else}上月同期 {km(sameDay)} km{/if}<Icon name="right" size={16} /></small>
					</div>
					<div class="trend">
						<LineChart values={[0, ...now]} behind={[0, ...then]} max={dayCount + 1} height={barHeight + 22} width={2.5} color="var(--second)" />
						<div class="axis" aria-hidden="true">{#each [1, Math.ceil(dayCount / 2), dayCount] as tick}<small>{Number(month.slice(5))}/{tick}</small>{/each}</div>
					</div>
				</a>
			{:else}
				<a class="seven press" href={`/runs?month=${weekMonth}`} aria-label={`最近 7 天 ${km(weekMeters)} 公里，跑了 ${daysRun.length} 天`} aria-describedby="week-data">
					<div class="sum">
						<p><b class="figure">{km(weekMeters)}</b><small>km</small></p>
						<small>跑了 {daysRun.length} 天<Icon name="right" size={16} /></small>
					</div>
					<span class="sr" id="week-data">{daysRun.map(d => `${shortDate(d.date)}，${km(d.meters)} 公里`).join('、')}</span>
					{#if weekMeters > 0}
						<div class="week">
							<Bars height={barHeight} selected={6} items={week.map(d => ({
								value: d.meters, label: '日一二三四五六'[new Date(d.date).getUTCDay()]
							}))} />
						</div>
					{/if}
				</a>
			{/if}
		</section>
		{/if}
	</main>
	<TabBar />
{:else}
	<main class="wrap welcome">
		<header>
			{@render wordmark()}
			<a class="icon press" href="/shoes" aria-label="跑鞋"><Icon name="shoe" size={26} /></a>
		</header>
		<div class="first-entry"><QuickRun /></div>
	</main>
	<TabBar />
{/if}

<style>
	main { padding-bottom: calc(var(--dock) + 28px); }
	.lead { margin-inline: calc(-1 * var(--gutter)); padding: env(safe-area-inset-top) var(--edge) clamp(20px, 6.8vw, 30px); background: var(--surface); }
	header, .shoe, .stamp, .stamp span, .sum, .sum small, .axis { display: flex; align-items: center; }
	header { min-height: clamp(64px, 19vw, 82px); gap: 8px; }
	header > div { margin-left: auto; }
	header > .icon { margin-right: -8px; }
	.shoe { min-height: 44px; gap: 8px; font-size: 0.8125rem; font-weight: 650; }
	h1 { display: flex; align-items: center; gap: 8px; }
	h1 svg { display: block; width: 84px; }
	.last { display: block; background: var(--surface); container-type: inline-size; }
	.stamp { line-height: 1.4; min-height: 28px; gap: 2px 10px; flex-wrap: wrap; }
	.stamp b { font-size: 1.125rem; font-weight: 750; }
	small { font-size: 0.8125rem; font-weight: 600; color: var(--muted); }
	.stamp span { margin-left: auto; color: var(--muted); }
	.route, .hot { display: grid; align-content: center; height: clamp(122px, 44cqi, 160px); margin: 12px 0 16px; }
	.route { justify-items: center; }
	.hot { gap: 6px; }
	.last p { text-align: center; line-height: 1; margin: 24px 0; white-space: nowrap; }
	.route + p, .hot + p { margin-top: 0; }
	.last .figure { font-size: min(18.2cqi, 4.5rem); letter-spacing: -0.065em; }
	.last .long .figure { font-size: min(16cqi, 4rem); }
	.unit { font-size: 1.125rem; margin-left: 6px; letter-spacing: -0.04em; }
	.heart { position: relative; }
	.heart a::after { content: ''; position: absolute; inset: 0; min-height: 44px; }
	.volume { container-type: inline-size; margin-top: var(--gutter); padding: 12px var(--gutter) 18px; }
	.period { display: flex; gap: 20px; }
	.period button { position: relative; min-width: 48px; font-weight: 650; font-size: 0.875rem; color: var(--muted); }
	.period [aria-pressed='true'] { color: var(--ink); }
	.period [aria-pressed='true']::after { content: ''; position: absolute; inset: auto 10% 2px; height: 3px; background: var(--accent); }
	.volume a { display: block; padding-top: 7px; }
	.sum { align-items: baseline; justify-content: space-between; gap: 6px; flex-wrap: wrap; min-height: 44px; }
	.sum p { white-space: nowrap; }
	.sum .figure { font-size: clamp(1.75rem, 8.3vw, 2.25rem); }
	.sum small { display: inline-flex; gap: 4px; font-size: 0.75rem; }
	.sum p small { margin-left: 4px; font-size: 0.875rem; }
	.week, .trend { margin-top: 10px; }
	.trend { margin-inline: 4px; }
	.axis { justify-content: space-between; margin-top: 6px; line-height: 1.3; }
	.axis small { font-size: clamp(12px, 0.75rem, calc(36cqi / 7)); }
	@media (max-height: 819px) and (max-width: 390px) {
		.volume a { padding-top: 4px; }
		.sum { min-height: 36px; }
	}
	.gap::before { content: ''; width: 12px; border-top: 2px dashed var(--line-strong); }
	.preview { margin-top: var(--gutter); }
	.welcome {
		display: flex; flex-direction: column;
		min-height: calc(100dvh - var(--dock));
		padding: env(safe-area-inset-top) var(--edge) 28px;
		background: var(--surface);
	}
	.welcome header { justify-content: space-between; }
	.first-entry { margin-block: auto; }
	.new-entry { margin-bottom: 12px; padding-bottom: 12px; border-bottom: 1px solid var(--line); }
	.recent { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
	.recent h2 { font-size: 1.125rem; font-weight: 750; }
	.recent a { margin-right: -10px; }
</style>
