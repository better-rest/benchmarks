import { sValidator } from "@hono/standard-validator";
import { Hono } from "hono";
import { passthrough, type Post, serve, validate } from "./shared.ts";

const posts = new Map<string, Post>();

class PostNotFound extends Error {
	constructor(readonly data: { id: string }) {
		super("POST_NOT_FOUND");
	}
}
const errorData = passthrough<{ id: string }>();

const app = new Hono()
	.get("/", (c) => c.json({ message: "Hello, World!" }))
	.get("/id/:id", sValidator("query", passthrough<{ name: string }>()), (c) =>
		c.json({ id: c.req.param("id"), name: c.req.valid("query").name }),
	)
	.post("/json", sValidator("json", passthrough<unknown>()), (c) =>
		c.json(c.req.valid("json")),
	)
	.get("/posts/:id", (c) => {
		const post = posts.get(c.req.param("id"));
		if (!post) throw new PostNotFound({ id: c.req.param("id") });
		return c.json(post);
	})
	.onError((error, c) => {
		if (error instanceof PostNotFound)
			return c.json(
				{ code: "POST_NOT_FOUND", data: validate(errorData, error.data) },
				404,
			);
		return c.json({ code: "INTERNAL_SERVER_ERROR" }, 500);
	});

serve(app);
