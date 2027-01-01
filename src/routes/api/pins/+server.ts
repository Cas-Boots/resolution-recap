import { logIn } from '$lib/server/auth';
import { changeRolePin, getRolePinFingerprint } from '$lib/server/db';
import { endpoint, problem } from '$lib/server/endpoint';
import { PinChangeSchema } from '$lib/server/schemas';

/** The PINs of the tracker and the admin. */
export const PUT = endpoint({ allow: ['admin'], body: PinChangeSchema }, ({ body, locals, cookies }) => {
	const result = changeRolePin(body.type, body.newPin);
	if (!result.success) return problem(400, result.error);
	// The old PIN's sessions end; keep this device logged in
	if (body.type === 'admin') logIn(cookies, locals.sessions, { role: 'admin', pinFingerprint: getRolePinFingerprint('admin')! });
	return { success: true };
});
