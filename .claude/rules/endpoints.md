---
paths:
  - "src/routes/api/**"
  - "src/lib/server/{endpoint,schemas,access.test}.ts"
  - "src/lib/api.ts"
---

# API endpoints

Every `+server.ts` under `src/routes/api/` is made with `endpoint({ allow, body, query, season }, handler)` from `src/lib/server/endpoint.ts`. `allow` says who may call it: `person`, `manager`, `keeper` (board games), `backup` (Bearer token) or `'everyone'`. `body` and `query` are valibot schemas (shared ones in `schemas.ts`); the handler gets the checked values and returns an object, or `problem(status, text)`. A handler that lets in a `person` must check that it is about their own data.

`access.test.ts` lists every endpoint that works without a login, with the backup token, or for a person. Adding a new one there is a decision, so think about what it gives away. One for managers needs no entry.

In the browser use `callApi()` from `src/lib/api.ts`. It never throws: look at `ok` and `status` (0 is no connection).
