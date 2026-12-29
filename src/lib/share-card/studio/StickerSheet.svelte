<script lang="ts">
	import { onDestroy } from 'svelte';
	import Icon from '$lib/ui/Icon.svelte';
	import { colors, type Drawing } from './art';
	import { groups, options, stickerColor, type Group, type StickerPreferences } from './stickers';
	import { hasRoute, isLightColor, labels, metricKeys, type Metric } from './model';
	import { metricIcons } from './symbols';
	import ColorPalette, { presetColors } from './ColorPalette.svelte';
	import LabelToggle from './LabelToggle.svelte';
	import RouteStatus from './RouteStatus.svelte';
	import Modal from './Modal.svelte';
	import StickerTile from './StickerTile.svelte';
	let {
		o,
		date,
		prefs = $bindable(),
		named = $bindable(),
		close
	}: { o: Drawing; date: string; prefs: StickerPreferences; named: boolean; close: () => void } = $props();
	const short = { usual: '組合', single: '單項', custom: '自選' };
	const inks = [
		{ value: 'white', label: '白字', color: stickerColor('white') },
		{ value: 'black', label: '黑字', color: stickerColor('black') },
		...presetColors.slice(0, 4)
	] as const;
	let message = $state('');
	const routeStyleAvailable = $derived(o.style === 0 || o.style === 2);
	const useCardRoute = $derived(routeStyleAvailable && prefs.useCardRoute);
	const routeColor = $derived(colors(o).routeColor);
	const canMap = $derived(hasRoute(o.data));
	const map = $derived(canMap && prefs.wantMap);
	const metrics = $derived(metricKeys.filter((key) => o.data.values[key]));
	const active = $derived(prefs.custom.filter((key) => metrics.includes(key)));
	const choices = $derived(metrics.length + Number(canMap));
	const common = $derived(options('usual', o.data, o.caption, [], false));
	const tabs = $derived(
		(Object.keys(groups) as Group[]).filter((key) =>
			key === 'usual' ? common.length > 0 : key !== 'custom' || choices > 0
		)
	);
	const group = $derived(tabs.includes(prefs.selected) ? prefs.selected : 'single');
	const tiles = $derived(group === 'usual' ? common : options(group, o.data, o.caption, active, map));
	let timer: ReturnType<typeof setTimeout>;
	function notify(text: string) {
		clearTimeout(timer);
		message = text;
		timer = setTimeout(() => (message = ''), 2600);
	}
	onDestroy(() => clearTimeout(timer));
	function toggle(k: Metric) {
		if (active.includes(k)) prefs.custom = active.filter((key) => key !== k);
		else if (active.length < 6) prefs.custom = [...active, k];
		else notify('最多 6 項，先點一項取消');
	}
</script>

<Modal title="複製貼圖" kind="decal" {close} {message}>
	{#snippet actions()}
		{#if routeStyleAvailable && tiles.some((tile) => tile.geo)}
			<button
				class="routeToggle"
				title="套用卡片路線樣式"
				aria-label="套用卡片路線樣式"
				aria-pressed={useCardRoute}
				onclick={() => (prefs.useCardRoute = !useCardRoute)}
			>
				<span
					class="routeGlyph"
					class:dark={useCardRoute && isLightColor(routeColor)}
					style:color={useCardRoute ? routeColor : undefined}
				>
					<Icon name="path" size={20} />
					{#if useCardRoute}<i><Icon name="check" size={10} stroke={3} /></i>{/if}
				</span>
				<span class="legend">卡片色</span>
			</button>
		{/if}
		<LabelToggle bind:named />
	{/snippet}
	<div class="decalHead">
		<p class="decalIntro legend">複製透明 PNG，貼到 IG 限動</p>
		<div class="decalTabs" role="group" aria-label="貼圖種類">
			{#each tabs as t}<button
					title={groups[t]}
					aria-label={groups[t]}
					aria-pressed={group === t}
					onclick={() => (prefs.selected = t)}
				>
					{named ? groups[t] : short[t]}
				</button>{/each}
		</div>
		<ColorPalette
			name="貼圖顏色"
			choices={inks}
			value={prefs.tone}
			choose={(k) => (prefs.tone = k)}
			custom={(k) => (prefs.tone = k)}
		/>
	</div>
	{#key group}
		<div id="stampGrid" class={group}>
			{#if group === 'custom'}
				<div class="customOptions">
					{#if metrics.length}
						<span><span class="legend">依序點選數據　</span>{active.length} / {Math.min(6, metrics.length)}</span>
					{/if}
					<div style:--choices={choices > 5 ? Math.ceil(choices / 2) : choices}>
						{#if canMap}
							<button
								title="路線"
								aria-label="路線"
								aria-pressed={map}
								onclick={() => (prefs.wantMap = !prefs.wantMap)}
							>
								<span class="symbol"><Icon name="path" size={20} /></span><span class="legend">路線</span>
							</button>
						{/if}
						{#each metrics as k}
							<button
								title={labels[k][0]}
								aria-label={labels[k][0]}
								aria-pressed={active.includes(k)}
								onclick={() => toggle(k)}
							>
								<span class="symbol"><Icon name={metricIcons[k]} size={20} /></span><span class="legend">
									{labels[k][0]}
								</span>
							</button>
						{/each}
					</div>
				</div>
			{/if}
			{#each tiles as spec (spec.id)}
				<StickerTile {spec} styled={!!spec.geo && useCardRoute} {date} {o} tone={prefs.tone} {notify} />
			{:else}
				<p class="context" aria-live="polite">
					{!canMap ? '請選擇至少一項數據' : metrics.length ? '請選擇路線或數據' : '請選擇路線'}
				</p>
			{/each}
		</div>
	{/key}
	<div class="decalFoot" class:warn={o.privacy === 'full'}>
		<RouteStatus data={o.data} privacy={o.privacy} {named} /><span class="legend">點圖複製</span>
	</div>
</Modal>
