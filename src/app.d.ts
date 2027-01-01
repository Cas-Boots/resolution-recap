// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			role?: import('$lib/seasonRules').Role;
			/** Set for participants: the person they log in as */
			personId?: number;
			/** Every login of this device, the one in use first */
			sessions: import('$lib/server/auth').Session[];
			/** Season a tracker/admin chose to look at instead of the active one */
			viewSeasonId?: number;
			locale: import('$lib/i18n').Locale;
		}
		// interface PageData {}
		interface PageState {
			/** How many screens deep the board games form is, for the back button of the phone */
			boardGameStep?: { form: string; step: number };
		}
		// interface Platform {}
	}
}

export {};
