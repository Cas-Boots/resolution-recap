import { redirect } from '@sveltejs/kit';
import { base } from '$app/paths';
import type { PageServerLoad } from './$types';
import { getActiveSeason, getAllPeople, getBoardGameMessages, getBoardGamePlays, getBoardGames, getDistinctBoardGames, isBoardGameKeeper } from '$lib/server/db';
import { requireRole } from '$lib/server/auth';
import { localDateString } from '$lib/seasonRules';

// Only for the person who makes the quiz: what the group plays is a surprise for the rest, also for the tracker
export const load: PageServerLoad = async ({ locals }) => {
	if (locals.role === 'tracker' || locals.role === 'admin') redirect(302, `${base}/`);
	requireRole(locals, 'participant');
	if (!isBoardGameKeeper(locals)) redirect(302, `${base}/log`);

	return {
		today: localDateString(),
		people: getAllPeople().map((p) => ({ id: p.id, name: p.name, emoji: p.emoji, active: !!p.is_active })),
		games: getBoardGames(),
		plays: getBoardGamePlays(),
		distinct: getDistinctBoardGames(),
		messagesDone: getBoardGameMessages(),
		seasonYear: getActiveSeason()?.year ?? Number(localDateString().slice(0, 4))
	};
};
