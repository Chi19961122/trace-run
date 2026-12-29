import { blankRun } from '$lib/domain/quick-run';
import type { Run } from '$lib/domain/types';

// Keep inputs across in-app navigation without putting them in the URL, history snapshots or storage.
export const draft = $state({
	fields: blankRun(),
	active: undefined as Run | undefined,
	savedId: ''
});
