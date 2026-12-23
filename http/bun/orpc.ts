import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { router } from "../apps/orpc.ts";
import { port } from "../shared.ts";

const handler = new OpenAPIHandler(router);

Bun.serve({
	fetch: async (request) => {
		const { matched, response } = await handler.handle(request, {
			context: { authorization: request.headers.get("authorization") },
		});
		return matched ? response : new Response("Not Found", { status: 404 });
	},
	port,
});
