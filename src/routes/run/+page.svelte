<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { compare, runTime, shortDate, splits, trend } from '$lib/domain/insight';
	import type { Run, RunShape } from '$lib/domain/types';
	import { blur, formatClock, spread } from '$lib/share-card/horizon-card';
	import FileActions from '$lib/ui/FileActions.svelte';
	import { findRun, showShape, store, wearShoe } from '$lib/state/runs.svelte';
	import Icon, { type IconName } from '$lib/ui/Icon.svelte';
	import LineChart from '$lib/ui/LineChart.svelte';
	import RouteLine, { hasRouteLine } from '$lib/ui/RouteLine.svelte';
	import RunForm from '$lib/ui/RunForm.svelte';
	import Sheet from '$lib/ui/Sheet.svelte';
	import ShoePicker from '$lib/ui/ShoePicker.svelte';
	import { say } from '$lib/ui/toast.svelte';
	import TopBar from '$lib/ui/TopBar.svelte';
	import Verdict from '$lib/ui/Verdict.svelte';

	const id = $derived(page.url.searchParams.get('id'));
	const index = $derived(store.runs.findIndex((r) => r.id === id));
	const run = $derived(findRun(id));
	const previewing = $derived(id === store.preview?.run.id);
	const older = $derived(index < 0 ? undefined : store.runs[index + 1]), newer = $derived(index > 0 ? store.runs[index - 1] : undefined);
	const km = $derived(run ? run.distanceMeters / 1000 : 0);
	const distance = $derived(km.toFixed(2));
	const verdict = $derived(run && compare(run, store.runs));
	const shoe = $derived(store.shoes.find((s) => s.id === run?.shoeId));
	const clock = $derived(run ? runTime(run) : '');
	const notes: Record<string, string> = { easy: '輕鬆跑', recovery: '恢復跑', long: '長跑', tempo: '節奏跑', interval: '間歇跑', race: '比賽', sunny: '晴', cloudy: '多雲', rainy: '雨', windy: '有風', indoor: '室內' };
	const efforts = { easy: '輕鬆', normal: '剛好', hard: '吃力' };
	const extra = $derived(run ? [run.workoutType && notes[run.workoutType], run.perceivedEffort && efforts[run.perceivedEffort], run.weather && notes[run.weather], run.temperatureC !== undefined && `${run.temperatureC}°C`].filter(Boolean).join('，') : '');

	let got = $state.raw<{ id: string; is: RunShape }>(), problem = $state(''), attempt = $state(0);
	$effect(() => {
		const r = run?.id, hasFile = run?.source !== 'manual';
		void attempt;
		problem = '';
		if (!r || !hasFile) return;
		let stop = false;
		void showShape(r, (is) => { if (!stop) got = { id: r, is }; }).catch((e) => { if (!stop) problem = e instanceof Error ? e.message : '讀不到這一趟的紀錄'; });
		return () => { stop = true; };
	});
	const shape = $derived(got?.id === run?.id ? got?.is : undefined);

	type Metric = 'pace' | 'heart' | 'cadence' | 'power' | 'elevation';
	type CurveNote = [IconName, string];
	/** 這一趟有哪些曲線：y 是畫的高度，at 是手指讀到的數字，note 是右上角那個。 */
	const curves = $derived.by(() => {
		if (!shape || !run) return [];
		const mean = (v: number[]) => Math.round(v.reduce((a, b) => a + b, 0) / v.length);
		const out: Array<{ key: Metric; name: string; range: string; y: number[]; at: (p: number) => string; note?: CurveNote }> = [];
		const put = (key: Metric, name: string, raw: number[] | null | undefined, smooth: number, least: number, read: (v: number) => string, note?: CurveNote) => {
			if (!raw?.length) return;
			const v = blur(raw, smooth);
			// 只有配速補上平滑後的讀值範圍，圖框上下有留白，不能拿來當極值。
			let range = '';
			if (key === 'pace') {
				const fast = read(Math.max(...v)), slow = read(Math.min(...v));
				range = (fast === slow ? fast : `${fast}–${slow}`) + ' /km';
			}
			out.push({ key, name, range, y: spread(v, least), at: (p) => read(at(v, p)), note });
		};
		const way = trend(shape), top = run.maxHr ?? Math.max(...(shape.heart ?? [0])), steps = run.cadence ?? mean(shape.cadence ?? [0]), watts = run.power ?? mean(shape.power ?? [0]), climb = run.ascentMeters;
		put('pace', '配速', shape.speed, 5, 0.45, (v) => v > 0 ? formatClock(1000 / v) : '—', [way, { rise: '後半平均較快', fall: '後半平均較慢', flat: '前後半接近' }[way]]);
		put('heart', '心率', shape.heart, 4, 18, (v) => `${Math.round(v)} bpm`, ['peak', `最高 ${top} bpm`]);
		put('cadence', '步頻', shape.cadence, 4, 14, (v) => `${Math.round(v)} spm`, ['steps', `平均 ${steps} spm`]);
		put('power', '功率', shape.power, 4, 60, (v) => `${Math.round(v)} W`, ['bolt', `平均 ${watts} W`]);
		put('elevation', '海拔', shape.elevation, 2, 15, (v) => `${Math.round(v)} m`, climb === undefined ? undefined : ['up', `總爬升 ${climb} m`]);
		return out;
	});
	let metric = $state<Metric>(page.url.hash === '#heart' ? 'heart' : 'pace');
	const curve = $derived(curves.find((c) => c.key === metric) ?? curves[0]);
	// 從首頁的心率連結進來，直接停在曲線
	let chart = $state<HTMLElement>(), jumped = false;
	$effect(() => { if (chart && !jumped && page.url.hash === '#heart') { jumped = true; chart.scrollIntoView({ block: 'center' }); } });

	/** 項目、數字、單位。點一下看說明。 */
	const facts = $derived(!run ? [] : ([
		['steps', run.cadence, 'spm', '步頻：每分鐘幾步'],
		['bolt', run.power, 'W', '平均功率'], ['peak', run.maxHr, 'bpm', '最高心率'],
		['mountain', run.ascentMeters, 'm', '總共爬升'], ['flame', run.calories, 'kcal', '消耗熱量']
	] as Array<[IconName, string | number | undefined, string, string]>).filter(([, v]) => v !== undefined));

	const parts = $derived(shape ? splits(shape) : []), whole = $derived(parts.filter((p) => p.part > 0.95));
	const best = $derived(Math.min(...whole.map((p) => p.pace))), worst = $derived(Math.max(...whole.map((p) => p.pace)));
	const long = (p: number) => 38 + (Math.max(0, Math.min(1, (worst - p) / Math.max(worst - best, 20)))) * 62;
	let all = $state(false);
	let restoreY = $state<number>();
	export const snapshot = {
		capture: () => ({ id, metric, all, y: window.scrollY }),
		restore: (s: { id: string | null; metric: Metric; all: boolean; y: number }) => {
			if (!id || s?.id !== id) return;
			metric = s.metric;
			all = s.all;
			jumped = true;
			restoreY = s.y;
		}
	};
	// 分享後返回時，等曲線與分段都畫好再回原本的位置。
	$effect(() => {
		if (restoreY === undefined || !run || (run.source !== 'manual' && !shape && !problem)) return;
		window.scrollTo(0, restoreY);
		restoreY = undefined;
	});
	const SHOW = 10;
	const at = (v: number[], p: number) => v[Math.round(p * (v.length - 1))];
	const ticks = $derived.by(() => {
		if (km < 1) return km > 0 ? [0, km] : [];
		// 長距離要留空間給最右側的數字和 km。
		const intervals = km >= 1000 ? 3 : km >= 50 ? 4 : 5;
		const step = [1, 2, 5, 10, 20, 25, 50, 100].find((s) => km / s <= intervals) ?? Math.ceil(km / intervals);
		return Array.from({ length: Math.floor(km / step) + 1 }, (_, i) => i * step);
	});

	let editing = $state(false), picking = $state(false);
	async function wear(shoeId: string) { if (!run || previewing) return; try { await wearShoe($state.snapshot(run), shoeId || null); picking = false; } catch { say('沒有存進去，請再試一次'); } }
	let startX = 0, startY = 0;
	function swipe(e: TouchEvent) { const dx = e.changedTouches[0].clientX - startX, dy = e.changedTouches[0].clientY - startY; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx > 0 ? older : newer); }
	const move = (r?: Run) => { if (r) { all = false; void goto(`/run?id=${r.id}`, { replaceState: true, state: page.state }); } };
	function keys(e: KeyboardEvent) {
		if (editing || picking || e.defaultPrevented) return;
		if (e.key === 'ArrowLeft') move(older); else if (e.key === 'ArrowRight') move(newer);
	}
