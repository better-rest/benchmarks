import { OpenAPIHandler } from "@orpc/openapi/fetch";
import { handlerOptions, router } from "../apps/orpc.ts";
import { port } from "../shared.ts";

const handler = new OpenAPIHandler(router, handlerOptions);

Bun.serve({
	fetch: async (request) => {
		const { matched, response } = await handler.handle(request);
		return matched ? response : new Response("Not Found", { status: 404 });
	},
	port,
});
