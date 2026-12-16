// The app, served by bun/hono.ts and node/hono.ts. Validated routes use Hono
// 5's `defineHandler()`, which takes Standard Schemas itself.
import { Hono } from "hono";
import { defineHandler } from "hono/handler";
import { HTTPException } from "hono/http-exception";
import { passthrough, type Post } from "../shared.ts";

const posts = new Map<string, Post>();

export const app = new Hono()
	.get("/", (c) => c.json({ message: "Hello, World!" }))
	.get(
		"/id/:id",
		// A returned string is sent as HTML, so plain text goes through `c.text()`.
		defineHandler({ query: passthrough<{ name: string }>() })((c, { query }) =>
			c.text(`${c.req.param("id")} ${query.name}`),
		),
	)
	.post("/json", defineHandler({ json: passthrough<unknown>() })((_, { json }) => json))
	.get("/posts/:id", (c) => {
		const post = posts.get(c.req.param("id"));
		if (!post)
			throw new HTTPException(404, { res: c.json({ code: "POST_NOT_FOUND" }, 404) });
		return c.json(post);
	});
