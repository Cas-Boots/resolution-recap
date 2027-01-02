import { localDateString } from '#lib/seasonRules.ts';

/** One entry that counts, as far as the achievements need it */
export interface Log {
	id: number;
	person: number;
	/** YYYY-MM-DD */
	date: string;
	/** Null for cake, and for a workout without a known sport */
	sport: string | null;
	cake: boolean;
}

/** What a rule may know besides somebody's own logs */
interface Context {
	goal: number | null;
	/** Sports of this person last year; null when that is not known */
	lastYear: Set<string> | null;
	/** Everybody who can take part */
	people: number[];
	/** Who worked out on a day, and who did which sport then (`date sport`) */
	active: Map<string, Set<number>>;
}

/** Keeps the score of one rule while the logs go by, oldest first. `now` is the score on that day. */
interface Counter {
	add(log: Log): void;
	now(date: string): number;
}

export const GROUPS = ['often', 'goal', 'rhythm', 'variety', 'together', 'cake'] as const;
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';

export interface Achievement {
	key: string;
	group: (typeof GROUPS)[number];
	emoji: string;
	rarity: Rarity;
	nl: [name: string, description: string];
	en: [name: string, description: string];
	/** Null when somebody cannot get it (yet), for example without a goal */
	target(context: Context): number | null;
	counter(context: Context): Counter;
}

/** What somebody has of one achievement */
export interface Earned {
	key: string;
	count: number;
	target: number | null;
	/** The day and the entry that did it; null when it is still to be earned */
	date: string | null;
	entryId: number | null;
}

const dayNumber = (date: string) => Date.parse(date) / 86_400_000;
/** Counts the weeks from Monday; 1 January 1970 was a Thursday */
const weekNumber = (date: string) => Math.floor((dayNumber(date) + 3) / 7);
const weekday = (date: string) => new Date(date).getUTCDay();
/** The same date every year, so everybody can look forward to them */
const HOLIDAYS = ['01-01', '04-27', '05-05', '12-25', '12-26', '12-31'];
const WINTER = ['skiing', 'snowboarding', 'ice-skating', 'sledding'];
const WATER = ['swimming', 'kayaking', 'rafting', 'canyoning', 'rowing', 'paddleboarding'];

// --- Ways to count ---

/** How many logs are like this? */
const times = (fits: (log: Log, context: Context) => boolean) => (context: Context): Counter => {
	let count = 0;
	return { add: (log) => void (fits(log, context) && count++), now: () => count };
};

/** How many different ones? */
const different = (what: (log: Log) => string | number | null) => (): Counter => {
	const seen = new Set<string | number>();
	return {
		add: (log) => {
			const value = what(log);
			if (value !== null) seen.add(value);
		},
		now: () => seen.size
	};
};

/** Days or weeks in a row with at least `least` workouts. The one that is still going on never breaks it. */
const inARow = (period: (date: string) => number, least = 1) => (): Counter => {
	const counts = new Map<number, number>();
	const enough = (n: number) => (counts.get(n) ?? 0) >= least;
	return {
		add: (log) => void (log.cake || counts.set(period(log.date), (counts.get(period(log.date)) ?? 0) + 1)),
		now: (date) => {
			let n = period(date);
			if (!enough(n)) n--;
			let run = 0;
			while (enough(n--)) run++;
			return run;
		}
	};
};

/** Different things within one week, starting at zero every Monday */
const inAWeek = (what: (log: Log) => string | number | null) => (): Counter => {
	let week = NaN;
	let seen = new Set<string | number>();
	return {
		add: (log) => {
			const value = what(log);
			if (value === null) return;
			if (weekNumber(log.date) !== week) seen = new Set();
			week = weekNumber(log.date);
			seen.add(value);
		},
		now: (date) => (weekNumber(date) === week ? seen.size : 0)
	};
};

/** The sport that somebody did most */
const sameSport = (): Counter => {
	const counts = new Map<string, number>();
	let most = 0;
	return {
		add: ({ sport }) => {
			if (!sport) return;
			counts.set(sport, (counts.get(sport) ?? 0) + 1);
			most = Math.max(most, counts.get(sport)!);
		},
		now: () => most
	};
};

/** Working out again after at least this many days without */
const comeback = (gap: number) => (): Counter => {
	let last: string | null = null;
	let count = 0;
	return {
		add: (log) => {
			if (log.cake) return;
			if (last && dayNumber(log.date) - dayNumber(last) > gap) count++;
			last = log.date;
		},
		now: () => count
	};
};

