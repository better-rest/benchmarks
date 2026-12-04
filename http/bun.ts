// Bun's own routes doing each case's reading and writing, with no framework
// and no validation: the floor for the frameworks' overhead.
import { type Post, serve } from "./shared.ts";

const posts = new Map<string, Post>();

serve({
	fetch: () => new Response("Not Found", { status: 404 }),
	routes: {
		"/": () => Response.json({ message: "Hello, World!" }),
		"/id/:id": (request: Bun.BunRequest<"/id/:id">) =>
			Response.json({
				id: request.params.id,
				name: new URL(request.url).searchParams.get("name"),
			}),
		"/json": { POST: async (request: Request) => Response.json(await request.json()) },
		"/posts/:id": (request: Bun.BunRequest<"/posts/:id">) => {
			const post = posts.get(request.params.id);
			if (!post)
				return Response.json(
					{ code: "POST_NOT_FOUND", data: { id: request.params.id } },
					{ status: 404 },
				);
			return Response.json(post);
		},
	},
});
