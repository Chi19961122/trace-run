<script lang="ts">
	import { onDestroy } from 'svelte';
	import Icon from '$lib/ui/Icon.svelte';
	import { metricIcons } from './symbols';
	import { copyImage, download, RecentImage } from './io';
	import { colors, type Drawing } from './art';
	import { isLightColor, type Ink } from './model';
	import { makeSticker, stickerClass, type Spec } from './stickers';
	import Modal from './Modal.svelte';
	let {
		spec,
		o,
		date,
		tone,
		styled,
		notify
	}: { spec: Spec; o: Drawing; date: string; tone: Ink; styled: boolean; notify: (text: string) => void } =
		$props();
	const previewTone = $derived.by(() => {
		const type = stickerClass(tone);
		if (!styled) return type;
		const route = isLightColor(colors(o).routeColor) ? 'white' : 'black';
		return spec.keys?.length && type !== route ? 'mixed' : route;
	});
	const file = new RecentImage();
	let picture = $state.raw<{ blob: Blob; url: string } | null>(null);
	let failed = $state(false),
		backup = $state(false),
		copied = $state(false);
	let feedback: ReturnType<typeof setTimeout>;
	onDestroy(() => clearTimeout(feedback));
	const filename = $derived(`TRACE-${date}-${spec.id}.png`);
	const label = $derived(spec.id === 'custom' ? '自選組合' : spec.title);
	$effect(() => {
		const current = spec,
			drawing = o,
			color = tone,
			withStyle = styled;
		picture = null;
		clearTimeout(feedback);
		copied = false;
		failed = false;
		backup = false;
		void file
			.replace(() => makeSticker(current, drawing, color, withStyle))
			.then((result) => {
				if (result) picture = result;
			})
			.catch(() => {
				failed = true;
			});
		return () => file.discard();
	});
	async function copy() {
		const image = picture;
		if (!image) return;
		try {
			await copyImage(image.blob);
			if (image !== picture) return;
			clearTimeout(feedback);
			copied = true;
			feedback = setTimeout(() => (copied = false), 1600);
			notify('已複製，前往 IG 限動貼上');
		} catch {
			if (image === picture) backup = true;
		}
	}
	function save() {
		if (picture) download(picture.blob, filename);
	}
</script>

<div class={'tile ' + spec.id + ' ' + previewTone}>
	{#if failed}
		<div class="stampArt missing" title={spec.title}>
			<Icon name={spec.geo ? 'hide' : spec.keys?.length === 1 ? metricIcons[spec.keys[0]] : 'data'} size={26} />
			<span class="sr symbol">{spec.title}</span>
			無法產生貼圖
		</div>
		<div class="tileBottom legend">{spec.title}</div>
	{:else}
		<button
			class="stampArt"
			aria-busy={!picture}
			disabled={!picture}
			onclick={copy}
			aria-label={'複製' + spec.title}
			title={'複製' + spec.title}
		>
			{#if picture}
				<img src={picture.url} alt={label + '透明貼圖'} decoding="sync" draggable="false" />
			{:else}
				<span><Icon name="clock" size={20} /><span class="legend"> 製作中…</span></span>
			{/if}
		</button>
		<div class="tileBottom">
			<button
				class="copyText"
				class:copied
				disabled={!picture}
				onclick={copy}
				aria-label={'複製' + label + '貼圖'}
				title={'複製' + spec.title}
			>
				<Icon name={copied ? 'check' : 'copy'} size={19} /><span class="legend">{spec.title}</span>
			</button>
			<button
				aria-label={'下載' + spec.title}
				title={'下載' + spec.title + ' PNG'}
				disabled={!picture}
				onclick={save}
			>
				<Icon name="save" size={19} />
			</button>
		</div>
	{/if}
</div>

{#if backup && picture}
	<Modal title="儲存透明貼圖" kind="backup" close={() => (backup = false)}>
		<p>瀏覽器無法直接複製。請長按圖片複製，或儲存 PNG 再加入 IG 限動。</p>
		<div class={'backupArt ' + previewTone}>
			<img src={picture.url} alt={label + '透明貼圖'} />
		</div>
		<button class="blackBtn" onclick={save}><Icon name="save" size={19} />儲存 PNG</button>
	</Modal>
{/if}
