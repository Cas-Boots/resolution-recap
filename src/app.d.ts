// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			role?: import('$lib/seasonRules').Role;
			/** Set for participants: the person they log in as */
			personId?: number;
			/** Season a tracker/admin chose to look at instead of the active one */
			viewSeasonId?: number;
			locale: import('$lib/i18n').Locale;
		}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
