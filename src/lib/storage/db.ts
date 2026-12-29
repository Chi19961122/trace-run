import Dexie, { type Table } from 'dexie';
import type { Run, RunShape, Shoe } from '$lib/domain/types';

interface SavedShape { runId: string; shape: RunShape }

class TraceDatabase extends Dexie {
	declare fileRuns: Table<Run, string>;
	declare manualRuns: Table<Run, string>;
	declare shapes: Table<SavedShape, string>;
	declare shoes: Table<Shoe, string>;

	constructor() {
		super('trace-device');
		this.version(1).stores({
			fileRuns: 'id, &[startMs+distanceMeters+durationSeconds]',
			manualRuns: 'id',
			shapes: 'runId',
			shoes: 'id',
			// 保留既有 v1 結構。跑鞋選擇已直接記在每趟的 shoeId。
			shoeLinks: 'runId',
			shareCardPreferences: 'id'
		});
	}
}

export const db = new TraceDatabase();

export const newestFirst = (a: Run, b: Run) => a.date === b.date
	? (b.startMs ?? 0) - (a.startMs ?? 0)
	: a.date < b.date ? 1 : -1;

export async function allRuns(): Promise<Run[]> {
	const [files, manual] = await Promise.all([db.fileRuns.toArray(), db.manualRuns.toArray()]);
	return [...files, ...manual].sort(newestFirst);
}

export async function setDefaultShoe(id: string): Promise<void> {
	await db.transaction('rw', db.shoes, async () => {
		for (const shoe of await db.shoes.toArray()) {
			const isDefault = shoe.id === id;
			if (shoe.isDefault !== isDefault) await db.shoes.update(shoe.id, { isDefault });
		}
	});
}

export async function addShoe(name: string, startDistanceMeters: number, startedAt: string): Promise<void> {
	const id = crypto.randomUUID();
	await db.shoes.add({ id, name, startDistanceMeters, startedAt, reminderDistanceMeters: 700_000, isDefault: false, archived: false });
	await setDefaultShoe(id);
}

export async function archiveShoe(id: string): Promise<void> {
	await db.shoes.update(id, { archived: true, isDefault: false });
}

/** 把封存的鞋拿回來；wasDefault 是封存前正穿著的那雙。 */
export async function restoreShoe(id: string, wasDefault = false): Promise<void> {
	await db.shoes.update(id, { archived: false });
	if (wasDefault) await setDefaultShoe(id);
}

/** 摘要與相對路線要一起存成功，也一起移除。原始檔不進資料庫。 */
export async function saveFile(run: Run, shape: RunShape) {
	if (run.source !== 'file') throw new Error('無法儲存');
	await db.transaction('rw', db.fileRuns, db.shapes, async () => {
		await db.fileRuns.add(run);
		await db.shapes.add({ runId: run.id, shape });
	});
}

export async function removeFile(id: string) {
	return db.transaction('rw', db.fileRuns, db.shapes, async () => {
		const run = await db.fileRuns.get(id);
		const shape = (await db.shapes.get(id))?.shape;
		if (!run || !shape) throw new Error('找不到這一趟');
		await db.fileRuns.delete(id);
		await db.shapes.delete(id);
		return { run, shape };
	});
}
