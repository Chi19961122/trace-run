<script module lang="ts">
	import type { RunShape } from '$lib/domain/types';

	/** 室內跑或 GPS 沒有位移時，連外層的路線空間也收起。 */
	export function hasRouteLine(route: RunShape['route']) {
		return route.some(([x, y]) => x !== route[0][0] || y !== route[0][1]);
	}
</script>

<script lang="ts">
	/** App 內看完整路線。分享圖另外處理起終點保護。 */
	let {
		route,
		width,
		height,
		stroke = 3.5
	}: { route: RunShape['route']; width: number; height: number; stroke?: number } = $props();

	const points = $derived.by(() => {
		if (route.length < 2) return [];
		const xs = route.map(([x]) => x);
		const ys = route.map(([, y]) => y);
		const left = Math.min(...xs), top = Math.min(...ys);
		const dx = Math.max(...xs) - left, dy = Math.max(...ys) - top;
		if (!dx && !dy) return [];

		// 留出兩端記號的空間。單軸路線只由有長度的那一軸決定縮放比例。
		const pad = stroke * 1.6;
		const scale = Math.min((width - 2 * pad) / dx, (height - 2 * pad) / dy);
		return route.map(([x, y]) => [
			+(width / 2 + (x - left - dx / 2) * scale).toFixed(1),
			+(height / 2 + (y - top - dy / 2) * scale).toFixed(1)
		]);
	});
	const start = $derived(points[0]);
	const end = $derived(points.at(-1));
</script>

{#if start && end}
	<svg viewBox={`0 0 ${width} ${height}`} style:max-width={`${width}px`} aria-hidden="true">
		<path
			d={`M${points.map((p) => p.join(' ')).join('L')}`}
			fill="none"
			stroke-width={stroke}
			stroke-linejoin="round"
			stroke-linecap="round"
		/>
		<circle cx={start[0]} cy={start[1]} r={stroke * 0.78} fill="var(--surface)" stroke-width={stroke * 0.56} />
		<circle cx={end[0]} cy={end[1]} r={stroke * 0.94} fill="var(--ink)" stroke="none" />
	</svg>
{/if}

<style>
	svg { display: block; width: 100%; stroke: var(--accent); }
</style>
