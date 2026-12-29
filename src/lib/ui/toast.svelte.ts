export interface Toast { text: string; action?: { label: string; run: () => unknown } }

export const toast = $state<{ now: Toast | null }>({ now: null });
let timer: ReturnType<typeof setTimeout> | undefined;

/** 做完就說一聲；能反悔的附上「復原」，不用先跳視窗問。 */
export function say(text: string, action?: Toast['action']): void {
	clearTimeout(timer);
	toast.now = { text, action };
	timer = setTimeout(() => (toast.now = null), action ? 7_000 : 1_600 + text.length * 110);
}

export function hush(): void { clearTimeout(timer); toast.now = null; }
