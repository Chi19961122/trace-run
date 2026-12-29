<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { runTime } from '$lib/domain/insight';
	import type { Run, RunShape } from '$lib/domain/types';
	import { showShape, store } from '$lib/state/runs.svelte';
	import { draw, type Drawing, type Hit, type Images } from '$lib/share-card/studio/art';
	import {
		cardData,
		cardDetails,
		defaults,
		hasRoute,
		visibleMetrics,
		restore,
		privacyText,
		tabs,
		titles,
		type Tab,
		type Settings
	} from '$lib/share-card/studio/model';
	import {
		decodePhoto,
		download,
		loadArt,
		png,
		outputSize,
		RecentImage,
		shareImage
	} from '$lib/share-card/studio/io';
	import { logoPaths } from '$lib/share-card/studio/wordmark';
	import Controls from '$lib/share-card/studio/Controls.svelte';
	import LabelToggle from '$lib/share-card/studio/LabelToggle.svelte';
	import RouteStatus from '$lib/share-card/studio/RouteStatus.svelte';
	import type { StickerPreferences } from '$lib/share-card/studio/stickers';
	import StickerSheet from '$lib/share-card/studio/StickerSheet.svelte';
	import Modal from '$lib/share-card/studio/Modal.svelte';
	import '$lib/share-card/studio/studio.css';
	import Icon from './Icon.svelte';
	let { run, back, canGoBack, demoShape }: { run: Run; back: string; canGoBack: boolean; demoShape?: RunShape } = $props();
	function leave(event: MouseEvent) {
		// 從首頁或當趟進來才能退一步。書籤、重新整理或站外開啟都走安全的站內連結。
		if (!canGoBack) return;
		event.preventDefault();
		window.history.back();
	}
	const compact = new MediaQuery('(max-width: 799px)');
	let named = $state(false);
	// 同一趟可反覆預覽不同版本，週里程只能算一次。
	const manual = $derived(run.source === 'manual');
	const historyRuns = $derived(demoShape ? [run]
		: manual && !store.runs.some(r => r.id === run.id) ? [run, ...store.runs]
		: store.preview?.run.id === run.id
		? [run, ...store.runs.filter(r => r.source !== 'file' || r.startMs !== run.startMs ||
			r.durationSeconds !== run.durationSeconds || r.distanceMeters !== run.distanceMeters)]
		: store.runs);
	const details = $derived(cardDetails(run, historyRuns, store.shoes.find((s) => s.id === run.shoeId)?.name));
	const startTime = $derived(historyRuns.some((r) => r.date === run.date && r.id !== run.id) ? runTime(run) : '');
	const filename = $derived(`TRACE-${run.date}.png`);
	const alt = $derived(`${run.date}，${run.distanceMeters / 1000} 公里的分享圖`);
	let shape = $state.raw<RunShape>();
	let status = $state<'waiting' | 'ready' | 'failed'>('waiting');
	let images = $state.raw<Images>();
	let photo = $state.raw<ImageBitmap | null>(null);
	let upload: HTMLInputElement;
	let photoJob = 0,
		disposed = false;
	let decoding = $state(false),
		initialized = $state(false);
	const newStyle = () => defaults(run.source);
	let settings = $state.raw<Settings>(newStyle());
	const privacy = $derived(settings.privacy);
	const data = $derived({ ...cardData(run, shape, privacy), details });
	const styles = $derived(manual ? ['數字', '海報', '照片'] : data.parts.length ? titles : titles.slice(0, -1));
	const o = $derived<Drawing>({
		...settings,
		style: settings.style < styles.length ? settings.style : 0,
		data, photo, images: images ?? { track: null, sunset: null }
	});
	const size = $derived(outputSize(o));
	const cutout = $derived(o.bg === 'transparent');
	const light = $derived(cutout && o.ink !== 'black');
	let prev = $state.raw<Settings[]>([]),
		next = $state.raw<Settings[]>([]);
	let active = $state<Tab>('style'),
		focused = $state('');
	const tools = $derived((Object.keys(tabs) as Tab[]).filter(k => !manual || k !== 'route'));
	const tab = $derived(active === 'style' && !compact.current ? 'data' : active);
	let pane: HTMLElement;
	let modal = $state<'full' | 'stickers' | 'expand' | null>(null);
	let stickers = $state<StickerPreferences>();
	function openStickers() {
		stickers ??= {
			selected: 'usual', tone: 'white', useCardRoute: false,
			custom: visibleMetrics(o.metrics, data), wantMap: hasRoute(data)
		};
		modal = 'stickers';
	}
	let flash = $state('');
	let timer: ReturnType<typeof setTimeout>, focusTimer: ReturnType<typeof setTimeout>;
	function notify(message: string) {
		clearTimeout(timer);
		flash = message;
		timer = setTimeout(() => (flash = ''), 2600);
	}
	let routeJob = 0;
	function skipRoute() {
		routeJob++;
		status = 'failed';
	}
	async function loadRoute() {
		const job = ++routeJob;
		status = 'waiting';
		try {
			if (demoShape) shape = demoShape;
			else if (!manual)
				await showShape(run.id, (value) => {
					if (!disposed && job === routeJob) {
						shape = value;
						status = 'ready';
					}
				});
			if (!disposed && job === routeJob) status = 'ready';
		} catch {
			if (!disposed && job === routeJob) status = 'failed';
		}
	}
	onMount(() => {
		void loadArt().then((art) => {
			if (disposed) return;
			images = art;
			initialized = true;
		});
		void loadRoute();
		return () => {
			disposed = true;
			photoJob++;
			photo?.close();
			clearTimeout(timer);
			clearTimeout(focusTimer);
		};
	});
	let lastBatch = '',
		lastTime = 0;
	function change(patch: Partial<Settings>, batch = '') {
		const s = { ...settings, ...patch };
		if (JSON.stringify(settings) === JSON.stringify(s)) return;
		if (!batch || batch !== lastBatch || Date.now() - lastTime > 700) {
			prev = [...prev.slice(-39), settings];
		}
		lastBatch = batch;
		lastTime = Date.now();
		next = [];
		settings = s;
	}
	function undoRedo(undo: boolean) {
		const earlier = (undo ? prev : next).at(-1);
		if (!earlier) return;
		const target = restore(earlier, settings, Boolean(photo));
		if (target.privacy !== earlier.privacy) notify('已保留路線隱私設定');
		if (undo) {
			prev = prev.slice(0, -1);
			next = [...next, settings];
		} else {
			next = next.slice(0, -1);
			prev = [...prev, settings];
		}
		lastBatch = '';
		settings = target;
	}
	function style(index: number) {
		const i = (index + styles.length) % styles.length;
		if (i !== o.style) change({ style: i });
	}
	function select(k: Tab, key = '') {
		active = k;
		focused = key;
		clearTimeout(focusTimer);
		focusTimer = setTimeout(() => (focused = ''), 1300);
		void tick().then(() => {
			if (!pane) return;
			pane.scrollTop = 0;
			if (key === 'caption') pane.querySelector<HTMLInputElement>('input[type=text]')?.focus();
			else if (key === 'details') pane.querySelector('.detailOptions')?.scrollIntoView({ block: 'nearest' });
			else if (key) pane.querySelector('.focused')?.scrollIntoView({ block: 'nearest' });
		});
	}
	function reset() {
		clearPhoto();
		change({
			...newStyle(),
			privacy: privacy === 'off' ? 'off' : 'cut'
		});
		select('style');
	}
	function clearPhoto() {
		photoJob++;
		decoding = false;
		photo?.close();
		photo = null;
	}
	function remove() {
		clearPhoto();
		change({ bg: o.bg === 'own' ? 'auto' : o.bg });
	}
	async function readPhoto() {
		const file = upload.files?.[0];
		upload.value = '';
		if (!file) return;
		const id = ++photoJob;
		decoding = true;
		try {
			const bitmap = await decodePhoto(file);
			if (disposed || id !== photoJob) {
				bitmap.close();
				return;
			}
			photo?.close();
			photo = bitmap;
			change({ bg: 'own', focus: 50, zoom: 100 });
		} catch (error) {
			if (id === photoJob) notify(error instanceof Error ? error.message : '照片無法開啟');
		} finally {
			if (id === photoJob) decoding = false;
		}
	}

	const recent = new RecentImage();
	let live = $state<HTMLCanvasElement>();
	let current = $state.raw<{ url: string; blob: Blob; hits: Hit[]; drawing: Drawing } | null>(null);
	let failure = $state(''),
		attempt = $state(0);
	const ready = $derived(
		Boolean(current && current.drawing === o && status !== 'waiting' && !failure && !decoding)
	);
	$effect(() => {
		const drawing = o,
			hits: Hit[] = [];
		void attempt;
		failure = '';
		const canvas = live;
		if (!initialized || decoding || status === 'waiting' || !canvas) return;
		try {
			draw(canvas, drawing, hits);
		} catch {
			failure = '無法製作圖片，請再試一次';
			return;
		}
		const frame = requestAnimationFrame(() => {
			void recent
				.replace(() => png(canvas))
				.then((result) => {
					if (result) current = { ...result, hits, drawing };
				})
				.catch(() => {
					failure = '無法製作圖片，請再試一次';
				});
		});
		return () => {
			cancelAnimationFrame(frame);
			recent.discard();
		};
	});
	function thumbnail(cv: HTMLCanvasElement, opts: Drawing) {
		function paint(value: Drawing) {
			try {
				// 改 canvas 高度會清掉像素。先更新比例，再畫縮圖。
				const size = outputSize(value);
				const height = Math.round((cv.width * size.height) / size.width);
				if (cv.height !== height) cv.height = height;
				draw(cv, value);
			} catch {
				cv.getContext('2d')?.clearRect(0, 0, cv.width, cv.height);
			}
		}
		paint(opts);
		return { update: paint };
	}
	function deliver(share: boolean) {
		if (!ready || !current) return;
		if (share) void shareImage(current.blob, filename).catch(() => notify('無法分享，請改用儲存圖片'));
		else download(current.blob, filename);
	}
	let start: { x: number; y: number; id: number } | undefined;
	function begin(e: PointerEvent) {
		start = { x: e.clientX, y: e.clientY, id: e.pointerId };
	}
	function finish(e: PointerEvent) {
		if (!start || start.id !== e.pointerId) return;
		const dx = e.clientX - start.x,
			dy = e.clientY - start.y;
		start = undefined;
		if (Math.abs(dx) > 42 && Math.abs(dx) > 1.4 * Math.abs(dy)) {
			style(o.style + (dx < 0 ? 1 : -1));
			return;
		}
		if (!current || !ready || Math.hypot(dx, dy) > 10) return;
		const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
		const x = ((e.clientX - b.left) * 1080) / b.width,
			y = ((e.clientY - b.top) * size.height) / b.height;
		const key = current.hits.find((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h)?.key;
		if (key?.startsWith('metric:')) select('data', key.slice(7));
		else if (key === 'details') select('data', 'details');
		else if (key === 'route') select('route');
		else if (key === 'caption') select('layout', 'caption');
		else modal = 'expand';
	}
	function shortcuts(e: KeyboardEvent) {
		if (
			modal ||
			e.defaultPrevented ||
			e.target instanceof HTMLInputElement ||
			e.target instanceof HTMLSelectElement
		)
			return;
		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
			e.preventDefault();
			undoRedo(!e.shiftKey);
		} else if (e.key === 'ArrowRight') style(o.style + 1);
		else if (e.key === 'ArrowLeft') style(o.style - 1);
	}
