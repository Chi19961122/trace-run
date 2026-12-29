<script lang="ts">
	import { shoeDistance } from '$lib/domain/stats';
	import type { Shoe } from '$lib/domain/types';
	import { reload, store } from '$lib/state/runs.svelte';
	import { archiveShoe, restoreShoe, setDefaultShoe } from '$lib/storage/db';
	import Icon from '$lib/ui/Icon.svelte';
	import Ring from '$lib/ui/Ring.svelte';
	import ShoeForm from '$lib/ui/ShoeForm.svelte';
	import { say } from '$lib/ui/toast.svelte';
	import TopBar from '$lib/ui/TopBar.svelte';

	const active = $derived(store.shoes.filter((s) => !s.archived)), archived = $derived(store.shoes.filter((s) => s.archived));
	const now = $derived(active.find((s) => s.isDefault)), others = $derived(active.filter((s) => !s.isDefault));
	const km = (m: number) => (m / 1000).toFixed(0);
	let adding = $state(false);

	async function act(work: Promise<void>) {
		try { await work; await reload(); return true; } catch { say('沒有存進去，請再試一次'); return false; }
	}
	async function archive(s: Shoe) {
		const { id, name, isDefault } = s;
		if (await act(archiveShoe(id))) say(name, { label: '復原', run: () => act(restoreShoe(id, isDefault)) });
	}
	async function wear(s: Shoe) { const { id, name } = s, before = now?.id; if (await act(setDefaultShoe(id))) say(`換上 ${name}`, before ? { label: '復原', run: () => act(setDefaultShoe(before)) } : undefined); }
</script>

<svelte:head><title>跑鞋 | TRACE</title></svelte:head>

<TopBar title="跑鞋">
	{#if active.length}
		<button class="icon" aria-label="新增跑鞋" onclick={() => (adding = true)}><Icon name="plus" stroke={2.2} /></button>
	{/if}
</TopBar>

<main class="wrap">
	{#if now}
		{@const d = shoeDistance(now, store.runs)}
		{@const remaining = now.reminderDistanceMeters - d}
		{@const near = remaining > 0 && remaining < 1000}
		{@const distance = near ? String(d / 1000) : km(d)}
		<section class="box hero" aria-label="現在穿">
			<div class="heading">
				<span><Icon name="shoe" size={22} />現在穿</span>
				<button class="icon" aria-label="不穿了，收起來" onclick={() => archive(now)}><Icon name="box" size={21} /></button>
			</div>
			<h2>{now.name}</h2>
			<Ring part={d / now.reminderDistanceMeters} size={216} thick={12}>
				<b class="figure" style:--digits={distance.length}>{distance}</b>
				<span class="muted">/ {km(now.reminderDistanceMeters)} km</span>
			</Ring>
			{#if remaining > 0}
				<p><span class="sr">離 {km(now.reminderDistanceMeters)} 公里</span>還有 <strong>{near ? `${remaining} 公尺` : `${km(remaining)} 公里`}</strong></p>
			{:else}
				<p class="warning"><Icon name="alert" size={21} />里程到了，留意緩震和外底</p>
			{/if}
		</section>
	{:else if store.ready && !active.length}
		<button class="box first" aria-label="新增跑鞋，加入現在穿的鞋" onclick={() => (adding = true)}>
			<Icon name="shoe" size={52} stroke={1.5} />
			<span><Icon name="plus" size={22} stroke={2.2} />新增跑鞋</span>
		</button>
	{/if}

	{#if others.length}
		<section class="box list">
			<h2>換穿跑鞋</h2>
			<ul aria-label="其他">
				{#each others as s (s.id)}
					{@const d = shoeDistance(s, store.runs)}
					{@const due = d >= s.reminderDistanceMeters}
					<li>
						<button class="wear" aria-label={`換穿這雙：${s.name}，${km(d)} 公里${due ? '，里程到了' : ''}`} onclick={() => wear(s)}>
							<span class="row">
								<b>{s.name}</b>
								<span class="distance" class:warning={due}>{#if due}<Icon name="alert" size={18} />{/if}{km(d)} km</span>
							</span>
							<span class="track"><i class:due style:width={`${Math.min(100, (d / s.reminderDistanceMeters) * 100)}%`}></i></span>
						</button>
						<button class="icon" aria-label={`收起 ${s.name}`} onclick={() => archive(s)}><Icon name="box" size={21} /></button>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
	{#if archived.length}
		<section class="box list gone">
			<h2>收起來的</h2>
			<ul aria-label="收起來的">
				{#each archived as s (s.id)}
					<li>
						<span class="row"><b>{s.name}</b><span class="distance">{km(shoeDistance(s, store.runs))} km</span></span>
						<button class="icon" aria-label={`拿回 ${s.name}`} onclick={() => act(restoreShoe(s.id))}><Icon name="undo" size={21} /></button>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</main>

<ShoeForm bind:open={adding} />

<style>
	main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; padding-top: 8px; padding-bottom: calc(48px + env(safe-area-inset-bottom)); }
	.first span, .heading span, .distance, .warning { display: flex; align-items: center; gap: 6px; }
	.first { display: grid; justify-items: center; gap: 18px; padding-block: 44px; color: var(--muted); }
	.first span { color: var(--accent-text); font-size: 1.125rem; font-weight: 700; }

	.hero { display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; gap: 16px; padding-block: 10px 22px; text-align: center; }
	.heading { display: flex; align-items: center; justify-content: space-between; width: 100%; color: var(--muted); font-size: 0.9375rem; font-weight: 700; }
	main .icon { margin-right: -8px; }
	.hero h2 { font-size: 1.5rem; font-weight: 800; line-height: 1.3; overflow-wrap: anywhere; }
	.figure { font-size: clamp(1rem, calc(232px / var(--digits)), 3.75rem); }
	.hero .muted { margin-top: 6px; font-weight: 600; }
	.hero p { color: var(--muted); }
	.hero strong { color: var(--ink); font-size: 1.125rem; }
	.hero .warning, .warning { color: var(--danger-text); }
	.warning :global(svg) { flex: none; }

	.list { padding-block: 16px 10px; }
	.list h2 { margin-bottom: 4px; font-size: 1.0625rem; font-weight: 700; }
	li { display: flex; align-items: center; gap: 12px; }
	.wear, .row { flex: 1; min-width: 0; }
	.wear { display: grid; grid-template-columns: minmax(0, 1fr); gap: 9px; padding-block: 12px; text-align: left; }
	.row { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 3px 10px; overflow-wrap: anywhere; }
	.row b { font-weight: 650; }
	.distance { font-size: 0.9375rem; font-weight: 700; }
	.track { height: 6px; overflow: hidden; border-radius: 3px; background: var(--surface-raised); }
	.track i { display: block; height: 100%; border-radius: inherit; background: var(--column-2); }
	.track .due { background: var(--accent); }
	.gone .row { padding-block: 10px; color: var(--muted); }
</style>
