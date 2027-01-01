import { logIn } from '#lib/server/auth.ts';
import { changeReservePin, getReserveKeyFingerprint } from '#lib/server/db/index.ts';
import { endpoint, problem } from '#lib/server/endpoint.ts';
import { ReservePinSchema } from '#lib/server/schemas.ts';

/** The PIN for when no manager can get in. */
export const PUT = endpoint({ allow: ['manager'], body: ReservePinSchema }, ({ body, locals, cookies }) => {
	if (!changeReservePin(body.newPin)) return problem(409, 'This PIN is already in use');
	// Everybody who used the old one is logged out; keep this device logged in
	if (locals.usesReserveKey) logIn(cookies, locals.sessions, { key: 'admin', fingerprint: getReserveKeyFingerprint('admin')! });
	return { success: true };
});
