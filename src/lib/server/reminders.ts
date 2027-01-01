import { goalChangeDeadline, localDateString } from '#lib/seasonRules.ts';
import { claimReminder, getActiveSeason, getLastEntryDate, getReminderSubscriptions, getSportingMetric } from './db';
import { deliver } from './push';
import { getStandings } from './standings';

const EVERY_MS = 5 * 60_000;
const QUIET_DAYS = 7;

export type Reminder = { kind: 'goal' | 'week' | 'quiet'; key: string };

const dayBefore = (date: string, days: number) => {
	const [y, m, d] = date.split('-').map(Number);
	return localDateString(new Date(y, m - 1, d - days));
};

/**
 * What somebody should hear now, or null. Only early in the evening, and few on purpose:
 * too many and people switch everything off.
 */
export function reminderFor(person: { goal: number | null; lastEntry: string | null }, year: number, now: Date, groupActive: boolean): Reminder | null {
	const today = localDateString(now);
	if (now.getFullYear() !== year || now.getHours() < 18 || now.getHours() >= 21) return null;

	const deadline = goalChangeDeadline(year);
	if (person.goal === null) {
		// Two days before the deadline and on the day itself
		return deadline && (today === deadline || today === dayBefore(deadline, 2)) ? { kind: 'goal', key: `goal-${today}` } : null;
	}
	if (now.getDay() === 0) return groupActive ? { kind: 'week', key: `week-${today}` } : null;
	// Once per silence: whoever does not react to it does not want to hear it again
	const since = person.lastEntry ?? `${year}-01-01`;
	return since <= dayBefore(today, QUIET_DAYS) ? { kind: 'quiet', key: `quiet-${since}` } : null;
}

const list = (names: string[], nl: boolean) => new Intl.ListFormat(nl ? 'nl' : 'en').format(names);

export async function sendReminders(now = new Date()): Promise<void> {
	const season = getActiveSeason();
	if (!season || !getSportingMetric()) return;
	const standings = getStandings(season, undefined, now);
	const group = standings.reduce((sum, p) => sum + p.week, 0);
	const best = Math.max(...standings.map((p) => p.week));
	const leaders = standings.filter((p) => p.week === best).map((p) => p.name);

	for (const person of standings) {
		const reminder = reminderFor({ goal: person.goal, lastEntry: getLastEntryDate(season.id, person.personId) }, season.year, now, group > 0);
		if (!reminder) continue;
		const subscriptions = getReminderSubscriptions(person.personId);
		if (subscriptions.length === 0 || !claimReminder(person.personId, reminder.key, localDateString(now))) continue;

		await deliver(subscriptions, reminder.key, (nl) => {
			if (reminder.kind === 'goal') {
				return nl
					? { title: 'Hoe vaak ga jij sporten dit jaar?', body: 'Je hebt nog geen doel. Kies er een, dan kun je loggen.' }
					: { title: 'How often will you work out this year?', body: 'You have no goal yet. Choose one and you can start logging.' };
			}
			if (reminder.kind === 'week') {
				return nl
					? { title: `Samen ${group} keer gesport deze week`, body: `${list(leaders, true)} ${leaders.length > 1 ? 'gingen' : 'ging'} voorop met ${best} keer. Jij: ${person.week} keer.` }
					: { title: `${group} ${group === 1 ? 'workout' : 'workouts'} together this week`, body: `${list(leaders, false)} led with ${best}. You: ${person.week}.` };
			}
			return nl
				? { title: 'Een week niets gelogd', body: 'Iets vergeten, of tijd voor een rondje? Je kunt ook eerdere dagen nog loggen.' }
				: { title: 'Nothing logged for a week', body: 'Forgot something, or time for a workout? You can still log earlier days.' };
		}, reminder.kind === 'week' ? '/stand' : '/log');
	}
}

export function startReminders(): void {
	setInterval(() => void sendReminders().catch((e) => console.error('Reminders failed:', (e as Error).message)), EVERY_MS).unref();
}
