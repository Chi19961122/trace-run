import type { IconName } from '$lib/ui/icons';
import type { Metric } from './model';

export const metricIcons: Record<Metric, IconName> = {
	distance: 'distance',
	pace: 'pace',
	time: 'clock',
	hr: 'heart',
	cadence: 'steps',
	power: 'bolt',
	climb: 'mountain',
	kcal: 'flame'
};
