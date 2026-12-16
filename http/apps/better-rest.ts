// The routes, served by bun/better-rest.ts and node/better-rest.ts.
import { route, createClient } from "@better-rest/server";
import { passthrough, type Post } from "../shared.ts";

const posts = new Map<string, Post>();

export const router = {
	hello: route.get("/").handler(() => ({ message: "Hello, World!" })),
	query: route
		.get("/id/:id")
		.query(passthrough<{ name: string }>())
		.handler(({ params, query, respond }) =>
			respond(`${params.id} ${query.name}`, { headers: { "content-type": "text/plain" } }),
		),
	echo: route
		.post("/json")
		.body(passthrough<unknown>())
		.handler(({ body }) => body),
	posts: {
		get: route
			.get("/posts/:id")
			.error("POST_NOT_FOUND", { status: 404 })
			.handler(({ params, errors }) => {
				const post = posts.get(params.id);
				if (!post) throw errors.POST_NOT_FOUND();
				return post;
			}),
	},
};
