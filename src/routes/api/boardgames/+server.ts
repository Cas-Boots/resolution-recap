import { localDateString } from '#lib/seasonRules.ts';
import { addBoardGamePlays, getAllPeople, mergeBoardGame, renameBoardGame, setBoardGameMessage, setBoardGamePlaysDeleted, setBoardGamesDistinct, updateBoardGamePlay } from '#lib/server/db/index.ts';
import { endpoint, notFound, problem } from '#lib/server/endpoint.ts';
import { BoardGameSchema } from '#lib/server/schemas.ts';

export const POST = endpoint({ allow: ['keeper'], body: BoardGameSchema }, ({ body: input }) => {
	if (input.action === 'add' || input.action === 'update') {
		if (input.date > localDateString()) return problem(400, 'Date is in the future');
		const known = new Set(getAllPeople().map((p) => p.id));
		if (!input.people.every((id) => known.has(id))) return problem(400, 'Unknown person');
	}

	let found = true;
	switch (input.action) {
		case 'add':
			return { success: true, ids: addBoardGamePlays(input.date, input.people, input.games, input.message) };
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
			if (result === 'taken') return problem(409, 'Name belongs to another game');
			found = result === 'ok';
		}
	}
	return found ? { success: true } : notFound();
});
