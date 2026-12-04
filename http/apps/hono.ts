// The app, served by bun/hono.ts and node/hono.ts.
import { sValidator } from "@hono/standard-validator";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { passthrough, type Post } from "../shared.ts";

const posts = new Map<string, Post>();

export const app = new Hono()
	.get("/", (c) => c.json({ message: "Hello, World!" }))
	.get("/id/:id", sValidator("query", passthrough<{ name: string }>()), (c) =>
		c.text(`${c.req.param("id")} ${c.req.valid("query").name}`),
	)
	.post("/json", sValidator("json", passthrough<unknown>()), (c) =>
		c.json(c.req.valid("json")),
	)
	.get("/posts/:id", (c) => {
		const post = posts.get(c.req.param("id"));
		if (!post)
			throw new HTTPException(404, { res: c.json({ code: "POST_NOT_FOUND" }, 404) });
		return c.json(post);
	});
