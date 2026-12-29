export type LocalDate = string;
export type WorkoutType = 'easy' | 'recovery' | 'long' | 'tempo' | 'interval' | 'race';
export type PerceivedEffort = 'easy' | 'normal' | 'hard';
export type WeatherCondition = 'sunny' | 'cloudy' | 'rainy' | 'windy' | 'indoor';

/** 手動輸入與檔案匯入共用的跑步摘要。 */
export interface Run {
	id: string;
	source: 'manual' | 'file';
	date: LocalDate;
	/** 開跑時間（epoch ms）；手動紀錄沒有。 */
	startMs?: number;
	/** 當地時區與 UTC 的差（分鐘）。 */
	offsetMinutes?: number;
	distanceMeters: number;
	durationSeconds: number;
	avgHr?: number;
	maxHr?: number;
	/** 每分鐘幾步（兩腳合計）。 */
	cadence?: number;
	/** 平均功率（W）。 */
	power?: number;
	ascentMeters?: number;
	calories?: number;
	shoeId?: string;
	workoutType?: WorkoutType;
	perceivedEffort?: PerceivedEffort;
	weather?: WeatherCondition;
	temperatureC?: number;
	notes?: string;
}

export interface Shoe {
	id: string;
	name: string;
	isDefault: boolean;
	/** 開始用 TRACE 記之前已經跑的距離。 */
	startDistanceMeters: number;
	reminderDistanceMeters: number;
	startedAt: LocalDate;
	archived: boolean;
}

/** 製作圖卡的資料。路線只包含相對座標與里程，不含經緯度。 */
export interface RunShape {
	/** [x, y, 公里]；x、y 以路線較長的一邊為 1。 */
	route: Array<[number, number, number]>;
	/** 沿距離等分的速度（m/s）與心率。 */
	speed: number[];
	heart: number[] | null;
	/** 每分鐘幾步、W、公尺；紀錄檔裡沒有就是 null。 */
	cadence?: number[] | null;
	power?: number[] | null;
	elevation?: number[] | null;
	/** 路線與曲線的資料格式版本。 */
	v?: number;
	km: number;
	startMs: number;
	endMs: number;
	sunrise: { ms: number; km: number } | null;
	sunset: { ms: number; km: number } | null;
	daylight: boolean;
}
