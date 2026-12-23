// For the frameworks that recommend Standard Schemas.
import { type } from "arktype";

export const PostParams = type({ orgId: "string", postId: "string.integer.parse" });
export const PostQuery = type({ version: "string.integer.parse" });
export const PostBody = type({
	title: "string",
	content: "string",
	published: "boolean",
	tags: "string[]",
	author: { name: "string", email: "string" },
});
