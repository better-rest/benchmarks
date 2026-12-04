import { Elysia } from "elysia";
import { passthrough, type Post, port, validate } from "./shared.ts";

const posts = new Map<string, Post>();

class PostNotFound extends Error {
	constructor(readonly data: { id: string }) {
		super("POST_NOT_FOUND");
	}
}
const errorData = passthrough<{ id: string }>();

new Elysia()
	.onError(PostNotFound, ({ error, set }) => {
		set.status = 404;
		return { code: "POST_NOT_FOUND", data: validate(errorData, error.data) };
	})
	.get("/", () => ({ message: "Hello, World!" }))
	.get("/id/:id", { query: passthrough<{ name: string }>() }, ({ params, query }) => ({
		id: params.id,
		name: query.name,
	}))
	.post("/json", { body: passthrough<unknown>() }, ({ body }) => body)
	.get("/posts/:id", ({ params }) => {
		const post = posts.get(params.id);
		if (!post) throw new PostNotFound({ id: params.id });
		return post;
	})
	.listen(port);

process.on("SIGTERM", () => process.exit());
