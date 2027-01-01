import { defineEnvVars } from '@sveltejs/kit/env';

// Both are checked where they are used, so /health can still answer when one is missing
export const variables = defineEnvVars({
	/** Signs the cookie */
	AUTH_SECRET: { schema: (value: string | undefined) => value },
	/** For /api/backup and /api/export */
	BACKUP_TOKEN: { schema: (value: string | undefined) => value }
});
