// Bun only: Elysia 2.0 rc has no Node adapter.
import { Elysia } from "elysia";
import { passthrough, type Post, port } from "../shared.ts";

const posts = new Map<string, Post>();

new Elysia()
	.get("/", () => ({ message: "Hello, World!" }))
	.get(
		"/id/:id",
		{ query: passthrough<{ name: string }>() },
		({ params, query }) => `${params.id} ${query.name}`,
	)
	.post("/json", { body: passthrough<unknown>() }, ({ body }) => body)
	.get("/posts/:id", ({ params, status }) => {
		const post = posts.get(params.id);
		if (!post) throw status(404, { code: "POST_NOT_FOUND" });
		return post;
	})
	.listen(port);