</script>

<svelte:head><title>{run ? `${shortDate(run.date)} | TRACE` : 'TRACE'}</title></svelte:head>
<svelte:window onkeydown={keys} />

{#snippet axis()}
	<div class="axis" aria-hidden="true">
		{#each ticks as t, i (t)}
			<span style:left={`${(t / km) * 100}%`}>{t}{i === ticks.length - 1 ? ' km' : ''}</span>
		{/each}
	</div>
{/snippet}

<div class="run-header">
	<TopBar title={run ? `${shortDate(run.date)}${clock && ` ${clock}`}` : ''}>
		<div class="actions">
			{#if run?.source === 'manual'}<button class="icon" aria-label="編輯" onclick={() => (editing = true)}><Icon name="pencil" /></button>{/if}
			{#if run && verdict && !previewing}
				<button class="icon share" aria-label="分享" onclick={() => goto(`/share?log=${encodeURIComponent(run.id)}&from=${encodeURIComponent('/run?id=' + encodeURIComponent(run.id))}`)}><Icon name="share" size={23} stroke={2.2} /></button>
			{/if}
		</div>
	</TopBar>
</div>

{#if run && verdict}
	<main class="wrap">
		<div class="summary">
			<!-- 左右滑這一塊，或點兩邊的箭頭，換一趟 -->
			<div class="head" role="presentation" ontouchstart={(e) => { startX = e.touches[0].clientX; startY = e.touches[0].clientY; }} ontouchend={swipe}>
				{#if shape && hasRouteLine(shape.route)}
					<div class="route"><RouteLine route={shape.route} width={264} height={168} stroke={5} /></div>
				{:else if run.source !== 'manual' && !shape}
					<div class="route wait" role="status">
						{#if problem}
							<p class="muted">{problem}</p>
							<button class="btn round" aria-label="再試一次" onclick={() => attempt++}><Icon name="retry" /></button>
						{:else}
							<i class="spin" aria-label="正在讀取路線"></i>
						{/if}
					</div>
				{/if}
				<p class="distance" style:--digits={distance.length}><b class="figure">{distance}</b><span class="unit">km</span></p>
				{#if older}<button class="icon side" aria-label="較早的一趟" onclick={() => move(older)}><Icon name="left" stroke={2.2} /></button>{/if}
				{#if newer}<button class="icon side r" aria-label="較新的一趟" onclick={() => move(newer)}><Icon name="right" stroke={2.2} /></button>{/if}
			</div>
			{#if verdict.kind !== 'none'}<div class="comparison"><Verdict {verdict} /></div>{/if}
			<dl class="main run-metrics" class:pair={!run.avgHr}>
				<div><dt>時間</dt><dd>{formatClock(run.durationSeconds)}</dd></div>
				<div><dt>平均配速<span class="sr">每公里</span></dt><dd>{formatClock(run.durationSeconds / km)}<span aria-hidden="true">/km</span></dd></div>
				{#if run.avgHr}<div><dt>平均心率</dt><dd>{run.avgHr}<span>bpm</span></dd></div>{/if}
			</dl>
		</div>

		{#if run.source === 'file'}<FileActions {run} detail />{/if}

		{#if curve}
			<section class="box chart" aria-label="曲線" bind:this={chart}>
				<div class="kinds" role="group" aria-label="看哪一種">
					{#each curves as c (c.key)}
						<button aria-pressed={c === curve} onclick={() => (metric = c.key)}>{c.name}</button>
					{/each}
				</div>
				{#if curve.note}
					<div class="caption">
						{#if curve.range}<span>{curve.range}</span>{/if}
						<p class="tag"><Icon name={curve.note[0]} size={17} stroke={2.2} />{curve.note[1]}</p>
					</div>
				{/if}
				{#key curve.key}<div class="plot"><LineChart unit values={curve.y} height={140} width={4} label={`${curve.name}變化`} read={(p) => `${(p * km).toFixed(1)} km　${curve.at(p)}${curve.key === 'pace' ? ' /km' : ''}`} />{@render axis()}</div>{/key}

			</section>

			{#if whole.length > 1}
				<section class="box" aria-label="每公里">
					<div class="split-title"><h2>每公里配速</h2><span>最快整公里</span></div>
					<ol>
						{#each all ? parts : parts.slice(0, SHOW) as p (p.km)}
							{@const tail = p.part <= 0.95}
							<li class:best={!tail && p.pace === best} class:tail>
								<span>{tail ? `${p.part.toFixed(1)} km` : p.km}</span>
								<i><b style:width={`${long(p.pace)}%`}></b></i><em>{formatClock(p.pace)}</em>
							</li>
						{/each}
					</ol>
					{#if parts.length > SHOW}<button class="icon more" aria-label={all ? '收起來' : `看全部 ${Math.floor(km)} 公里`} aria-expanded={all} onclick={() => (all = !all)}><Icon name={all ? 'shut' : 'open'} stroke={2.4} /></button>{/if}
				</section>
			{/if}
		{/if}

		{#if facts.length}
			<section class="box facts" aria-label="其他數據">
				{#each facts as [icon, v, u, about] (icon)}<button aria-label={`${about}，${v} ${u}`} onclick={() => say(about)}><span>{about.split('：')[0]}</span><b>{v}{#if u}<small>{u}</small>{/if}</b></button>{/each}
			</section>
		{/if}

		{#if !previewing}<button class="box shoe" onclick={() => (picking = true)} aria-label={`跑鞋：${shoe?.name ?? '選擇跑鞋'}，按一下換`}><Icon name="shoe" /><span>{shoe?.name ?? '選擇跑鞋'}</span><Icon name={shoe ? 'right' : 'plus'} size={20} /></button>{/if}
		{#if extra || run.notes}<p class="muted extra">{extra}{#if run.notes}{#if extra}<br />{/if}{run.notes}{/if}</p>{/if}
	</main>

	<Sheet bind:open={picking} title="這一趟穿哪雙"><ShoePicker value={run.shoeId ?? ''} onpick={wear} /></Sheet>
	{#if run.source === 'manual'}<Sheet bind:open={editing} title="編輯紀錄"><RunForm {run} onclose={() => (editing = false)} ondelete={() => goto('/runs', { replaceState: true })} /></Sheet>{/if}
{:else}
	<main class="wrap"><div class="none" role="status">{#if store.ready}<p class="muted">找不到這一趟</p>{:else}<i class="spin" aria-label="正在讀取"></i>{/if}</div></main>
{/if}

<style>
	main {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: 14px;
		padding-bottom: calc(40px + env(safe-area-inset-bottom));
	}
	.run-header {
		position: sticky;
		top: 0;
		z-index: 10;
		max-width: 34rem;
		margin-inline: auto;
		background: var(--surface);
	}
	.actions { display: flex; }
	.actions .share { background: var(--accent); color: var(--surface); }
	.summary {
		margin-inline: calc(-1 * var(--gutter));
		padding: 12px var(--edge) 24px;
		background: var(--surface);
	}
	/* 左右箭頭各留一欄，沒有 GPS 時也不會蓋住距離。 */
	.head {
		display: grid;
		grid-template-columns: 44px minmax(0, 1fr) 44px;
		align-items: center;
		row-gap: 16px;
		margin-inline: calc(12px - var(--edge));
		touch-action: pan-y;
	}
	.side { grid-area: 1 / 1; }
	.side.r { grid-column: 3; }
	.route { grid-area: 1 / 2; display: grid; grid-template-columns: minmax(0, 1fr); place-items: center; min-height: 168px; }
	.wait { align-content: center; gap: 10px; text-align: center; overflow-wrap: anywhere; }
	.distance {
		grid-area: 1 / 2;
		container-type: inline-size;
		display: flex;
		align-items: baseline;
		justify-content: center;
		gap: 5px;
	}
	.route + .distance { grid-area: 2 / 1 / auto / -1; }
	.figure { font-size: min(4.25rem, calc(145cqi / (var(--digits) + 1))); letter-spacing: -0.065em; }
	.unit { margin: 0; font-size: min(1.125rem, 8cqi); letter-spacing: -0.04em; }
	.comparison { display: grid; justify-items: center; margin: 4px 0 -10px; }
	.main { margin-top: 22px; }

	.chart {
		container-type: inline-size;
		scroll-margin-top: calc(64px + env(safe-area-inset-top));
		padding: 8px var(--gutter) 16px;
	}
	.kinds { display: flex; margin-inline: -8px; }
	.kinds button {
		position: relative;
		flex: 1;
		min-width: 44px;
		max-width: 4.5rem;
		color: var(--muted);
		font-size: 0.875rem;
		font-weight: 700;
	}
	.kinds [aria-pressed='true'] { color: var(--ink); }
	.kinds [aria-pressed='true']::after {
		content: '';
		position: absolute;
		inset: auto 0 0;
		width: 2em;
		height: 3px;
		margin: auto;
		background: var(--accent);
	}
	.caption, .split-title { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 4px 8px; }
	.caption { min-height: 44px; margin-top: 4px; }
	.caption span, .split-title span { font-size: 0.8125rem; font-weight: 600; color: var(--muted); }
	.tag {
		display: flex;
		align-items: center;
		justify-content: end;
		gap: 5px;
		margin-left: auto;
		color: var(--accent-text);
		font-size: 0.875rem;
		font-weight: 700;
	}
	.plot { margin-top: 4px; }
	.kinds + .plot { margin-top: 18px; }
	.axis { position: relative; height: 1.5em; margin-top: 6px; color: var(--muted); font-size: clamp(12px, 5cqi, 0.8125rem); }
	.axis span { position: absolute; white-space: nowrap; transform: translateX(-50%); }
	.axis span:first-child { transform: none; }
	.axis span:last-child { transform: translateX(-100%); }

	h2 { font-size: 1rem; font-weight: 800; }
	.split-title { margin-bottom: 14px; }
	.split-title span { display: inline-flex; align-items: center; gap: 6px; }
	.split-title span::before { content: ''; width: 12px; height: 6px; border-radius: 2px; background: var(--accent); }
	.tail b { background: none; border: 1.5px solid var(--line-strong); }
	ol { display: grid; grid-template-columns: max-content 1fr max-content; gap: 8px 12px; margin: 0; padding: 0; list-style: none; }
	ol li { display: grid; grid-column: 1 / -1; grid-template-columns: subgrid; align-items: center; font-size: 0.9375rem; line-height: 1.4; }
	ol li > span { color: var(--muted); }
	ol i { height: 8px; }
	ol b { display: block; height: 100%; border-radius: 2px; background: var(--bar); }
	em { font-style: normal; text-align: right; }
	.best b { background: var(--accent); }
	.best em { font-weight: 800; }
	.more { margin: 6px auto -10px; }

	.facts {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(max(30%, 5.5rem), 1fr));
		gap: 6px 0;
		padding: 12px 8px;
	}
	.facts button {
		display: grid;
		justify-items: center;
		align-content: center;
		gap: 3px;
		min-height: 68px;
		padding-block: 6px;
	}
	.facts span { font-size: 0.8125rem; font-weight: 600; color: var(--muted); }
	.facts b { font-size: 1.1875rem; font-weight: 700; line-height: 1.3; }
	small { margin-left: 3px; color: var(--muted); font-size: 0.8125rem; font-weight: 500; }
	.shoe { display: flex; align-items: center; gap: 12px; min-height: 60px; padding-block: 10px; font-weight: 700; text-align: left; }
	.shoe span { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.extra { padding: 0 4px; font-size: 0.9375rem; overflow-wrap: anywhere; }
	.none { display: grid; justify-items: center; padding: 60px 0; }
</style>
