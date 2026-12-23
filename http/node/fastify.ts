// Node only.
import Fastify from "fastify";
import type { PostBody, PostParams, PostQuery } from "../schemas.ts";
import { extraPaths, findUser, port, savePost, type User } from "../shared.ts";

declare module "fastify" {
	interface FastifyRequest {
		user: User | null;
	}
}

const string = { type: "string" };
const integer = { type: "integer" };
const object = (properties: Record<string, object>) => ({
	type: "object",
	properties,
	required: Object.keys(properties),
});
const post = {
	title: string,
	content: string,
	published: { type: "boolean" },
	tags: { type: "array", items: string },
	author: object({ name: string, email: string }),
};

const app = Fastify();

app.decorateRequest("user", null);

app.get("/", async () => "Hello, World!");
app.get<{ Params: { id: string }; Querystring: { name: string } }>("/id/:id", async (request, reply) => {
	reply.header("x-powered-by", "benchmark");
	return `${request.params.id} ${request.query.name}`;
});
app.post("/json", async (request) => request.body);
app.put<{
	Params: typeof PostParams.infer;
	Querystring: typeof PostQuery.infer;
	Body: typeof PostBody.infer;
}>(
	"/orgs/:orgId/posts/:postId",
	{
		schema: {
			params: object({ orgId: string, postId: integer }),
			querystring: object({ version: integer }),
			body: object(post),
			response: {
				200: object({
					id: integer,
					orgId: string,
					version: integer,
					...post,
					updatedBy: object({ id: integer, name: string }),
				}),
			},
		},
		preHandler: async (request, reply) => {
			const user = await findUser(request.headers.authorization);
			if (!user) return reply.code(401).send({ code: "UNAUTHORIZED" });
			request.user = user;
		},
	},
	async ({ user, params, query, body }) => savePost(user!, params, query, body),
);

for (const path of extraPaths) {
	app.get(path, async (request) => request.params);
	app.put(path, async (request) => request.params);
}

await app.listen({ port, host: "127.0.0.1" });
