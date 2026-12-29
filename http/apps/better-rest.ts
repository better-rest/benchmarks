// The routes, served by bun/better-rest.ts and node/better-rest.ts.
import { route, type } from "@better-rest/server";
import { PostBody, PostParams, PostQuery } from "../schemas.ts";
import { extraPaths, findUser, savePost } from "../shared.ts";

export const router = {
	plaintext: route
		.get("/")
		.handler(({ respond }) => respond("Hello, World!", { headers: { "content-type": "text/plain" } })),
	query: route
		.get("/id/:id")
		.query(type<{ name: string }>())
		.handler(({ params, query, respond }) =>
			respond(`${params.id} ${query.name}`, {
				headers: { "content-type": "text/plain", "x-powered-by": "benchmark" },
			}),
		),
	json: route
		.post("/json")
		.body(type<unknown>())
		.handler(({ body }) => body),
	updatePost: route
		.put("/orgs/:orgId/posts/:postId")
		.params(PostParams)
		.query(PostQuery)
		.headers(type<{ authorization?: string }>())
		.body(PostBody)
		.error("UNAUTHORIZED", { status: 401 })
		.guard(async ({ errors, request }) => {
			const user = await findUser(request.headers.get("authorization"));
			if (!user) throw errors.UNAUTHORIZED();
			return { context: { user } };
		})
		.handler(({ context, params, query, body }) => savePost(context.user, params, query, body)),
	extra: Object.fromEntries(
		extraPaths.map((path) => [
			path,
			{
				get: route.get(path).handler(({ params }) => params),
				put: route.put(path).handler(({ params }) => params),
			},
		]),
	),
};
