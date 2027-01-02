import { isSporting } from '#lib/metrics.ts';
import { localDateString, photoRequired } from '#lib/seasonRules.ts';
import {
	createEntry,
	getActiveSeason,
	getEntryByClientId,
	getGoal,
	getMetric,
	getSeasonByYear,
	getSportingMetric,
	resolveSportTag,
	type Entry
} from '#lib/server/db/index.ts';
import { earnedKeys } from '#lib/server/achievements.ts';
import { withSavedPhotos } from '#lib/server/photos.ts';
import { announceEntry } from '#lib/server/push.ts';

interface Refusal {
	status: number;
	error: string;
}

const refuse = (error: string, status = 400): Refusal => ({ status, error });

/** Tags as they were sent: a list, JSON or separated by commas */
function parseTags(raw: string | string[] | undefined): string[] {
	let tags: unknown = raw ?? [];
	if (typeof raw === 'string') {
		try {
			tags = JSON.parse(raw);
		} catch {
			// Not JSON, so separated by commas
		}
		if (!Array.isArray(tags)) tags = raw.split(',');
	}
	return (tags as unknown[]).map((tag) => String(tag).trim()).filter(Boolean);
}

/** The tag to store. Sporting entries have exactly one: the sport, which is added when it is new. */
export function checkTag(metricId: number, raw: string | string[] | undefined): { tag: string | null } | Refusal {
	const tags = parseTags(raw);
	if (!isSporting(getMetric(metricId)?.name)) return { tag: tags.join(',') || null };
	if (tags.length !== 1) return refuse('Sporting entries require exactly one activity type.');
	const tag = resolveSportTag(tags[0]);
	return tag ? { tag } : refuse('This cannot be the name of a sport');
}

interface NewEntry {
	personId: number;
	metricId: number;
	entryDate: string;
	notes?: string;
	tags?: string | string[];
	photo?: Buffer;
	photos?: Buffer[];
	caption?: string;
	clientId?: string;
}

interface Logged {
	entry: Entry;
	/** Keys of what this entry earned */
	newAchievements: string[];
	/** False when the phone sent it before */
	isNew: boolean;
}

/** Everything that has to be right before an entry is stored, and everything that follows from it. */
export function logEntry(input: NewEntry, by: { isManager: boolean; personId?: number }): Logged | Refusal {
	const { personId, metricId, entryDate, clientId } = input;
	const photos = input.photos ?? (input.photo ? [input.photo] : []);

	if (!by.isManager && personId !== by.personId) return refuse('You can only log for yourself', 403);
	// Sent before, but the phone never got the answer
	const sentBefore = clientId ? getEntryByClientId(clientId, personId) : undefined;
	if (sentBefore) return { entry: sentBefore, newAchievements: [], isNew: false };

	// The date decides the season, so a late 2026 entry (or one queued offline) doesn't end up in 2027
	const season = getSeasonByYear(Number(entryDate.slice(0, 4)));
	if (!season) return refuse('There is no season for this date');

	// Managers can also add what was forgotten, for everybody and for past seasons
	if (!by.isManager) {
		if (season.id !== getActiveSeason()?.id || entryDate > localDateString()) {
			return refuse('Date must be within the current season and not in the future');
		}
		const sporting = getSportingMetric();
		if (sporting && !getGoal(season.id, personId, sporting.id)) return refuse('Set your sporting goal first');
	}
	if (photos.length === 0 && photoRequired(season.year)) return refuse('A photo is required');

	// Last check, because this may add a new sport
	const checked = checkTag(metricId, input.tags);
	if ('error' in checked) return checked;

	const before = earnedKeys(season, personId);
	const entry = withSavedPhotos(photos, (names) =>
		createEntry({ seasonId: season.id, personId, metricId, entryDate, notes: input.notes, tags: checked.tag, photos: names, byPersonId: by.personId, caption: input.caption, clientId })
	);
	if (photos.length > 0) announceEntry(entry.id);

	const newAchievements = earnedKeys(season, personId).filter((key) => !before.includes(key));
	return { entry, newAchievements, isNew: true };
}
