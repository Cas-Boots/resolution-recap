import { browser } from '$app/env';
import { setCustomSports } from '#lib/sports.ts';
import type { LayoutLoad } from './$types';

// Runs before anything is drawn, so sport names are known everywhere. The server fills its own list from the database.
export const load: LayoutLoad = ({ data }) => {
	if (browser) setCustomSports(data.customSports);
	return data;
};
