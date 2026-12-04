import { createServer } from "node:http";
import { OpenAPIHandler } from "@orpc/openapi/node";
import { handlerOptions, router } from "../apps/orpc.ts";
import { port } from "../shared.ts";

const handler = new OpenAPIHandler(router, handlerOptions);

createServer(async (request, response) => {
	const { matched } = await handler.handle(request, response);
	if (!matched) response.writeHead(404).end("Not Found");
}).listen(port);
