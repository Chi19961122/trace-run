<script lang="ts">

	/** 一條曲線。給 read 就能用手指或方向鍵讀出每一點；不給就只是小圖。 */
	let { values, height, color = 'var(--accent)', width: thick = 3.5, area = true, behind, max: span, unit = false, label = '', read }: {
		values: number[]; height: number; color?: string; width?: number; area?: boolean;
		/** 墊在後面比較用的灰線，和主線同一個刻度。 */
		behind?: number[];
		/** 橫軸總共幾格；主線還沒走到底時用。 */
		max?: number;
		/** 數值已經整理成 0～1（spread）。平穩的跑步就畫得平，不硬拉高。 */
		unit?: boolean;
		label?: string; read?: (at: number) => string;
	} = $props();
	const id = $props.id();
	let w = $state(0), at = $state<number>();
	const pad = $derived(thick + (read ? 6 : behind ? 3 : 0));
	const range = $derived.by(() => { const all = behind ? [...values, ...behind] : values, lo = Math.min(...all, ...(unit ? [0] : [])), hi = Math.max(...all, ...(unit ? [1] : [])); return { lo, d: hi - lo || 1 }; });
	const n = $derived((span ?? values.length) - 1 || 1);
	const xy = (v: number, i: number) => [(i / n) * w, pad + (1 - (v - range.lo) / range.d) * (height - pad * 2)];
	const path = (v: number[]) => `M${(v.length > 1 ? v : [v[0], v[0]]).map((y, i) => xy(y, i).map((c) => c.toFixed(1)).join(' ')).join('L')}`;
	const line = $derived(w ? path(values) : '');
	const endX = $derived(((values.length - 1) / n) * w);
	const dot = $derived(at === undefined ? undefined : xy(values[Math.round(at * (values.length - 1))], Math.round(at * (values.length - 1))));

	const move = (e: PointerEvent) => { const b = (e.currentTarget as HTMLElement).getBoundingClientRect(); at = Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)); };
	function keys(e: KeyboardEvent) {
		const by = { ArrowLeft: -0.02, ArrowRight: 0.02, Home: -1, End: 1 }[e.key];
		if (by === undefined) return;
		e.preventDefault(); e.stopPropagation();
		at = Math.min(1, Math.max(0, (at ?? 0) + by));
	}
</script>

{#snippet plot()}
	{#if w}
		<svg width={w} {height} class:comparison={!!behind} aria-hidden="true">
			{#if area}<linearGradient {id} x2="0" y2="1"><stop stop-color={color} stop-opacity="0.26" /><stop offset="1" stop-color={color} stop-opacity="0" /></linearGradient><path d={`${line}L${endX} ${height}L0 ${height}Z`} fill={`url(#${id})`} />{/if}
			<g fill="none" stroke-linecap="round" stroke-linejoin="round">
				{#if behind?.length}<path d={path(behind)} stroke="var(--line-strong)" stroke-width="2" stroke-dasharray="4 5" />{/if}
				<path d={line} stroke={color} stroke-width={thick} />
			</g>
			{#if behind && values.length}
				<circle cx={endX} cy={xy(values[values.length - 1], values.length - 1)[1]} r="4" fill={color} stroke="var(--surface)" stroke-width="1.5" />
			{/if}
			{#if dot}<line x1={dot[0]} x2={dot[0]} y1="0" y2={height} stroke="var(--line-strong)" stroke-width="1" /><circle cx={dot[0]} cy={dot[1]} r="6" fill={color} stroke="var(--surface)" stroke-width="3" />{/if}
		</svg>
	{/if}
{/snippet}

{#if read}
	<div class="plot read" bind:clientWidth={w} style:height={`${height}px`} role="slider" tabindex="0" aria-label={label} aria-valuemin="0" aria-valuemax="100" aria-valuenow={Math.round((at ?? 0) * 100)} aria-valuetext={read(at ?? 0)}
		onpointerdown={(e) => { e.currentTarget.focus({ preventScroll: true }); move(e); }} onpointermove={(e) => { if (e.pointerType === 'mouse' || e.buttons) move(e); }} onpointerleave={(e) => { if (e.pointerType === 'mouse') at = undefined; }} onpointercancel={() => (at = undefined)} onfocus={(e) => { if (e.currentTarget.matches(':focus-visible')) at ??= 0; }} onblur={() => (at = undefined)} onkeydown={keys}>
		{@render plot()}
		{#if at !== undefined && dot}<output style:left={`clamp(min(50%, 6rem), ${dot[0]}px, max(50%, 100% - 6rem))`}>{read(at)}</output>{/if}
	</div>
{:else}<div class="plot" bind:clientWidth={w} style:height={`${height}px`}>{@render plot()}</div>{/if}

<style>
	.plot { position: relative; min-width: 0; } svg { display: block; position: absolute; inset: 0; }
	.comparison { overflow: visible; }
	.read { touch-action: pan-y; cursor: crosshair; } .read:focus { outline: none; } .read:focus-visible { outline: 2.5px solid var(--accent-text); outline-offset: -2px; border-radius: 12px; }
	output { position: absolute; top: -14px; max-width: 100%; overflow-wrap: anywhere; transform: translateX(-50%); padding: 5px 12px; border-radius: 14px; background: var(--ink); color: #fff; font-size: 0.875rem; font-weight: 600; text-align: center; pointer-events: none; }
</style>
