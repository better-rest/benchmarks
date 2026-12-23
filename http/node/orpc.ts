import { createServer } from "node:http";
import { OpenAPIHandler } from "@orpc/openapi/node";
import { router } from "../apps/orpc.ts";
import { port } from "../shared.ts";

const handler = new OpenAPIHandler(router);

createServer(async (request, response) => {
	const { matched } = await handler.handle(request, response, {
		context: { authorization: request.headers.authorization },
	});
	if (!matched) response.writeHead(404).end("Not Found");
}).listen(port);
