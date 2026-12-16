// The app, served by bun/elysia.ts and node/elysia.ts. Elysia takes its
// runtime adapter when the app is created, so each server creates its own.
import { Elysia } from "elysia";
import type { ElysiaAdapterOptions } from "elysia/adapter";
import { passthrough, type Post } from "../shared.ts";

const posts = new Map<string, Post>();

export const createApp = (config?: { adapter: ElysiaAdapterOptions<void> }) =>
	new Elysia(config)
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
		});
