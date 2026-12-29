import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Run, RunShape } from '$lib/domain/types';
import { reload, savePreview, showShape, store, wearShoe } from '$lib/state/runs.svelte';
import { addShoe, allRuns, db, removeFile, saveFile } from './db';

const manual: Run = {
	id: 'manual', source: 'manual', date: '2026-01-02', distanceMeters: 1000, durationSeconds: 360
};
const file: Run = { ...manual, id: 'file', source: 'file', startMs: Date.UTC(2026, 0, 2, 8) };
const shape: RunShape = {
	km: 1, startMs: file.startMs!, endMs: file.startMs! + 360_000,
	route: [[0, 0, 0], [1, 1, 1]], speed: [], heart: null, sunrise: null, sunset: null, daylight: true
};

beforeEach(async () => {
	await db.open();
	store.preview = undefined;
	await reload();
});

afterEach(async () => {
	await db.delete();
});

it('沿用既有的 trace-device v1 手動紀錄和檔案', async () => {
	await db.delete();
	const original = new Dexie('trace-device');
	original.version(1).stores({
		fileRuns: 'id, &[startMs+distanceMeters+durationSeconds]', manualRuns: 'id',
		shapes: 'runId', shoes: 'id', shoeLinks: 'runId', shareCardPreferences: 'id'
	});
	await original.table('manualRuns').add(manual);
	await original.table('fileRuns').add(file);
	await original.table('shapes').add({ runId: file.id, shape });
	original.close();

	await db.open();
	expect(await allRuns()).toEqual([file, manual]);
	expect(await db.shapes.get(file.id)).toEqual({ runId: file.id, shape });
});

it('預覽不寫入，儲存後可分別指定手動和匯入紀錄的跑鞋', async () => {
	await addShoe('測試鞋', 0, '2026-01-01');
	await db.manualRuns.add(manual);
	await reload();
	const shoeId = store.shoes[0].id;
	store.preview = { run: file, shape };
	await showShape(file.id, value => expect(value).toEqual(shape));
	expect(await allRuns()).toEqual([manual]);
	expect(await db.shapes.count()).toBe(0);

	await savePreview();
	expect(store.preview).toBeUndefined();
	expect(await db.fileRuns.get(file.id)).toEqual({ ...file, shoeId });
	await wearShoe(manual, shoeId);
	await wearShoe(file, null);
	expect(store.runs).toEqual([file, { ...manual, shoeId }]);
});

it('重複匯入不留下多餘路線，移除與復原包含摘要及路線', async () => {
	await saveFile(file, shape);
	await expect(saveFile({ ...file, id: 'copy' }, shape)).rejects.toMatchObject({ name: 'ConstraintError' });
	const removed = await removeFile(file.id);
	expect(await db.shapes.count()).toBe(0);
	expect(await allRuns()).toEqual([]);
	await saveFile(removed.run, removed.shape);
	expect(await allRuns()).toEqual([file]);
	expect((await db.shapes.get(file.id))?.shape).toEqual(shape);
});
