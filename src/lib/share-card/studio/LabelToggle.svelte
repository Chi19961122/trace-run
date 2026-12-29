<script lang="ts">
	import Icon from '$lib/ui/Icon.svelte';
	let { named = $bindable() }: { named: boolean } = $props();
</script>

<button
	class="labelToggle"
	title={named ? '隱藏圖示說明' : '顯示圖示說明'}
	aria-label="圖示說明"
	aria-pressed={named}
	onclick={() => (named = !named)}
>
	<Icon name="help" size={21} />
</button>
