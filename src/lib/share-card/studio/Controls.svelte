<script lang="ts">
	import Icon from '$lib/ui/Icon.svelte';
	import { metricIcons } from './symbols';
	import {
		backgrounds,
		backgroundColors,
		detailLabels,
		readableInk,
		getBG,
		labels,
		metricKeys,
		hasRoute,
		visibleMetrics,
		type Change,
		type Metric,
		type Detail,
		type Tab,
		type Privacy
	} from './model';
	import type { Drawing } from './art';
	import ColorPalette, { presetColors } from './ColorPalette.svelte';
	import RouteStyles from './RouteStyles.svelte';
	let {
		tab,
		o,
		change,
		notify,
		pick,
		remove,
		confirmFull,
		status,
		retry,
		focused
	}: {
		tab: Tab;
		o: Drawing;
		change: Change;
		notify: (message: string) => void;
		pick: () => void;
		remove: () => void;
		confirmFull: () => void;
		status: 'waiting' | 'ready' | 'failed';
		retry: () => void;
		focused: string;
	} = $props();
	const keys = $derived(visibleMetrics(o.metrics, o.data));
	const available = $derived(metricKeys.filter((key) => o.data.values[key] != null));
	const detailIcons = {
		workoutType: 'flag',
		shoe: 'shoe',
		weather: 'sun',
		effort: 'load',
		weeklyKm: 'rise'
	} as const;
	const details = $derived((Object.keys(detailLabels) as Detail[]).filter((key) => o.data.details?.[key]));
	const ratios = ['9x16', '4x5', '1x1'] as const;
	const date = $derived(o.date === 'auto' ? o.style !== 2 : o.date);
	const sizes = ['小', '中', '大'];
	const alignment = {
		auto: 'automatic',
		top: 'alignTop',
		middle: 'alignMiddle',
		bottom: 'alignBottom'
	} as const;
	const places = { auto: '預設', top: '上', middle: '中', bottom: '下' } as const;
	const inks = { auto: '自動', black: '黑', white: '白' } as const;
	const accents = [{ value: 'auto', label: '預設色' }, ...presetColors];
	const fills = [
		{ value: 'auto', label: '原版背景' },
		{ value: 'paper', label: '米白背景', color: backgroundColors.paper },
		{ value: 'midnight', label: '午夜背景', color: backgroundColors.midnight },
		{ value: 'mint', label: '薄荷背景', color: backgroundColors.mint },
		{ value: 'blush', label: '杏桃背景', color: backgroundColors.blush }
	] as const;
	const photos = ['track', 'sunset'] as const;
	const sliders = [
		['遮罩', 'dark', 0, 85, 1],
		['縮放', 'zoom', 100, 200, 2],
		['上下', 'focus', 0, 100, 1]
	] as const;
	const privacyOptions: Privacy[] = ['cut', 'off', 'full'];
	const privacyIcons = { cut: 'shield', off: 'hide', full: 'path' } as const;
	const protections = $derived({
		cut: ['隱藏起終點', `起點和終點各隱藏 ${o.data.cutMeters} 公尺`],
		off: ['隱藏路線', '只分享數據，保留配速曲線'],
		full: ['完整路線', '可能透露住處或常去的地點']
	});
	function toggle(k: Metric) {
		if (keys.includes(k)) {
			if (keys.length === 1) return notify('至少保留一項數據');
			change({ metrics: keys.filter((m) => m !== k) });
		} else if (keys.length >= 6) notify('最多 6 項，先點一項取消');
		else change({ metrics: [...keys, k] });
	}
	function toggleDetail(key: Detail) {
		const selected = o.details;
		change({ details: selected.includes(key) ? selected.filter((d) => d !== key) : [...selected, key] });
	}
	function primary(k: Metric) {
		change({ metrics: [k, ...keys.filter((key) => key !== k)] });
	}
	function protect(k: Privacy) {
		if (k === 'full' && o.privacy !== 'full') confirmFull();
		else change({ privacy: k });
	}
	function caption(input: HTMLInputElement) {
		const value = Array.from(input.value).slice(0, 24).join('');
		if (input.value !== value) input.value = value;
		change({ caption: value }, 'caption');
	}
</script>

