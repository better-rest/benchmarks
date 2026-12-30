// Bun's own routes doing each case's reading and writing, with no framework
// and no validation, the way that's fast on Bun: about the floor for the
// frameworks' overhead.
import type { PostBody } from "../schemas.ts";
import { extraPaths, findUser, port, savePost } from "../shared.ts";

// Faster than `URLSearchParams`.
const readQuery = ({ url }: Request, name: string) => {
	for (const pair of url.slice(url.indexOf("?") + 1).split("&")) {
		if (!pair.startsWith(`${name}=`)) continue;
		const value = pair.slice(name.length + 1);
		return /[%+]/.test(value) ? decodeURIComponent(value.replaceAll("+", " ")) : value;
	}
	return null;
};

const extra = ({ params }: Bun.BunRequest) => Response.json(params);

Bun.serve({
	port,
	fetch: () => new Response("Not Found", { status: 404 }),
	routes: {
		...Object.fromEntries(extraPaths.map((path) => [path, { GET: extra, PUT: extra }])),
		"/": () => new Response("Hello, World!"),
		"/id/:id": (request: Bun.BunRequest<"/id/:id">) => {
			const response = new Response(`${request.params.id} ${readQuery(request, "name")}`);
			// Faster than creating the response with them.
			response.headers.set("x-powered-by", "benchmark");
			return response;
		},
		"/json": { POST: async (request: Request) => Response.json(await request.json()) },
		"/orgs/:orgId/posts/:postId": {
			PUT: async (request: Bun.BunRequest<"/orgs/:orgId/posts/:postId">) => {
				const user = await findUser(request.headers.get("authorization"));
				if (!user) return Response.json({ code: "UNAUTHORIZED" }, { status: 401 });
				const { orgId, postId } = request.params;
				return Response.json(
					await savePost(
						user,
						{ orgId, postId: Number(postId) },
						{ version: Number(readQuery(request, "version")) },
						(await request.json()) as typeof PostBody.infer,
					),
				);
			},
		},
	},
});
