// Rounds saved without a connection. They are sent later; their random key makes sending twice harmless.
import { send } from './send';

export interface NewRounds {
	action: 'add';
	date: string;
	people: number[];
	games: { name: string; times: number }[];
	message: string;
}

const KEY = 'boardgames-waiting';
let rounds = $state.raw<NewRounds[]>([]);
let sending = false;

export const getWaiting = () => rounds;

function load(): NewRounds[] {
	try {
		return JSON.parse(localStorage.getItem(KEY) ?? '[]');
	} catch {
		return [];
	}
}

/** False when this phone cannot keep it, as in private mode. */
function store(list: NewRounds[]): boolean {
	try {
		localStorage.setItem(KEY, JSON.stringify(list));
	} catch {
		return false;
	}
	rounds = list;
	return true;
}

export const keepForLater = (round: NewRounds) => store([...load().filter((r) => r.message !== round.message), round]);
export const forget = (message: string) => store(load().filter((r) => r.message !== message));

/** Sends what is waiting, oldest first. Anything the server does not take stays. */
export async function sendWaiting(): Promise<void> {
	rounds = load();
	if (sending || rounds.length === 0) return;
	sending = true;
	for (const round of rounds) {
		const { status } = await send(round);
		if (status === 200) forget(round.message);
		else if (status === 0) break;
	}
	sending = false;
}
