// The OpenAPI (REST) handler, since the cases are REST requests.
import "@orpc/openapi/extensions/route";
import { COMMON_ERROR_STATUSES } from "@orpc/client";
import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { os } from "@orpc/server";
import { passthrough, type Post, serve } from "./shared.ts";

const posts = new Map<string, Post>();

const router = {
	hello: os
		.route({ method: "GET", path: "/" })
		.handler(() => ({ message: "Hello, World!" })),
	query: os
		.route({ method: "GET", path: "/id/{id}" })
		.input(passthrough<{ id: string; name: string }>())
		.handler(({ input }) => ({ id: input.id, name: input.name })),
	echo: os
		.route({ method: "POST", path: "/json" })
		.input(passthrough<unknown>())
		.handler(({ input }) => input),
	posts: {
		get: os
			.route({ method: "GET", path: "/posts/{id}" })
			.errors({ POST_NOT_FOUND: { data: passthrough<{ id: string }>() } })
			.input(passthrough<{ id: string }>())
			.handler(({ input, errors }) => {
				const post = posts.get(input.id);
				if (!post) throw errors.POST_NOT_FOUND({ data: { id: input.id } });
				return post;
			}),
	},
};

// Error statuses are mapped by code on the handler.
const handler = new OpenAPIHandler(router, {
	errorStatuses: { ...COMMON_ERROR_STATUSES, POST_NOT_FOUND: 404 },
});

serve({
	fetch: async (request) => {
		const { matched, response } = await handler.handle(request);
		return matched ? response : new Response("Not Found", { status: 404 });
	},
});
