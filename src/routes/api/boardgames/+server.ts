import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import * as v from 'valibot';
import { addBoardGamePlays, getAllPeople, isBoardGameKeeper, mergeBoardGame, renameBoardGame, setBoardGameMessage, setBoardGamePlaysDeleted, setBoardGamesDistinct, updateBoardGamePlay } from '$lib/server/db';
import { BoardGameSchema } from '$lib/server/schemas';
import { localDateString } from '$lib/seasonRules';

export const POST: RequestHandler = async ({ request, locals }) => {
	if (!isBoardGameKeeper(locals)) return json({ error: 'Unauthorized' }, { status: 401 });

	const parsed = v.safeParse(BoardGameSchema, await request.json().catch(() => null));
	if (!parsed.success) return json({ error: 'Invalid input', issues: v.flatten(parsed.issues) }, { status: 400 });
	const input = parsed.output;

	if (input.action === 'add' || input.action === 'update') {
		if (input.date > localDateString()) return json({ error: 'Date is in the future' }, { status: 400 });
		const known = new Set(getAllPeople().map((p) => p.id));
		if (!input.people.every((id) => known.has(id))) return json({ error: 'Unknown person' }, { status: 400 });
	}

	let found = true;
	switch (input.action) {
		case 'add':
			return json({ success: true, ids: addBoardGamePlays(input.date, input.people, input.games, input.message) });
		case 'update':
			found = updateBoardGamePlay(input.id, input.date, input.people, input.game);
			break;
		case 'delete':
		case 'restore':
			found = setBoardGamePlaysDeleted(input.ids, input.action === 'delete');
			break;
		case 'message':
			setBoardGameMessage(input.key, input.done);
			break;
		case 'distinct':
			setBoardGamesDistinct(input.a, input.b);
			break;
		case 'merge':
			found = mergeBoardGame(input.id, input.into);
			break;
		case 'rename': {
			const result = renameBoardGame(input.id, input.name);
			if (result === 'taken') return json({ error: 'Name belongs to another game' }, { status: 409 });
			found = result === 'ok';
		}
	}
	return found ? json({ success: true }) : json({ error: 'Not found' }, { status: 404 });
};
