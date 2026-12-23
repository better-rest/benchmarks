// The app, served by bun/elysia.ts and node/elysia.ts. Elysia takes its
// runtime adapter when the app is created, so each server creates its own.
import { Elysia, t } from "elysia";
import type { ElysiaAdapterOptions } from "elysia/adapter";
import { extraPaths, findUser, savePost } from "../shared.ts";

export const createApp = (config?: { adapter: ElysiaAdapterOptions<void> }) => {
	const app = new Elysia(config)
		.macro({
			auth: {
				derive: async ({ headers, status }) => {
					const user = await findUser(headers.authorization);
					return user ? { user } : status(401);
				},
			},
		})
		.get("/", () => "Hello, World!")
		.get("/id/:id", ({ params, query, set }) => {
			set.headers["x-powered-by"] = "benchmark";
			return `${params.id} ${query.name}`;
		})
		.post("/json", ({ body }) => body)
		.put(
			"/orgs/:orgId/posts/:postId",
			{
				auth: true,
				params: t.Object({ orgId: t.String(), postId: t.Integer() }),
				query: t.Object({ version: t.Integer() }),
				body: t.Object({
					title: t.String(),
					content: t.String(),
					published: t.Boolean(),
					tags: t.Array(t.String()),
					author: t.Object({ name: t.String(), email: t.String() }),
				}),
			},
			({ user, params, query, body }) => savePost(user, params, query, body),
		);
	for (const path of extraPaths) {
		app.get(path, ({ params }) => params);
		app.put(path, ({ params }) => params);
	}
	return app;
};