</script>

<svelte:window onkeydown={shortcuts} />
<div class="trace-studio" class:named style:--ratio={size.width / size.height}>
	<div class="editor" id="editor" data-tab={tab}>
		<header class="bar">
			<a class="back" aria-label="返回" href={back} data-sveltekit-replacestate onclick={leave}>
				<Icon name="back" size={22} />
			</a>
			<div class="brand">
				<svg viewBox="-2 -3 402 86" role="img" aria-label="TRACE">
					<g fill="currentColor" fill-rule="evenodd" transform="matrix(1,0,-.195,1,15.6,0)">
						{#each logoPaths as d}<path {d} />{/each}
					</g>
				</svg>
			</div>
			<span class="barsep"></span>
			<span class="runData" class:timed={!!startTime}>
				{#if demoShape}<b>範例</b>{:else}<time datetime={run.date}>{run.date.slice(5).replace('-', '/')}{startTime ? ' ' + startTime : ''}</time>{/if}
				{#if data.values.distance}
					<span class="separator" aria-hidden="true">·</span>
					<span class="km">{data.values.distance} km</span>
				{/if}
			</span>
			<div class="history">
				<LabelToggle bind:named />
				<button title="復原" aria-label="復原" disabled={!prev.length} onclick={() => undoRedo(true)}>
					<Icon name="undo" /><span class="legend">復原</span>
				</button>
				<button title="重做" aria-label="重做" disabled={!next.length} onclick={() => undoRedo(false)}>
					<Icon name="redo" /><span class="legend">重做</span>
				</button>
				<button id="reset" title="回到初始設定" aria-label="重設" onclick={reset}>
					<Icon name="retry" /><span class="legend">重設</span>
				</button>
			</div>
		</header>
		<main id="workspace">
			<section class="stage" aria-label="分享卡預覽">
				<div class="stageFormat legend">
					<Icon name="frame" />{o.ratio.replace('x', ':')}
				</div>
				<button
					class="expand"
					disabled={!ready}
					onclick={() => (modal = 'expand')}
					aria-label="放大預覽"
					title="放大預覽"
				>
					<Icon name="expand" />
				</button>
				<div class="cardZone">
					<button
						class="arrow prev"
						title="上一個版型"
						aria-label="上一個版型"
						onclick={() => style(o.style - 1)}
					>
						<Icon name="left" />
					</button>
					<div id="cardWrap" class:cutout class:light aria-busy={!ready && !failure}>
						{#if initialized && status !== 'waiting' && !decoding}
							<canvas
								bind:this={live}
								class="live"
								class:inactive={!!failure || (cutout && ready)}
								width="1080"
								height={size.height}
								aria-hidden="true"
							></canvas>
						{/if}
						{#if failure}
							<button class="renderNotice" onclick={() => attempt++}>{failure}</button>
						{:else if ready && current}
							<img
								id="art"
								{alt}
								src={current.url}
								draggable="false"
								onpointerdown={begin}
								onpointerup={finish}
								onpointercancel={() => (start = undefined)}
							/>
						{:else if status === 'waiting'}
							<button class="renderNotice" onclick={skipRoute}>讀取路線中…<span>先分享數據</span></button>
						{:else if !initialized || decoding}
							<span class="renderNotice" role="status">
								{decoding ? '正在載入照片…' : '製作中…'}
							</span>
						{/if}
					</div>
					<button
						class="arrow next"
						title="下一個版型"
						aria-label="下一個版型"
						onclick={() => style(o.style + 1)}
					>
						<Icon name="right" />
					</button>
				</div>
				{#if !manual}
				<button
					id="privacy"
					title={status === 'ready' ? privacyText(data, privacy) : undefined}
					aria-label={status === 'ready' ? privacyText(data, privacy) : undefined}
					class="safety"
					class:compactCut={status === 'ready' && privacy === 'cut' && hasRoute(data)}
					class:warn={o.privacy === 'full'}
					onclick={() => (status === 'failed' ? loadRoute() : select('route'))}
				>
					{#if status === 'failed'}<Icon name="retry" size={16} />讀不到路線，點此重試
					{:else if status === 'waiting'}正在讀取路線
					{:else}<RouteStatus {data} {privacy} {named} />{/if}
					<Icon name="right" size={14} />
				</button>
				{/if}
			</section>
			<aside class="dock" aria-label="編輯分享卡">
				<div class="styles">
					<div class="sectionTitle legend">
						<h1>分享卡</h1>
						<span class="format">{size.width} × {size.height} <b>PNG</b></span>
					</div>
					<div class="styleList" role="group" aria-label="版型">
						{#each styles as title, i}
							<button
								title={title + '版'}
								aria-label={title + '版'}
								aria-pressed={o.style === i}
								onclick={() => style(i)}
							>
								<span class="mini" class:cutout class:light>
									<canvas width="180" aria-hidden="true" use:thumbnail={{ ...o, style: i }}></canvas><b>
										<Icon name="check" size={13} />
									</b>
								</span>
								<span class="legend">{title}</span>
							</button>
						{/each}
					</div>
				</div>
				<nav id="toolbar" aria-label="調整項目">
					{#each tools as k (k)}
						{@const name = tabs[k]}
						<button
							aria-pressed={tab === k}
							class={'t-' + k}
							aria-label={name}
							title={name}
							onclick={() => select(k)}
						>
							<Icon name={k === 'route' ? 'path' : k === 'layout' ? 'adjust' : k} /><span class="legend">
								{name}
							</span>
						</button>
					{/each}
				</nav>
				<section id="pane" aria-label="自訂內容" bind:this={pane}>
					<Controls
						{tab}
						{o}
						{change}
						{notify}
						pick={() => upload.click()}
						{remove}
						{status}
						retry={loadRoute}
						confirmFull={() => (modal = 'full')}
						{focused}
					/>
				</section>
				<div class="footer">
					<button
						class="save"
						onclick={() => deliver(false)}
						disabled={!ready}
						aria-label="儲存圖片"
						title="儲存圖片"
					>
						<Icon name="save" /><span class="legend">儲存</span>
					</button>
					<button
						class="stickers"
						aria-label="複製貼圖"
						title="複製貼圖"
						disabled={!initialized || status === 'waiting'}
						onclick={openStickers}
					>
						<Icon name="sticker" /><span>{named ? '複製貼圖' : '貼圖'}</span>
					</button>
					<button class="send" title="分享" aria-label="分享" disabled={!ready} onclick={() => deliver(true)}>
						<Icon name="share" /><span class="legend">分享</span>
					</button>
				</div>
			</aside>
		</main>
		<input
			bind:this={upload}
			aria-label="選照片"
			hidden
			type="file"
			accept="image/jpeg,image/png,image/webp,image/avif,image/heic,image/heif,image/gif"
			onchange={readPhoto}
		/>
	</div>
	{#if modal === 'stickers' && stickers}
		<StickerSheet {o} bind:prefs={stickers} date={run.date} bind:named close={() => (modal = null)} />
	{:else if modal === 'full'}
		<Modal title="要顯示完整路線嗎？" kind="warning" close={() => (modal = null)}>
			<p>分享卡和貼圖都會露出起點和終點，可能透露住處或常去的地點。只套用在這次編輯。</p>
			<div class="warningActions">
				<button onclick={() => (modal = null)}>取消</button>
				<button
					class="blackBtn"
					onclick={() => {
						change({ privacy: 'full' });
						modal = null;
					}}
				>
					顯示完整路線
				</button>
			</div>
		</Modal>
	{:else if modal === 'expand' && current}
		<Modal title={named ? '分享卡預覽' : '預覽'} kind="expand" close={() => (modal = null)}>
			{#snippet actions()}<LabelToggle bind:named />{/snippet}
			<div class="expanded" class:cutout class:light><img src={current.url} alt="放大分享卡" /></div>
			<p>
				<span class="legend">{size.width} × {size.height} PNG</span>
				{#if !manual}<span class="previewPrivacy" class:warn={o.privacy === 'full'}>
					<RouteStatus {data} {privacy} {named} />
				</span>{/if}
			</p>
			<button
				class="blackBtn"
				aria-label="儲存圖片"
				title="儲存圖片"
				disabled={!ready}
				onclick={() => deliver(false)}
			>
				<Icon name="save" size={21} /><span class="legend">儲存圖片</span>
			</button>
		</Modal>
	{/if}
	<div role="status" aria-live="polite" class="msg" class:on={flash}>{flash}</div>
</div>
