// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			/** The person who is logged in. Not set with only the reserve PIN, which is nobody in the group */
			personId?: number;
			/** May manage the group: a person with `is_manager`, or the reserve PIN */
			isManager: boolean;
			usesReserveKey: boolean;
			/** Every login of this device, to add one to it. For rights, use the fields above */
			sessions: import('#lib/server/auth.ts').Session[];
			/** Season a manager chose to look at instead of the active one */
			viewSeasonId?: number;
			locale: import('#lib/i18n.ts').Locale;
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
