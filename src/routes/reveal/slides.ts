import type { Award, Place, Question } from './+page.server';
import { getLocale, getDateLocale, L } from '$lib/stores/locale.svelte';
import { translateMetric } from '$lib/i18n';
import { metricEmoji } from '$lib/metrics';

export type Slide =
	| { type: 'part'; part: 'quiz' | 'awards' | 'ranking'; number: number; of: number; count: number }
	| { type: 'question'; question: Question; number: number; of: number }
	| { type: 'award'; award: Award; number: number; of: number }
	| { type: 'place'; place: Place; index: number }
	| { type: 'standings' };

/** Questions, prizes and places start closed and take one more tap to open. */
export function hasReveal(slide: Slide): boolean {
	return slide.type === 'question' || slide.type === 'award' || slide.type === 'place';
}

type Metric = NonNullable<Award['metric']>;

const isSporting = (metric: Metric) => metric.name.toLowerCase() === 'sporting';
const isCakes = (metric: Metric) => metric.name.toLowerCase() === 'cakes eaten';
const label = (metric: Metric) => translateMetric(metric.name, getLocale(), metric.nameNl);

/** "gesport", "taart gegeten" or a neutral phrase for any other metric */
function did(metric: Metric): string {
	if (isSporting(metric)) return L('gesport', 'worked out');
	if (isCakes(metric)) return L('taart gegeten', 'had cake');
	return L(`"${label(metric)}" gelogd`, `logged "${label(metric)}"`);
}

export function awardText(award: Award): { emoji: string; title: string; description: string; value: string } {
	const { kind, value } = award;
	const metric = award.metric;
	switch (kind) {
		case 'january':
			return {
				emoji: '🎉',
				title: L('Vliegende start', 'Flying start'),
				description: L('Wie ging het hardst van start in januari?', 'Who started fastest in January?'),
				value: L(`${value} keer gesport in januari`, `worked out ${value} times in January`)
			};
		case 'lateBloomer':
			return {
				emoji: '🌸',
				title: L('Laatbloeier', 'Late bloomer'),
				description: L('Wie groeide het meest in de tweede helft van het jaar?', 'Who improved most in the second half of the year?'),
				value: L(`${value} keer vaker gesport dan in de eerste helft`, `${value} more workouts than in the first half`)
			};
		case 'dailyStreak':
			return {
				emoji: '🔥',
				title: isCakes(metric!) ? L('Taartreeks', 'Cake streak') : L('Langste reeks', 'Longest streak'),
				description: L(`Wie heeft de meeste dagen achter elkaar ${did(metric!)}?`, `Who ${did(metric!)} the most days in a row?`),
				value: L(`${value} dagen op rij`, `${value} days in a row`)
			};
		case 'weeklyStreak':
			return {
				emoji: isCakes(metric!) ? '🍽️' : '💪',
				title: isCakes(metric!) ? L('Vaste taartgast', 'Cake regular') : L('De constante factor', 'Most consistent'),
				description: L(`Wie heeft de meeste weken achter elkaar ${did(metric!)}?`, `Who ${did(metric!)} the most weeks in a row?`),
				// A year touches up to 54 calendar weeks
				value: value >= 52 ? L('Elke week van het jaar', 'Every week of the year') : L(`${value} weken op rij`, `${value} weeks in a row`)
			};
		case 'countries':
			return {
				emoji: '🌍',
				title: L('Wereldreiziger', 'World traveller'),
				description: L('Wie bezocht de meeste landen?', 'Who visited the most countries?'),
				value: value === 1 ? L('1 land', '1 country') : L(`${value} landen`, `${value} countries`)
			};
		case 'champion':
			return {
				emoji: metricEmoji(metric!.name, metric!.emoji),
				title: isCakes(metric!) ? L('Taartkampioen', 'Cake champion') : L(`Kampioen: ${label(metric!)}`, `${label(metric!)} champion`),
				description: L(`Wie heeft het vaakst ${did(metric!)}?`, `Who ${did(metric!)} most often?`),
				value: isCakes(metric!)
					? L(`${value} keer taart`, value === 1 ? '1 cake' : `${value} cakes`)
					: L(`${value} keer`, value === 1 ? 'once' : `${value} times`)
			};
	}
}

/** A range around the answer, for when nobody has a clue. */
function numberHint(answer: number): string | null {
	if (answer < 10) return null;
	const step = 10 ** Math.floor(Math.log10(answer));
	const from = Math.floor(answer / step) * step;
	return L(`Het is ${from} of meer, maar minder dan ${from + step}`, `It is ${from} or more, but less than ${from + step}`);
}

export function questionText(question: Question): { question: string; answer: string; unit: string; hint: string | null } {
	const { kind, answer } = question;
	const metric = question.metric;
	const plain = { answer: String(answer), hint: numberHint(answer) };
	switch (kind) {
		case 'bestMonth': {
			const month = new Intl.DateTimeFormat(getDateLocale(), { month: 'long' });
			const names = question.months!.map((m) => month.format(new Date(2026, m - 1, 1)));
			return {
				question: L('In welke maand is er het meest gesport?', 'In which month did we work out most?'),
				answer: new Intl.ListFormat(getDateLocale()).format(names),
				unit: L(`${answer} keer`, `${answer} times`),
				hint: L(`Er is toen ${answer} keer gesport`, `There were ${answer} workouts that month`)
			};
		}
		case 'total':
			return {
				...plain,
				question: isCakes(metric!)
					? L('Hoeveel keer hebben we samen taart gegeten?', 'How many cakes did we eat together?')
					: isSporting(metric!)
						? L('Hoeveel keer hebben we samen gesport?', 'How many times did we work out, all together?')
						: L(`Hoeveel keer hebben we samen ${did(metric!)}?`, `How many times have we ${did(metric!)}, all together?`),
				unit: L('keer', answer === 1 ? 'time' : 'times')
			};
		case 'dailyStreak':
			return {
				...plain,
				question: L(
					`De langste reeks van één persoon: hoeveel dagen op rij is er ${did(metric!)}?`,
					isCakes(metric!) ? 'What is the longest run of days with cake by one person?' : isSporting(metric!) ? 'What is the longest run of workout days by one person?' : `What is the longest run of days with "${label(metric!)}" by one person?`
				),
				unit: L('dagen op rij', 'days in a row')
			};
		case 'topTraveller':
			return {
				...plain,
				question: L('Hoeveel landen bezocht de grootste reiziger van de groep?', 'How many countries did our biggest traveller visit?'),
				unit: answer === 1 ? L('land', 'country') : L('landen', 'countries')
			};
		case 'groupCountries':
			return {
				...plain,
				question: L('In hoeveel verschillende landen is iemand van ons geweest?', 'How many different countries did we visit between us?'),
				unit: answer === 1 ? L('land', 'country') : L('verschillende landen', 'different countries')
			};
		case 'gap':
			return {
				...plain,
				question: L('Hoeveel keer heeft nummer 1 vaker gesport dan nummer 2?', 'How many more workouts does number 1 have than number 2?'),
				unit: L('keer', answer === 1 ? 'workout' : 'workouts')
			};
	}
}
