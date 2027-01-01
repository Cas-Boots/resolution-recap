import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import * as v from 'valibot';
import { changeTrackerPin, changeAdminPin, getRolePinFingerprint } from '$lib/server/db';
import { logIn } from '$lib/server/auth';
import { PinChangeSchema } from '$lib/server/schemas';

export const PUT: RequestHandler = async ({ request, locals, cookies }) => {
	if (locals.role !== 'admin') {
		return json({ error: 'Unauthorized - Admin only' }, { status: 403 });
	}

	const parsed = v.safeParse(PinChangeSchema, await request.json());
	if (!parsed.success) return json({ error: 'Invalid input', issues: v.flatten(parsed.issues) }, { status: 400 });
	const { type, newPin } = parsed.output;

	if (type === 'tracker') {
		const result = changeTrackerPin(newPin);
		if (!result.success) {
			return json({ error: result.error }, { status: 400 });
		}
		return json({ success: true, message: 'Tracker PIN updated successfully' });
	}

	if (type === 'admin') {
		const result = changeAdminPin(newPin);
		if (!result.success) {
			return json({ error: result.error }, { status: 400 });
		}
		// The old PIN's sessions end; keep this device logged in
		logIn(cookies, locals.sessions, { role: 'admin', pinFingerprint: getRolePinFingerprint('admin')! });
		return json({ success: true, message: 'Admin PIN updated successfully' });
	}

	return json({ error: 'Invalid PIN type' }, { status: 400 });
};
