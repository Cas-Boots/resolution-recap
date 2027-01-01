import { redirect } from '@sveltejs/kit';
import { resolve } from '$app/paths';
import type { PageServerLoad } from './$types';
import { getActiveSeason, getAllPeople, getBoardGameMessages, getBoardGamePlays, getBoardGames, getDistinctBoardGames, isBoardGameKeeper } from '#lib/server/db/index.ts';
import { requireLogin } from '#lib/server/auth.ts';
import { localDateString } from '#lib/seasonRules.ts';

// Only for the person who makes the quiz: what the group plays is a surprise for the rest, also for who manages the group
export const load: PageServerLoad = async ({ locals }) => {
	requireLogin(locals);
	if (!isBoardGameKeeper(locals)) redirect(302, resolve('log'));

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
