<script lang="ts">
	import type { Change, Settings } from './model';
	let { o, change }: { o: Settings; change: Change } = $props();
	const lines = [
		['solid', '實線'],
		['outline', '外框'],
		['gradient', '漸層']
	] as const;
	const widths = [
		[0, '細線', 1.6],
		[1, '標準線', 3.6],
		[2, '粗線', 6]
	] as const;
	const curve = 'M3 18 L11 7 Q14 3 17 8 L21 15 Q23 19 26 15 L33 6';
	const gradientId = $props.id();
</script>

<div class="routeStyles">
	<div class="segments" role="group" aria-label="路線樣式">
		{#each lines as [routeStyle, label]}
			<button
				type="button"
				aria-label={label}
				title={label}
				aria-pressed={o.routeStyle === routeStyle}
				onclick={() => change({ routeStyle })}
			>
				<svg
					class="symbol"
					aria-hidden="true"
					width="34"
					height="24"
					viewBox="0 0 36 24"
					fill="none"
					stroke-linecap="round"
					stroke-linejoin="round"
				>
					{#if routeStyle === 'gradient'}
						<defs>
							<linearGradient id={gradientId}>
								<stop stop-color="#fa4b20" />
								<stop offset="1" stop-color="#6534dc" />
							</linearGradient>
						</defs>
						<path d={curve} stroke={'url(#' + gradientId + ')'} stroke-width="4" />
					{:else if routeStyle === 'outline'}
						<path d={curve} stroke="currentColor" stroke-width="5.8" />
						<path d={curve} stroke="white" stroke-width="2.2" />
					{:else}
						<path d={curve} stroke="currentColor" stroke-width="3.8" />
					{/if}
				</svg>
				<span class="legend">{label}</span>
			</button>
		{/each}
	</div>
	<div class="segments" role="group" aria-label="路線粗細">
		{#each widths as [weight, label, thickness]}
			<button
				type="button"
				aria-label={label}
				title={label}
				aria-pressed={o.weight === weight}
				onclick={() => change({ weight })}
			>
				<svg class="symbol" aria-hidden="true" width="28" height="20" viewBox="0 0 28 20">
					<path d="M4 10 H24" stroke="currentColor" stroke-linecap="round" stroke-width={thickness} />
				</svg>
				<span class="legend">{label}</span>
			</button>
		{/each}
	</div>
</div>

<style>
	.routeStyles {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(138px, 100%), 1fr));
		gap: 8px;
		padding-top: 10px;
	}
</style>