{#snippet accentPalette()}
	<div class="colorRow">
		<b class="legend">強調色</b>
		<ColorPalette
			name="強調色"
			choices={accents}
			value={o.accent}
			choose={(accent) => change({ accent })}
			custom={(accent) => change({ accent })}
		/>
	</div>
{/snippet}

{#snippet inkControls()}
	<div class="setting">
		<div class="settingName" title="字色">
			<Icon name="contrast" size={20} /><span class="legend">字色</span>
		</div>
		<div class="segments" role="group" aria-label="字色">
			{#each Object.entries(inks) as [k, label]}
				<button
					title={'字色 · ' + label}
					aria-label={label}
					aria-pressed={readableInk(o) === k}
					onclick={() => {
						const ink = k as keyof typeof inks;
						if (readableInk({ ...o, ink }) !== ink) return notify('字色太接近底色');
						change({ ink });
					}}
				>
					<span class="symbol">
						{#if k === 'auto'}<Icon name="automatic" size={18} />{:else}<i class={'inkdot ' + k}></i>{/if}
					</span>
					<span class="legend">{label}</span>
				</button>
			{/each}
		</div>
	</div>
{/snippet}

{#if tab === 'route'}
	{#if (o.style === 0 || o.style === 2) && hasRoute(o.data)}
		<RouteStyles {o} {change} />
		{@render accentPalette()}
	{/if}
	<div class="privacyTitle legend"><Icon name="shield" size={19} /><b>卡片與貼圖共用</b></div>
	{#if status === 'failed'}<p class="context">
			讀不到路線，仍可分享數據。<button class="retry" onclick={retry}>再試一次</button>
		</p>
	{:else if status === 'waiting'}<p class="context">正在讀取路線…</p>
	{:else if !o.data.hasGps}<p class="context">
			{o.data.parts.length ? '這筆紀錄沒有 GPS，仍可使用配速曲線。' : '沒有路線和分段資料，可以分享數據。'}
		</p>
	{:else}
		<div class="privacyList">
			{#each privacyOptions as k}
				<button
					aria-pressed={o.privacy === k}
					aria-label={protections[k].join('，')}
					onclick={() => protect(k)}
				>
					<Icon name={privacyIcons[k]} size={20} />
					<span>
						{protections[k][0]}<small class="legend" class:risk={k === 'full'}>{protections[k][1]}</small>
					</span>
					{#if k === 'cut'}<small class="symbol">各 {o.data.cutMeters} m</small>
					{:else if k === 'full'}<small class="symbol risk">可能透露住處</small>{/if}
					<i></i>
				</button>
			{/each}
		</div>
		{#if [1, 3].includes(o.style)}<p class="context legend">
				這款沒有路線圖。設定仍會套用於貼圖及其他版型。
			</p>{/if}
	{/if}
{:else if tab === 'data'}
	<div class="paneTitle">
		<div class="dataNote">
			<span class="legend">主數字</span>
			<label class="mainSelect">
				<Icon name="star" size={16} />
				{keys[0] ? labels[keys[0]][0] : '—'}<Icon name="down" size={16} />
				<select
					id="primary"
					aria-label="選擇主數字"
					value={keys[0]}
					onchange={(e) => primary(e.currentTarget.value as Metric)}
				>
					{#each keys as key (key)}<option value={key}>{labels[key][0]}</option>{/each}
				</select>
			</label>
		</div>
		<span><span class="legend">點選增減　</span>{keys.length} / {Math.min(6, available.length)}</span>
	</div>
	<div class="metrics">
		{#each available as k (k)}
			{@const pos = keys.indexOf(k)}
			{@const v = o.data.values[k]}
			<button
				aria-pressed={pos >= 0}
				class:focused={focused === k}
				title={labels[k][0]}
				aria-label={labels[k][0]}
				aria-describedby={'metric-' + k}
				onclick={() => toggle(k)}
			>
				<span class="index">
					{#if pos >= 0}{pos + 1}{:else}<Icon name="plus" size={15} />{/if}
				</span>
				<span class="name">
					<span class="symbol"><Icon name={metricIcons[k]} size={19} /></span><span class="legend">
						{labels[k][0]}
					</span>
				</span><strong id={'metric-' + k} class:long={(v?.length ?? 0) > 6}>
					{v}<small>{labels[k][2]}</small>
				</strong>
			</button>
		{/each}
	</div>
	{#if details.length}
		<div class="detailOptions" role="group" aria-label="顯示項目">
			{#each details as key (key)}
				{@const value = o.data.details?.[key]}
				<button
					title={detailLabels[key] + ' · ' + value}
					aria-label={detailLabels[key]}
					aria-describedby={'detail-' + key}
					aria-pressed={o.details.includes(key)}
					onclick={() => toggleDetail(key)}
				>
					<span class="symbol"><Icon name={detailIcons[key]} size={18} /></span>
					<span class="legend">{detailLabels[key]}</span>
					<span class="detailValue" id={'detail-' + key}>{value}</span>
					{#if o.details.includes(key)}<Icon name="check" size={14} stroke={2.6} />{/if}
				</button>
			{/each}
		</div>
	{/if}
{:else if tab === 'layout'}
	<div class="setting">
		<div class="settingName" title="尺寸"><Icon name="frame" size={20} /><span class="legend">尺寸</span></div>
		<div class="segments" role="group" aria-label="尺寸">
			{#each ratios as ratio}
				<button aria-pressed={o.ratio === ratio} onclick={() => change({ ratio })}>
					{ratio.replace('x', ':')}
				</button>
			{/each}
		</div>
	</div>
	<div class="setting">
		<div class="settingName" title="大小"><Icon name="type" size={20} /><span class="legend">大小</span></div>
		<div class="segments" role="group" aria-label="大小">
			{#each sizes as label, i}
				<button
					aria-label={label}
					title={'大小 · ' + label}
					aria-pressed={o.size === i}
					onclick={() => change({ size: i })}
				>
					<span class="symbol"><Icon name="type" size={14 + i * 5} stroke={2.3} /></span><span class="legend">
						{label}
					</span>
				</button>{/each}
		</div>
	</div>
	<div class="setting">
		<div class="settingName" title="位置"><Icon name="layout" size={20} /><span class="legend">位置</span></div>
		<div class="segments" role="group" aria-label="位置">
			{#each Object.entries(places) as [k, label]}
				<button
					title={'位置 · ' + label}
					aria-label={label}
					aria-pressed={o.place === k}
					onclick={() => change({ place: k as keyof typeof places })}
				>
					<span class="symbol"><Icon name={alignment[k as keyof typeof places]} size={19} /></span><span
						class="legend"
					>
						{label}
					</span>
				</button>{/each}
		</div>
	</div>
	{@render accentPalette()}
	{@render inkControls()}
	<div class="noteLine">
		<input
			id="caption"
			type="text"
			autocomplete="off"
			aria-label="加一句話"
			placeholder="加一句話…"
			value={o.caption}
			maxlength="48"
			oninput={(e) => caption(e.currentTarget)}
		/>
		<span>{Array.from(o.caption).length} / 24</span>
	</div>
	<div class="toggleRow">
		<button
			role="switch"
			title="日期"
			aria-label="日期"
			aria-checked={date}
			onclick={() => change({ date: !date })}
		>
			<Icon name="days" size={18} /><b class="legend">日期</b><span></span>
		</button>
		<button role="switch" title="TRACE" aria-checked={o.brand} onclick={() => change({ brand: !o.brand })}>
			TRACE<span></span>
		</button>
	</div>
{:else if tab === 'photo'}
	<div class="colorRow">
		<b class="legend">單色</b>
		<ColorPalette
			name="背景色"
			choices={fills}
			value={o.bg === 'solid' ? o.solid : o.bg}
			choose={(bg) => change({ bg })}
			custom={(solid) => change({ bg: 'solid', solid })}
		/>
	</div>
	<div class="photoRow">
		<button
			aria-label="去背"
			title="透明背景"
			aria-pressed={o.bg === 'transparent'}
			onclick={() => change({ bg: 'transparent' })}
		>
			<span class="swatch b-transparent"></span><b class="legend">去背</b>
		</button>
		{#each photos as k}
			<button
				aria-label={backgrounds[k] + '背景'}
				title={backgrounds[k] + '背景'}
				aria-pressed={o.bg === k}
				onclick={() => change({ bg: k })}
			>
				<span class={'swatch b-' + k}></span><b class="legend">{backgrounds[k]}</b>
			</button>
		{/each}
		<button
			onclick={pick}
			class="addImg"
			aria-label={o.photo ? '更換照片' : '加入自己的照片'}
			title={o.photo ? '更換照片' : '加入自己的照片'}
		>
			<Icon name="pluspic" size={21} /><span class="legend">{o.photo ? '更換照片' : '加入自己的照片'}</span>
			<span class="symbol">{o.photo ? '更換' : '照片'}</span>
		</button>
	</div>
	{#if o.bg === 'transparent'}{@render inkControls()}{/if}
	{#if o.photo}
		<div class="ownBtn">
			<button onclick={() => change({ bg: 'own' })} aria-pressed={o.bg === 'own'}>用我的照片</button>
			<button onclick={remove} aria-label="移除照片"><Icon name="close" size={18} /></button>
		</div>
	{/if}
	<div class="photoHint">
		<Icon name="lock" size={15} /><span class="legend">內建背景為示意圖。照片只在本機處理。</span><span
			class="symbol"
		>
			照片不上傳
		</span>
	</div>
	{#if ['track', 'sunset', 'own'].includes(getBG(o))}
		{#each sliders as [label, key, min, max, step]}
			<label class="slider" title={label}>
				<span class="symbol">
					<Icon name={key === 'dark' ? 'contrast' : key === 'zoom' ? 'zoom' : 'vertical'} size={18} />
				</span>
				<span class="legend">{label}</span><input
					type="range"
					{min}
					{max}
					{step}
					value={o[key]}
					aria-label={label}
					oninput={(e) => change({ [key]: e.currentTarget.valueAsNumber }, key)}
				/><output>{o[key]}%</output>
			</label>
		{/each}
	{/if}
{/if}
