<script module lang="ts">
	/** 線條圖示。一律裝飾用，意思由旁邊的字或 aria-label 說。 */
	import { icons, type IconName as Name } from './icons';
	export type IconName = Name;
</script>

<script lang="ts">
	let { name, size = 24, stroke = 1.9 }: { name: IconName; size?: number; stroke?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width={stroke} stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d={icons[name]} /></svg>