/** Cake and a workout on the same day */
const cakeAndSport = (): Counter => {
	const days = { cake: new Set<string>(), sport: new Set<string>() };
	let count = 0;
	return {
		add: (log) => {
			const [own, other] = log.cake ? [days.cake, days.sport] : [days.sport, days.cake];
			if (!own.has(log.date) && other.has(log.date)) count++;
			own.add(log.date);
		},
		now: () => count
	};
};

const workouts = times((log) => !log.cake);
const cakes = times((log) => log.cake);
const sports = different((log) => log.sport);
const withSomebody = times(({ sport, date }, { active }) => !!sport && active.get(`${date} ${sport}`)!.size > 1);

const always = (target: number) => () => target;
const partOfGoal = (part: number) => ({ goal }: Context) => goal && Math.ceil(goal * part);

/**
 * Everything there is to earn in a season. Picked on the logs of 2026, when people worked out 66 to 162 times:
 * everybody can get most of them, and nobody gets them all. Nothing rewards going every day for weeks on end,
 * as rest is part of it. In each group the easiest comes first.
 *
 * Nothing is stored: changing a rule changes who has it, also in earlier seasons. Keys are used in the page
 * and the API only.
 */
export const ACHIEVEMENTS: readonly Achievement[] = [
	{ key: 'first', group: 'often', emoji: '👟', rarity: 'common', nl: ['Eerste streepje', 'Sport voor het eerst dit jaar'], en: ['First mark', 'Work out for the first time this year'], target: always(1), counter: workouts },
	{ key: 'times_10', group: 'often', emoji: '🌱', rarity: 'common', nl: ['Op gang', 'Sport 10 keer'], en: ['Under way', 'Work out 10 times'], target: always(10), counter: workouts },
	{ key: 'times_25', group: 'often', emoji: '🌿', rarity: 'common', nl: ['Warmgedraaid', 'Sport 25 keer'], en: ['Warmed up', 'Work out 25 times'], target: always(25), counter: workouts },
	{ key: 'times_50', group: 'often', emoji: '🌳', rarity: 'rare', nl: ['Halve eeuw', 'Sport 50 keer'], en: ['Half century', 'Work out 50 times'], target: always(50), counter: workouts },
	{ key: 'times_100', group: 'often', emoji: '💯', rarity: 'epic', nl: ['Club van 100', 'Sport 100 keer'], en: ['Century club', 'Work out 100 times'], target: always(100), counter: workouts },
	{ key: 'times_150', group: 'often', emoji: '🚀', rarity: 'legendary', nl: ['Niet te stoppen', 'Sport 150 keer'], en: ['Unstoppable', 'Work out 150 times'], target: always(150), counter: workouts },

	{ key: 'goal_25', group: 'goal', emoji: '🧭', rarity: 'common', nl: ['Goed op weg', 'Haal een kwart van je doel'], en: ['On your way', 'Reach a quarter of your goal'], target: partOfGoal(0.25), counter: workouts },
	{ key: 'goal_50', group: 'goal', emoji: '⛰️', rarity: 'rare', nl: ['Halverwege', 'Haal de helft van je doel'], en: ['Halfway', 'Reach half of your goal'], target: partOfGoal(0.5), counter: workouts },
	{ key: 'goal_100', group: 'goal', emoji: '🎯', rarity: 'epic', nl: ['In de roos', 'Haal je doel'], en: ['Bullseye', 'Reach your goal'], target: partOfGoal(1), counter: workouts },
	{ key: 'goal_125', group: 'goal', emoji: '💥', rarity: 'legendary', nl: ['Doel verpletterd', 'Ga een kwart over je doel heen'], en: ['Goal crusher', 'Go a quarter past your goal'], target: partOfGoal(1.25), counter: workouts },

	{ key: 'days_3', group: 'rhythm', emoji: '🎩', rarity: 'common', nl: ['Hattrick', 'Sport 3 dagen achter elkaar'], en: ['Hat trick', 'Work out 3 days in a row'], target: always(3), counter: inARow(dayNumber) },
	{ key: 'week_4', group: 'rhythm', emoji: '⚡', rarity: 'common', nl: ['Drukke week', 'Sport op 4 dagen in één week'], en: ['Busy week', 'Work out on 4 days in one week'], target: always(4), counter: inAWeek((log) => (log.cake ? null : log.date)) },
	{ key: 'weeks_4', group: 'rhythm', emoji: '📅', rarity: 'common', nl: ['Vaste prik', 'Sport 4 weken op rij'], en: ['Regular', 'Work out 4 weeks in a row'], target: always(4), counter: inARow(weekNumber) },
	{ key: 'weeks_12', group: 'rhythm', emoji: '🔥', rarity: 'rare', nl: ['Kwartaal vol', 'Sport 12 weken op rij'], en: ['Full quarter', 'Work out 12 weeks in a row'], target: always(12), counter: inARow(weekNumber) },
	{ key: 'twice_8', group: 'rhythm', emoji: '🥁', rarity: 'rare', nl: ['In het ritme', 'Sport 8 weken op rij minstens 2 keer'], en: ['In the groove', 'Work out at least twice a week, 8 weeks in a row'], target: always(8), counter: inARow(weekNumber, 2) },
	{ key: 'weeks_26', group: 'rhythm', emoji: '🗿', rarity: 'epic', nl: ['Rots in de branding', 'Sport 26 weken op rij'], en: ['Solid as a rock', 'Work out 26 weeks in a row'], target: always(26), counter: inARow(weekNumber) },
	{ key: 'weekends_15', group: 'rhythm', emoji: '🛋️', rarity: 'rare', nl: ['Bank blijft leeg', 'Sport in 15 verschillende weekenden'], en: ['Empty couch', 'Work out in 15 different weekends'], target: always(15), counter: different((log) => (!log.cake && weekday(log.date) % 6 === 0 ? weekNumber(log.date) : null)) },
	{ key: 'months_12', group: 'rhythm', emoji: '👑', rarity: 'epic', nl: ['Geen maand gemist', 'Sport in alle 12 maanden'], en: ['Never missed a month', 'Work out in all 12 months'], target: always(12), counter: different((log) => (log.cake ? null : log.date.slice(5, 7))) },
	{ key: 'comeback', group: 'rhythm', emoji: '🧟', rarity: 'common', nl: ['Terug van weggeweest', 'Sport weer na meer dan 10 dagen rust'], en: ['Back again', 'Work out again after more than 10 days off'], target: always(1), counter: comeback(10) },
	{ key: 'holiday', group: 'rhythm', emoji: '🎄', rarity: 'rare', nl: ['Geen excuus', 'Sport op Nieuwjaarsdag, Koningsdag, Bevrijdingsdag, Kerst of Oudjaarsdag'], en: ['No excuse', 'Work out on New Year’s Day, King’s Day, Liberation Day, Christmas or New Year’s Eve'], target: always(1), counter: times((log) => !log.cake && HOLIDAYS.includes(log.date.slice(5))) },

	{ key: 'new_sport', group: 'variety', emoji: '✨', rarity: 'common', nl: ['Eens iets anders', 'Doe een sport die je vorig jaar niet deed'], en: ['Something new', 'Do a sport you did not do last year'], target: ({ lastYear }) => (lastYear ? 1 : null), counter: times(({ sport }, { lastYear }) => !!sport && !!lastYear && !lastYear.has(sport)) },
	{ key: 'sports_3', group: 'variety', emoji: '🎨', rarity: 'common', nl: ['Van alles wat', 'Doe 3 verschillende sporten'], en: ['Bit of everything', 'Do 3 different sports'], target: always(3), counter: sports },
	{ key: 'week_sports_3', group: 'variety', emoji: '🔱', rarity: 'rare', nl: ['Triatleet', 'Doe 3 verschillende sporten in één week'], en: ['Triathlete', 'Do 3 different sports in one week'], target: always(3), counter: inAWeek((log) => log.sport) },
	{ key: 'sports_7', group: 'variety', emoji: '🎪', rarity: 'rare', nl: ['Alleskunner', 'Doe 7 verschillende sporten'], en: ['All-rounder', 'Do 7 different sports'], target: always(7), counter: sports },
	{ key: 'sports_12', group: 'variety', emoji: '🦄', rarity: 'legendary', nl: ['Zeldzaam dier', 'Doe 12 verschillende sporten'], en: ['Rare breed', 'Do 12 different sports'], target: always(12), counter: sports },
	{ key: 'same_40', group: 'variety', emoji: '🧲', rarity: 'rare', nl: ['Eerste liefde', 'Doe 40 keer dezelfde sport'], en: ['First love', 'Do the same sport 40 times'], target: always(40), counter: sameSport },
	{ key: 'winter', group: 'variety', emoji: '❄️', rarity: 'rare', nl: ['IJskonijn', 'Ga skiën, snowboarden, schaatsen of sleeën'], en: ['Snow bunny', 'Go skiing, snowboarding, ice skating or sledding'], target: always(1), counter: times((log) => WINTER.includes(log.sport ?? '')) },
	{ key: 'water', group: 'variety', emoji: '🦆', rarity: 'rare', nl: ['Waterrat', 'Doe een watersport'], en: ['Water lover', 'Do a water sport'], target: always(1), counter: times((log) => WATER.includes(log.sport ?? '')) },

	{ key: 'same_day', group: 'together', emoji: '🤝', rarity: 'common', nl: ['Samen sterk', 'Doe dezelfde sport op dezelfde dag als iemand anders'], en: ['Stronger together', 'Do the same sport on the same day as somebody else'], target: always(1), counter: withSomebody },
	{ key: 'same_day_30', group: 'together', emoji: '👯', rarity: 'rare', nl: ['Onafscheidelijk', 'Doe 30 keer dezelfde sport op dezelfde dag als iemand anders'], en: ['Inseparable', 'Do the same sport on the same day as somebody else 30 times'], target: always(30), counter: withSomebody },
	{ key: 'everybody', group: 'together', emoji: '🎉', rarity: 'epic', nl: ['Iedereen erbij', 'Sport op een dag waarop de hele groep sport'], en: ['Everybody in', 'Work out on a day when the whole group does'], target: always(1), counter: times((log, { active, people }) => !log.cake && people.length > 1 && people.every((p) => active.get(log.date)!.has(p))) },

	{ key: 'cake_1', group: 'cake', emoji: '🍰', rarity: 'common', nl: ['Eerste punt', 'Eet taart'], en: ['First slice', 'Have cake'], target: always(1), counter: cakes },
	{ key: 'cake_earned', group: 'cake', emoji: '⚖️', rarity: 'common', nl: ['Dik verdiend', 'Sport en eet taart op dezelfde dag'], en: ['Well earned', 'Work out and have cake on the same day'], target: always(1), counter: cakeAndSport },
	{ key: 'cake_10', group: 'cake', emoji: '🎂', rarity: 'rare', nl: ['Zoetekauw', 'Eet 10 keer taart'], en: ['Sweet tooth', 'Have cake 10 times'], target: always(10), counter: cakes },
	{ key: 'cake_25', group: 'cake', emoji: '🧁', rarity: 'legendary', nl: ['Hofbanketbakker', 'Eet 25 keer taart'], en: ['Royal taster', 'Have cake 25 times'], target: always(25), counter: cakes }
];

