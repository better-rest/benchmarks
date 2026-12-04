// Node only. Fastify plugs in other validators with a validator compiler, so
// it validates the same Standard Schemas as the other frameworks.
import createError from "@fastify/error";
import type { StandardSchemaV1 } from "@standard-schema/spec";
import Fastify from "fastify";
import { passthrough, type Post, port } from "../shared.ts";

const posts = new Map<string, Post>();

const PostNotFound = createError("POST_NOT_FOUND", "Post not found", 404);

const app = Fastify();

app.setValidatorCompiler(({ schema }) => (data) => {
	const result = (schema as StandardSchemaV1)["~standard"].validate(data);
	if (result instanceof Promise) throw new Error("Async schemas are not supported.");
	return result.issues ? { error: new Error("Invalid") } : { value: result.value };
});

app.get("/", async () => ({ message: "Hello, World!" }));
app.get<{ Params: { id: string }; Querystring: { name: string } }>(
	"/id/:id",
	{ schema: { querystring: passthrough<{ name: string }>() } },
	async (request) => `${request.params.id} ${request.query.name}`,
);
app.post("/json", { schema: { body: passthrough<unknown>() } }, async (request) => request.body);
app.get<{ Params: { id: string } }>("/posts/:id", async (request) => {
	const post = posts.get(request.params.id);
	if (!post) throw new PostNotFound();
	return post;
});

await app.listen({ port, host: "127.0.0.1" });
