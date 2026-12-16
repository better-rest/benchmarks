// Bun's own routes doing each case's reading and writing, with no framework
// and no validation: the floor for the frameworks' overhead.
import { type Post, port } from "../shared.ts";

const posts = new Map<string, Post>();

// Thrown and caught as in the frameworks, so the error case isn't just another
// JSON response.
class PostNotFound extends Error {
	status = 404;
	code = "POST_NOT_FOUND";
}

Bun.serve({
	port,
	fetch: () => new Response("Not Found", { status: 404 }),
	routes: {
		"/": () => Response.json({ message: "Hello, World!" }),
		"/id/:id": (request: Bun.BunRequest<"/id/:id">) =>
			new Response(`${request.params.id} ${new URL(request.url).searchParams.get("name")}`),
		"/json": { POST: async (request: Request) => Response.json(await request.json()) },
		"/posts/:id": (request: Bun.BunRequest<"/posts/:id">) => {
			const post = posts.get(request.params.id);
			if (!post) throw new PostNotFound();
			return Response.json(post);
		},
	},
	error: (error) => {
		if (error instanceof PostNotFound)
			return Response.json({ code: error.code }, { status: error.status });
		return new Response("Internal Server Error", { status: 500 });
	},
});