export const findAchievement = (key: string) => ACHIEVEMENTS.find((a) => a.key === key);

interface Member {
	id: number;
	goal: number | null;
	lastYear: Set<string> | null;
}

/** Who has what. `logs` are those of one season, in any order. */
export function achievementsOf(members: Member[], logs: Log[], today = localDateString()): Map<number, Earned[]> {
	const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date) || a.id - b.id);
	const people = members.map((m) => m.id);
	const active = new Map<string, Set<number>>();
	const own = new Map<number, Log[]>(people.map((id) => [id, []]));
	for (const log of sorted) {
		if (!own.has(log.person)) continue; // no longer takes part
		own.get(log.person)!.push(log);
		if (log.cake) continue;
		for (const key of [log.date, `${log.date} ${log.sport}`]) active.set(key, (active.get(key) ?? new Set()).add(log.person));
	}
	return new Map(
		members.map(({ id, goal, lastYear }) => {
			const context: Context = { goal, lastYear, people, active };
			return [id, ACHIEVEMENTS.map(({ key, target, counter }) => {
				const needed = target(context);
				const score = counter(context);
				let hit: Log | undefined;
				for (const log of own.get(id)!) {
					score.add(log);
					if (!hit && needed !== null && score.now(log.date) >= needed) hit = log;
				}
				return { key, count: score.now(today), target: needed, date: hit?.date ?? null, entryId: hit?.id ?? null };
			})];
		})
	);
}

/** What somebody is closest to, to go for next. Only what was started, and one of each kind. */
export function closest(earned: Earned[], amount = 3): Earned[] {
	const part = (e: Earned) => e.count / e.target!;
	const kinds = new Set<unknown>();
	return earned
		.filter((e) => e.date === null && e.target !== null && e.count > 0)
		.sort((a, b) => part(b) - part(a) || a.target! - b.target!)
		.filter(({ key }) => {
			const { group } = findAchievement(key)!;
			return !kinds.has(group) && kinds.add(group);
		})
		.slice(0, amount);
}
