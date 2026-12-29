import type { Run, RunShape, Shoe } from '$lib/domain/types';
import { allRuns, db, newestFirst, saveFile } from '$lib/storage/db';

// 未儲存的預覽只留在分頁裡。月曆、累積與跑鞋里程一律只取 store.runs。
export const store = $state({
	preview: undefined as { run: Run; shape: RunShape } | undefined,
	runs: [] as Run[],
	shoes: [] as Shoe[],
	ready: false,
	error: ''
});

export function findRun(id: string | null) {
	return store.preview?.run.id === id ? store.preview.run : store.runs.find(r => r.id === id);
}

export async function savePreview() {
	if (!store.preview) throw new Error('找不到這一趟');
	const { run, shape } = $state.snapshot(store.preview);
	const shoe = store.shoes.find(s => s.isDefault && !s.archived && s.startedAt <= run.date);
	if (shoe) run.shoeId = shoe.id;
	await saveFile(run, shape);
	if (store.preview?.run.id === run.id) store.preview = undefined;
	store.runs = [...store.runs, run].sort(newestFirst);
}

export async function reload(): Promise<void> {
	[store.runs, store.shoes] = await Promise.all([allRuns(), db.shoes.toArray()]);
	store.ready = true;
}

export async function showShape(id: string, show: (shape: RunShape) => void): Promise<void> {
	if (store.preview?.run.id === id) return show(store.preview.shape);
	const saved = await db.shapes.get(id);
	if (!saved) throw new Error('讀不到這一趟的紀錄');
	show(saved.shape);
}

export async function wearShoe(run: Run, shoeId: string | null): Promise<void> {
	const runs = run.source === 'file' ? db.fileRuns : db.manualRuns;
	await runs.update(run.id, { shoeId: shoeId ?? undefined });
	await reload();
}
