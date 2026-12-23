// Node's own HTTP server doing each case's reading and writing, with no
// framework and no validation: the floor for the frameworks' overhead. It
// avoids Node's slower paths, `new URL()` and async iteration of the body.
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { PostBody } from "../schemas.ts";
import { findUser, port, savePost } from "../shared.ts";

const send = (response: ServerResponse, type: string, body: string, status = 200) => {
	response
		.writeHead(status, { "content-type": type, "content-length": Buffer.byteLength(body) })
		.end(body);
};
const json = (response: ServerResponse, value: unknown, status?: number) =>
	send(response, "application/json", JSON.stringify(value), status);

const readJson = (request: IncomingMessage) =>
	new Promise<unknown>((resolve) => {
		const chunks: Buffer[] = [];
		request.on("data", (chunk: Buffer) => chunks.push(chunk));
		request.on("end", () => resolve(JSON.parse(Buffer.concat(chunks).toString())));
	});

createServer(async (request, response) => {
	const { method, url = "/" } = request;
	const [path = "/", search] = url.split("?");
	const [, first, id = "", , postId] = path.split("/");
	if (method === "GET" && path === "/") return send(response, "text/plain", "Hello, World!");
	if (method === "GET" && first === "id") {
		response.setHeader("x-powered-by", "benchmark");
		return send(response, "text/plain", `${id} ${new URLSearchParams(search).get("name")}`);
	}
	if (method === "POST" && path === "/json") return json(response, await readJson(request));
	if (method === "PUT" && first === "orgs") {
		const user = await findUser(request.headers.authorization);
		if (!user) return json(response, { code: "UNAUTHORIZED" }, 401);
		const version = Number(new URLSearchParams(search).get("version"));
		const body = (await readJson(request)) as typeof PostBody.infer;
		return json(response, await savePost(user, { orgId: id, postId: Number(postId) }, { version }, body));
	}
	response.writeHead(404).end("Not Found");
}).listen(port);
