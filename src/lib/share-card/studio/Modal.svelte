<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import Icon from '$lib/ui/Icon.svelte';
	let {
		title,
		kind,
		close,
		children,
		actions,
		message = ''
	}: {
		title: string;
		kind: string;
		close: () => void;
		children: Snippet;
		actions?: Snippet;
		message?: string;
	} = $props();
	const id = $props.id();
	let dialog: HTMLDialogElement;
	onMount(() => {
		dialog.showModal();
		return () => dialog.close();
	});
</script>

<dialog
	bind:this={dialog}
	class={'dialog-' + kind}
	aria-labelledby={id}
	oncancel={(e) => {
		e.preventDefault();
		close();
	}}
	onclick={(e) => {
		if (e.target === dialog) close();
	}}
>
	<div class="sheetTop">
		<span class="grip"></span>
		<h2 {id}>{title}</h2>
		{@render actions?.()}
		<button class="close" aria-label="關閉" onclick={close}><Icon name="close" /></button>
	</div>
	<div class="sheetBody">{@render children()}</div>
	<div class="sheetMsg msg" class:on={message} role="status" aria-live="polite">{message}</div>
</dialog>
