// The router, served with the OpenAPI (REST) handler by bun/orpc.ts and
// node/orpc.ts, since the cases are REST requests.
import "@orpc/openapi/extensions/route";
import { os, type } from "@orpc/server";
import { type as object } from "arktype";
import { PostBody, PostParams, PostQuery } from "../schemas.ts";
import { extraPaths, findUser, savePost } from "../shared.ts";

// The OpenAPI handler JSON-encodes strings, and sends a Blob as is.
const text = (value: string) => new Blob([value], { type: "text/plain" });

export const router = {
	plaintext: os.route({ method: "GET", path: "/" }).handler(() => text("Hello, World!")),
	query: os
		.route({ method: "GET", path: "/id/{id}", outputStructure: "detailed" })
		.input(type<{ id: string; name: string }>())
		.handler(({ input }) => ({
			headers: { "x-powered-by": "benchmark" },
			body: text(`${input.id} ${input.name}`),
		})),
	json: os
		.route({ method: "POST", path: "/json" })
		.input(type<unknown>())
		.handler(({ input }) => input),
	updatePost: os
		.$context<{ authorization: string | null | undefined }>()
		.route({ method: "PUT", path: "/orgs/{orgId}/posts/{postId}", inputStructure: "detailed" })
		.errors({ UNAUTHORIZED: {} })
		.use(async ({ context, errors, next }) => {
			const user = await findUser(context.authorization);
			if (!user) throw errors.UNAUTHORIZED();
			return next({ context: { user } });
		})
		.input(object({ params: PostParams, query: PostQuery, body: PostBody }))
		.handler(({ context, input }) => savePost(context.user, input.params, input.query, input.body)),
	extra: Object.fromEntries(
		extraPaths.map((extraPath) => {
			const path = extraPath.replace(/:(\w+)/g, "{$1}") as `/${string}`;
			return [
				path,
				{
					get: os.route({ method: "GET", path }).handler(({ input }) => input),
					put: os.route({ method: "PUT", path }).handler(({ input }) => input),
				},
			];
		}),
	),
};
