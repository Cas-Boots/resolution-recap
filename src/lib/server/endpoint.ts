import { type RequestEvent, type RequestHandler } from '@sveltejs/kit';
import * as v from 'valibot';
import { isAuthorizedBackup } from '#lib/server/backup-auth.ts';
import { getViewedSeason, isBoardGameKeeper, type Season } from '#lib/server/db/index.ts';

/**
 * Who may call an endpoint: 'person' (somebody in the group, for themselves), 'manager', 'keeper' (who
 * keeps the board games) or 'backup' (the backup token). 'everyone' also lets in people without a login.
 */
export type Access = readonly ('person' | 'manager' | 'keeper' | 'backup')[] | 'everyone';

interface Options<Body extends Schema, Query extends Schema, NeedsSeason extends boolean> {
	allow: Access;
	/** Checks the JSON that was sent; the handler gets the result as `body` */
	body?: Body;
	/** The same for what is behind the `?`, as `query` */
	query?: Query;
	/** The handler needs the season being viewed, as `season` */
	season?: NeedsSeason;
}

type Params = Record<string, string>;
type Schema = v.GenericSchema | undefined;
type Checked<S> = S extends v.GenericSchema ? v.InferOutput<S> : undefined;

type Context<Body, Query, NeedsSeason> = RequestEvent<Params> & {
	body: Checked<Body>;
	query: Checked<Query>;
	season: NeedsSeason extends true ? Season : undefined;
};

export type Endpoint = RequestHandler<Params> & { allow: Access };

/** An answer that says what went wrong. */
export const problem = (status: number, error: string, details?: object) => Response.json({ error, ...details }, { status });

export const notFound = () => problem(404, 'Not found');

const invalid = (issues: [v.BaseIssue<unknown>, ...v.BaseIssue<unknown>[]]) => problem(400, 'Invalid input', { issues: v.flatten(issues) });

function mayCall(allow: Access, { locals, request }: RequestEvent): boolean {
	if (allow === 'everyone') return true;
	const is = {
		person: () => locals.personId !== undefined,
		manager: () => locals.isManager,
		keeper: () => isBoardGameKeeper(locals),
		backup: () => isAuthorizedBackup(request.headers.get('authorization'))
	};
	return allow.some((who) => is[who]());
}

/**
 * Every API endpoint is made with this, so who may call it and what it accepts is always checked, in
 * the same way. The handler gives back an object, which is sent as JSON, or a Response of its own.
 */
export function endpoint<Body extends Schema = undefined, Query extends Schema = undefined, NeedsSeason extends boolean = false>(
	options: Options<Body, Query, NeedsSeason>,
	handle: (context: Context<Body, Query, NeedsSeason>) => object | Promise<object>
): Endpoint {
	const handler: RequestHandler<Params> = async (event) => {
		if (!mayCall(options.allow, event)) return problem(401, 'Unauthorized');

		const season = options.season ? getViewedSeason(event.locals) : undefined;
		if (options.season && !season) return problem(400, 'No active season');

		const query = options.query && v.safeParse(options.query, Object.fromEntries(event.url.searchParams));
		if (query?.success === false) return invalid(query.issues);
		const body = options.body && v.safeParse(options.body, await event.request.json().catch(() => undefined));
		if (body?.success === false) return invalid(body.issues);

		const result = await handle(Object.assign(event, { body: body?.output, query: query?.output, season }) as Context<Body, Query, NeedsSeason>);
		return result instanceof Response ? result : Response.json(result);
	};
	return Object.assign(handler, { allow: options.allow });
}
