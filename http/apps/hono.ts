// The app, served by bun/hono.ts and node/hono.ts.
import { Hono } from "hono";
import { defineHandler, defineMiddleware } from "hono/handler";
import { HTTPException } from "hono/http-exception";
import { PostBody, PostParams, PostQuery } from "../schemas.ts";
import { extraPaths, findUser, savePost, type User } from "../shared.ts";

const auth = defineMiddleware<{ Variables: { user: User } }>(async (c, next) => {
	const user = await findUser(c.req.header("authorization"));
	if (!user) throw new HTTPException(401);
	c.set("user", user);
	await next();
});

export const app = new Hono()
	.get("/", (c) => c.text("Hello, World!"))
	.get("/id/:id", (c) => {
		c.header("x-powered-by", "benchmark");
		return c.text(`${c.req.param("id")} ${c.req.query("name")}`);
	})
	.post("/json", async (c) => c.json(await c.req.json()))
	.put(
		"/orgs/:orgId/posts/:postId",
		defineHandler({ param: PostParams, query: PostQuery, json: PostBody })(
			auth,
			// Hono types callable schemas, as ArkType's are, as validation functions.
			(c, { param, query, json }) =>
				savePost(
					c.get("user"),
					param as typeof PostParams.infer,
					query as typeof PostQuery.infer,
					json as typeof PostBody.infer,
				),
		),
	);

for (const path of extraPaths) {
	app.get(path, (c) => c.json(c.req.param()));
	app.put(path, (c) => c.json(c.req.param()));
}
