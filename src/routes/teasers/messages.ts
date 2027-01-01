import type { Teaser, TeaserMetric } from './+page.server';
import { getDateLocale, getLocale, L } from '#lib/stores/locale.svelte.ts';
import { translateMetric } from '#lib/i18n.ts';

export type Section = 'now' | 'milestone' | 'race' | 'call';

export interface Message {
	section: Section;
	text: string;
}

/** WhatsApp shows *text* in bold */
const message = (section: Section, title: string, body: string): Message => ({ section, text: `*${title}*\n${body}` });

/** "gesport", "taart gegeten" or a neutral phrase for any other metric */
function did(metric: TeaserMetric): string {
	const name = metric.name.toLowerCase();
	if (name === 'sporting') return L('gesport', 'worked out');
	if (name === 'cakes eaten') return L('taart gegeten', 'had cake');
	const label = translateMetric(metric.name, getLocale(), metric.nameNl);
	return L(`"${label}" gelogd`, `logged "${label}"`);
}

/** "bij het sporten", "bij de taart" */
function inField(metric: TeaserMetric): string {
	const name = metric.name.toLowerCase();
	if (name === 'sporting') return L('bij het sporten', 'in sport');
	if (name === 'cakes eaten') return L('bij de taart', 'in cake');
	const label = translateMetric(metric.name, getLocale(), metric.nameNl);
	return L(`bij "${label}"`, `in "${label}"`);
}

export function teaserMessage(teaser: Teaser, finished: boolean, year: number): Message {
	switch (teaser.kind) {
		case 'goalsMissing': {
			const day = new Intl.DateTimeFormat(getDateLocale(), { day: 'numeric', month: 'long' }).format(new Date(`${teaser.deadline}T12:00:00`));
			return message(
				'call',
				L(`Sportdoel voor ${year} ⏳`, `Sporting goal for ${year} ⏳`),
				teaser.people === 1
					? L(`Eén van ons heeft nog geen sportdoel. Na ${day} staan de doelen vast, dus kies snel.`, `One of us has no sporting goal yet. Goals are final after ${day}, so choose soon.`)
					: L(`${teaser.people} van ons hebben nog geen sportdoel. Na ${day} staan de doelen vast, dus kies snel.`, `${teaser.people} of us have no sporting goal yet. Goals are final after ${day}, so choose soon.`)
			);
		}
		case 'today':
			return message(
				'now',
				L('Vandaag 📅', 'Today 📅'),
				teaser.count === 1
					? L('Er is vandaag al één keer gelogd. Wie zou dat zijn?', 'There is already one log today. Who could it be?')
					: L(`Er is vandaag al ${teaser.count} keer gelogd. Was jij erbij?`, `There are already ${teaser.count} logs today. Is one of them yours?`)
			);
		case 'week':
			return message(
				'now',
				L('Deze week 📈', 'This week 📈'),
				L(`We staan deze week op ${teaser.count} logs. Wat kan er nog bij?`, `We are at ${teaser.count} logs this week. How many more can we add?`)
			);
		case 'earlyBird':
			return message('now', L('Vroege vogel 🌅', 'Early bird 🌅'), L('Iemand had vanochtend voor achten al iets te loggen. Wie is er zo vroeg bij?', 'Someone had something to log before eight this morning. Who is up that early?'));
		case 'nightOwl':
			return message('now', L('Nachtuil 🦉', 'Night owl 🦉'), L('Gisteravond laat kwam er nog een log binnen. Wie lag er nog niet in bed?', 'A log came in late last night. Who was not in bed yet?'));
		case 'comeback':
			return message('now', L('Terug van weggeweest 👀', 'Back in the game 👀'), L('Iemand was minstens twee weken stil en is er ineens weer bij.', 'Someone was quiet for at least two weeks and is suddenly back.'));
		case 'dayStreak':
			// The exact record is a quiz question, so a finished season only gets a hint
			return finished
				? message('milestone', L('Langste reeks 🔥', 'Longest streak 🔥'), L(`De langste reeks van ${year} duurde ${teaser.length > 7 ? 'meer dan een week' : 'een paar dagen'}, zonder één dag over te slaan. Wie was dat?`, `The longest streak of ${year} lasted ${teaser.length > 7 ? 'more than a week' : 'a few days'} without missing a day. Who was it?`))
				: message('now', L('Reeks 🔥', 'Streak 🔥'), L(`Iemand logt al ${teaser.length} dagen op rij. Wie houdt dit vol?`, `Someone has logged ${teaser.length} days in a row. Who is keeping this up?`));
		case 'weekStreak':
			return finished
				? message('milestone', L('Niet te stoppen 💪', 'Unstoppable 💪'), L(`Iemand sloeg in ${year} maandenlang geen enkele week over. Wie denk jij?`, `Someone did not miss a single week for months on end in ${year}. Who do you think?`))
				: message('now', L('Elke week raak 💪', 'Every single week 💪'), L(`Iemand heeft al ${teaser.length} weken geen week overgeslagen.`, `Someone has not missed a week for ${teaser.length} weeks.`));
		case 'groupMilestone':
			return message(
				'milestone',
				L(`Over de ${teaser.count} 🎯`, `Past ${teaser.count} 🎯`),
				finished
					? L(`Samen hebben we in ${year} meer dan ${teaser.count} keer ${did(teaser.metric)}. Gok jij het precieze aantal?`, `Together we ${did(teaser.metric)} more than ${teaser.count} times in ${year}. Can you guess the exact number?`)
					: L(`Samen hebben we dit jaar al ${teaser.count} keer ${did(teaser.metric)}.`, `Together we ${did(teaser.metric)} ${teaser.count} times this year.`)
			);
		case 'personMilestone':
			return message(
				'milestone',
				L('Persoonlijke mijlpaal 🏆', 'Personal milestone 🏆'),
				teaser.people === 1
					? L(`Iemand heeft dit jaar al minstens ${teaser.count} keer ${did(teaser.metric)}. Wie zou het zijn?`, `Someone ${did(teaser.metric)} at least ${teaser.count} times this year. Who could it be?`)
					: L(`${teaser.people} van ons hebben dit jaar al minstens ${teaser.count} keer ${did(teaser.metric)}. Wie zijn het?`, `${teaser.people} of us ${did(teaser.metric)} at least ${teaser.count} times this year. Who are they?`)
			);
		case 'race':
			return message(
				'race',
				L('Spannend 🏁', 'Close race 🏁'),
				finished
					? L(`De strijd om plek 1 ${inField(teaser.metric)} was in ${year} tot het eind spannend.`, `The fight for first place ${inField(teaser.metric)} went down to the wire in ${year}.`)
					: teaser.gap === 0
						? L(`Nummer 1 en 2 staan ${inField(teaser.metric)} precies gelijk.`, `Number 1 and 2 are exactly level ${inField(teaser.metric)}.`)
						: L(`Het verschil tussen nummer 1 en 2 ${inField(teaser.metric)} is maar ${teaser.gap}.`, `The gap between number 1 and 2 ${inField(teaser.metric)} is only ${teaser.gap}.`)
			);
		case 'topThree':
			return message(
				'race',
				L('De top 3 🥇🥈🥉', 'The top 3 🥇🥈🥉'),
				finished
					? L(`De top 3 ${inField(teaser.metric)} eindigde in ${year} vlak bij elkaar. Wie zijn het?`, `The top 3 ${inField(teaser.metric)} finished close together in ${year}. Who are they?`)
					: L(`De top 3 ${inField(teaser.metric)} staat binnen ${Math.max(1, teaser.gap)} van elkaar. Alles kan nog.`, `The top 3 ${inField(teaser.metric)} is within ${Math.max(1, teaser.gap)} of each other. Anything can happen.`)
			);
	}
}

