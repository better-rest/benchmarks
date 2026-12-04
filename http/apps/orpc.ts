// The router, served with the OpenAPI (REST) handler by bun/orpc.ts and
// node/orpc.ts, since the cases are REST requests.
import "@orpc/openapi/extensions/route";
import { COMMON_ERROR_STATUSES } from "@orpc/client";
import { os } from "@orpc/server";
import { passthrough, type Post } from "../shared.ts";

const posts = new Map<string, Post>();

export const router = {
	hello: os
		.route({ method: "GET", path: "/" })
		.handler(() => ({ message: "Hello, World!" })),
	query: os
		.route({ method: "GET", path: "/id/{id}" })
		.input(passthrough<{ id: string; name: string }>())
		// The OpenAPI handler JSON-encodes strings, even with a text/plain
		// header, and sends a Blob as is, as a file.
		.handler(({ input }) => new Blob([`${input.id} ${input.name}`], { type: "text/plain" })),
	echo: os
		.route({ method: "POST", path: "/json" })
		.input(passthrough<unknown>())
		.handler(({ input }) => input),
	posts: {
		get: os
			.route({ method: "GET", path: "/posts/{id}" })
			.errors({ POST_NOT_FOUND: {} })
			.input(passthrough<{ id: string }>())
			.handler(({ input, errors }) => {
				const post = posts.get(input.id);
				if (!post) throw errors.POST_NOT_FOUND();
				return post;
			}),
	},
};

// Error statuses are mapped by code on the handler.
export const handlerOptions = {
	errorStatuses: { ...COMMON_ERROR_STATUSES, POST_NOT_FOUND: 404 },
};
