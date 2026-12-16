// Node's own HTTP server doing each case's reading and writing, with no
// framework and no validation: the floor for the frameworks' overhead. It
// avoids Node's slower paths, `new URL()` and async iteration of the body.
import { createServer, type ServerResponse } from "node:http";
import { type Post, port } from "../shared.ts";

const posts = new Map<string, Post>();

// Thrown and caught as in the frameworks, so the error case isn't just another
// JSON response.
class PostNotFound extends Error {
	status = 404;
	code = "POST_NOT_FOUND";
}

const json = (response: ServerResponse, value: unknown, status = 200) => {
	const body = JSON.stringify(value);
	response
		.writeHead(status, {
			"content-type": "application/json",
			"content-length": Buffer.byteLength(body),
		})
		.end(body);
};

createServer((request, response) => {
	const url = request.url ?? "/";
	const queryStart = url.indexOf("?");
	const path = queryStart === -1 ? url : url.slice(0, queryStart);
	const [, first, id] = path.split("/");
	if (request.method === "GET" && path === "/") return json(response, { message: "Hello, World!" });
	if (request.method === "GET" && first === "id" && id) {
		const query = new URLSearchParams(queryStart === -1 ? "" : url.slice(queryStart + 1));
		const body = `${id} ${query.get("name")}`;
		response
			.writeHead(200, { "content-type": "text/plain", "content-length": Buffer.byteLength(body) })
			.end(body);
		return;
	}
	if (request.method === "POST" && path === "/json") {
		const chunks: Buffer[] = [];
		request.on("data", (chunk: Buffer) => chunks.push(chunk));
		request.on("end", () => json(response, JSON.parse(Buffer.concat(chunks).toString())));
		return;
	}
	if (request.method === "GET" && first === "posts" && id) {
		try {
			const post = posts.get(id);
			if (!post) throw new PostNotFound();
			return json(response, post);
		} catch (error) {
			if (error instanceof PostNotFound) return json(response, { code: error.code }, error.status);
			return json(response, { code: "INTERNAL_SERVER_ERROR" }, 500);
		}
	}
	response.writeHead(404).end("Not Found");
}).listen(port);