/** Calls that fit the moment: no weekend message on a Tuesday */
export function callMessages(finished: boolean, year: number, weekday: number, loggedToday: boolean): Message[] {
	if (finished) {
		return [
			message('call', L('Voorspel de uitslag 🔮', 'Predict the results 🔮'), L(`Wie heeft er in ${year} het vaakst gesport? Zet je top 3 hieronder, dan kijken we straks wie er gelijk heeft.`, `Who worked out most in ${year}? Post your top 3 below and we will see who is right.`)),
			message('call', L('De onthulling komt eraan 🎆', 'The reveal is coming 🎆'), L(`De stand van ${year} is definitief. Nog even geduld.`, `The ${year} ranking is final. Just a little more patience.`))
		];
	}
	const calls = [
		message('call', L('Vergeet je niets? ✍️', 'Forgotten anything? ✍️'), L('Heb je gesport of taart gegeten? Log het vandaag nog, dan klopt de stand.', 'Did you work out or have cake? Log it today, so the tally is right.'))
	];
	if (weekday === 5 || weekday === 6 || weekday === 0) {
		calls.unshift(message('call', L('Weekend 🚴', 'Weekend 🚴'), L('Het weekend telt ook mee. Wie gaat er sporten?', 'The weekend counts too. Who is going to work out?')));
	} else if (weekday === 3) {
		calls.unshift(message('call', L('Halverwege de week 💪', 'Halfway through the week 💪'), L('Nog niet gesport? Er is nog een halve week over.', 'No workout yet? There is still half a week left.')));
	}
	if (!loggedToday) calls.push(message('call', L('Wie is de volgende? 👀', 'Who is next? 👀'), L('Het is even stil in Recap. Wie doorbreekt de stilte?', 'Recap has gone quiet. Who breaks the silence?')));
	return calls;
}
