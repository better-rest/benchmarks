import type { PostBody, PostParams, PostQuery } from "./schemas.ts";

export const port = Number(process.env.PORT ?? 3737);

process.on("SIGTERM", () => process.exit());

export type User = { id: number; name: string };

export const findUser = async (authorization: string | null | undefined): Promise<User | undefined> =>
	authorization === "Bearer token" ? { id: 1, name: "Ada" } : undefined;

export const savePost = async (
	user: User,
	{ orgId, postId }: typeof PostParams.infer,
	{ version }: typeof PostQuery.infer,
	body: typeof PostBody.infer,
) => ({ id: postId, orgId, version: version + 1, ...body, updatedBy: user });

// Registered for GET and PUT but never requested, to give routers more to match.
export const extraPaths = [
	"alerts", "assets", "billing", "branches", "builds", "comments", "deploys", "domains", "drafts",
	"events", "files", "groups", "invoices", "issues", "keys", "labels", "logs", "members", "pages",
	"projects", "reports", "roles", "teams", "tokens", "webhooks",
].map((resource) => `/orgs/:orgId/${resource}/:id` as const);
