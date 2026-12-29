import { goto, replaceState } from '$app/navigation';
import { page } from '$app/state';

/** 只標記有站內上一頁的這筆歷史。直接開單趟再分享返回，也不能退到站外。 */
export const cameFromInside = () => replaceState('', { ...page.state, traceBack: true });

export function goBack(event: MouseEvent, fallback: string): void {
	event.preventDefault();
	if ('traceBack' in page.state && page.state.traceBack) history.back(); else void goto(fallback, { replaceState: true });
}
