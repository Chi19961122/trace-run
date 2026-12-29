<script lang="ts">
	import { dev } from '$app/environment';
	import { afterNavigate, onNavigate } from '$app/navigation';
	import { onMount } from 'svelte';
	import '../app.css';
	import { reload, store } from '$lib/state/runs.svelte';
	import Icon from '$lib/ui/Icon.svelte';
	import { cameFromInside } from '$lib/ui/nav';
	import { hush, say, toast } from '$lib/ui/toast.svelte';

	let { children } = $props();

	onNavigate((navigation) => {
		if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		return new Promise((resolve) => { document.startViewTransition(async () => { resolve(); await navigation.complete; }); });
	});

	$effect(() => { if (store.error) say(store.error); });
	afterNavigate(({ type, from, to }) => {
		if (type === 'link' && from && from.route.id !== '/share' && (to?.route.id === '/run' || to?.route.id === '/shoes')) cameFromInside();
	});

	onMount(() => {
		document.getElementById('app-boot')?.remove();
		void manageServiceWorker();
		void reload().catch(() => {
			store.ready = true;
			store.error = '無法讀取已存紀錄，仍可匯入和分享';
		});
	});

	/** dev 不註冊，並清掉殘留的快取：否則換 worktree 後會載到舊頁面而整頁白屏。 */
	async function manageServiceWorker(): Promise<void> {
		if (!('serviceWorker' in navigator)) return;
		try {
			if (!dev) return void (await navigator.serviceWorker.register('/service-worker.js?device'));
			const worker = await navigator.serviceWorker.getRegistration('/');
			if (worker?.active?.scriptURL === new URL('/service-worker.js?device', location.origin).href) await worker.unregister();
			for (const key of await caches.keys()) if (key.startsWith('trace-device-shell-')) await caches.delete(key);
		} catch { /* 沒有離線快取也能用 */ }
	}
</script>

{@render children()}

<div class="toast" role="status" aria-live="polite">
	{#if toast.now}
		<p><span>{toast.now.text}</span>{#if toast.now.action}<button aria-label={toast.now.action.label} onclick={() => { const run = toast.now?.action?.run; hush(); void run?.(); }}><Icon name="undo" size={20} stroke={2.2} /></button>{/if}</p>
	{/if}
</div>

<style>
	.toast { position: fixed; inset: auto 12px calc(var(--dock) + 24px); z-index: 30; display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; pointer-events: none; }
	p { display: flex; align-items: center; gap: 4px; min-height: 48px; min-width: 0; max-width: 100%; padding: 0 20px; border-radius: 12px; background: var(--ink); color: #fff; font-size: 0.9375rem; font-weight: 500; box-shadow: 0 12px 32px -8px rgb(28 34 51 / 0.5); pointer-events: auto; animation: rise 320ms var(--ease); }
	span { min-width: 0; overflow-wrap: anywhere; padding: 10px 0; text-wrap: balance; }
	button { flex: none; display: grid; place-items: center; width: 44px; margin-right: -14px; }
	@keyframes rise { from { opacity: 0; transform: translateY(12px); } }
</style>
