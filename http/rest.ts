import { createApp, route } from "@rest-rpc/server";
import { passthrough, type Post, serve } from "./shared.ts";

const posts = new Map<string, Post>();

const router = {
	hello: route.get("/").handler(() => ({ message: "Hello, World!" })),
	query: route
		.get("/id/:id")
		.query(passthrough<{ name: string }>())
		.handler(({ params, query }) => ({ id: params.id, name: query.name })),
	echo: route
		.post("/json")
		.body(passthrough<unknown>())
		.handler(({ body }) => body),
	posts: {
		get: route
			.get("/posts/:id")
			.error("POST_NOT_FOUND", { status: 404, data: passthrough<{ id: string }>() })
			.handler(({ params, errors }) => {
				const post = posts.get(params.id);
				if (!post) throw errors.POST_NOT_FOUND({ data: { id: params.id } });
				return post;
			}),
	},
};

serve(createApp(router));
