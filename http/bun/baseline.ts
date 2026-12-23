// Bun's own routes doing each case's reading and writing, with no framework
// and no validation: the floor for the frameworks' overhead.
import type { PostBody } from "../schemas.ts";
import { extraPaths, findUser, port, savePost } from "../shared.ts";

const query = ({ url }: Request) => new URLSearchParams(url.slice(url.indexOf("?") + 1));

const extra = ({ params }: Bun.BunRequest) => Response.json(params);

Bun.serve({
	port,
	fetch: () => new Response("Not Found", { status: 404 }),
	routes: {
		...Object.fromEntries(extraPaths.map((path) => [path, { GET: extra, PUT: extra }])),
		"/": () => new Response("Hello, World!"),
		"/id/:id": (request: Bun.BunRequest<"/id/:id">) =>
			new Response(`${request.params.id} ${query(request).get("name")}`, {
				headers: { "x-powered-by": "benchmark" },
			}),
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
						{ version: Number(query(request).get("version")) },
						(await request.json()) as typeof PostBody.infer,
					),
				);
			},
		},
	},
});
