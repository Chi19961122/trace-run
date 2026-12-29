<script module lang="ts">
	import { isLightColor, palettes } from './model';

	const names = ['珊瑚橘', '湖水藍', '紫羅蘭', '松綠', '玫紅'];
	export const presetColors = palettes.map((color, i) => ({
		value: color as `#${string}`,
		label: names[i],
		color
	}));
</script>

<script lang="ts" generics="Choice extends string">
	import Icon from '$lib/ui/Icon.svelte';

	let {
		name,
		choices,
		value,
		choose,
		custom
	}: {
		name: string;
		choices: readonly { value: Choice; label: string; color?: string }[];
		value: string;
		choose: (value: Choice) => void;
		custom: (color: `#${string}`) => void;
	} = $props();

	const picked = $derived(choices.find((item) => item.value === value));
	const own = $derived(!picked && value.startsWith('#'));
	const current = $derived(
		own ? value : (picked?.color ?? choices.find((item) => item.color)?.color ?? '#ffffff')
	);
</script>

<div class="colorStrip" role="group" aria-label={name}>
	{#each choices as item (item.value)}
		<button
			aria-label={item.label}
			title={item.label}
			aria-pressed={item.value === value}
			onclick={() => choose(item.value)}
		>
			<span
				class="sampleColor"
				class:light={!item.color || isLightColor(item.color)}
				style:background={item.color}
			>
				{#if !item.color}
					<Icon name="automatic" size={17} />
				{:else if item.value === value}
					<Icon name="check" size={16} stroke={2.7} />
				{/if}
			</span>
		</button>
	{/each}
	<label title={'自選' + name}>
		<input
			type="color"
			aria-label={'自選' + name}
			value={current}
			onchange={(e) => custom(e.currentTarget.value as `#${string}`)}
		/>
		<span class="sampleColor picker" class:own class:light={!own || isLightColor(current)}>
			<span style:background={own ? current : '#fff'}>
				<Icon name={own ? 'check' : 'plus'} size={15} stroke={2.5} />
			</span>
		</span>
	</label>
</div>

<style>
	.colorStrip {
		display: flex;
		align-items: center;
		min-height: 44px;
		overflow-x: auto;
		scrollbar-width: none;
	}
	.colorStrip > button,
	.colorStrip > label {
		position: relative;
		flex: 1 0 44px;
		height: 44px;
		display: grid;
		place-items: center;
	}
	.colorStrip input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		opacity: 0;
		cursor: pointer;
	}
	.sampleColor,
	.picker > span {
		display: grid;
		place-items: center;
		border-radius: 50%;
	}
	.sampleColor {
		width: 26px;
		height: 26px;
		box-shadow: inset 0 0 0 1px #15192220;
		background: #fafafa;
		color: white;
	}
	.light {
		color: #151619;
	}
	.picker {
		width: 30px;
		height: 30px;
		background: conic-gradient(#ef5846, #e6cd49, #44c477, #3da4ee, #8a53ed, #ef538b, #ef5846);
	}
	.picker > span {
		width: 23px;
		height: 23px;
	}
	.own > span {
		border: 1.5px solid white;
	}
	[aria-pressed='true'] .sampleColor {
		outline: 2px solid var(--ink);
		outline-offset: 2px;
	}
	.colorStrip button:focus-visible {
		outline-offset: -3px;
	}
	input:focus-visible + .sampleColor {
		outline: 3px solid #116ada;
		outline-offset: 4px;
	}
	@media (max-width: 339px) {
		.colorStrip {
			margin-inline: -9px;
		}
	}
</style>
