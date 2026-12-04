// Generates a project per framework with N blog post resources of five routes
// (list, get, create, update, remove), each input a Standard Schema, and a
// typed client call for every route, then type-checks it with one
// `tsc --singleThreaded`, stopped after five minutes.
//
//   bun typecheck/run.ts                        every framework at 150, 600 and 3,000 routes
//   bun typecheck/run.ts 300 -- rest-rpc hono   chosen route counts and frameworks
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
	describeMachine,
	machine,
	markdownTable,
	names as displayNames,
	updateReadme,
	updateReadmeVersions,
	versions,
	writeResults,
} from "../report.ts";

type Framework = {
	/** The resource `posts${i}`, exported under that name. */
	resource: (i: number) => string;
	/** The app or router of every resource, exported as `app`. */
	app: (names: string[]) => string;
	client: string;
	/** A typed call of each route of resource `i`. */
	calls: (i: number) => string;
	/** Lines that must be type errors, so inference falling back to `any` fails. */
	checks: (i: number) => string;
};

const groups = (names: string[]) =>
	Array.from({ length: Math.ceil(names.length / 10) }, (_, i) => names.slice(i * 10, i * 10 + 10));

const shared = `import type { StandardSchemaV1 } from "@standard-schema/spec";

export type Post = { id: string; title: string; body: string };
export declare const post: Post;
export declare const schema: <T>() => StandardSchemaV1<T>;
`;

const frameworks: Record<string, Framework> = {
	"rest-rpc": {
		resource: (i) => `import { route } from "@rest-rpc/server";
import { post, schema } from "../shared";

export const posts${i} = {
	list: route.get("/posts${i}").query(schema<{ limit?: string }>()).handler(() => [post]),
	get: route.get("/posts${i}/:id").handler(({ params }) => ({ ...post, id: params.id })),
	create: route
		.post("/posts${i}")
		.body(schema<{ title: string; body: string }>())
		.handler(({ body }) => ({ id: "1", ...body })),
	update: route
		.patch("/posts${i}/:id")
		.body(schema<{ title?: string; body?: string }>())
		.handler(({ params, body }) => ({ ...post, ...body, id: params.id })),
	remove: route.delete("/posts${i}/:id").handler(() => ({ ok: true })),
};
`,
		app: (names) => `${names.map((name) => `import { ${name} } from "./resources/${name}";`).join("\n")}

export const app = { ${names.join(", ")} };
`,
		client: `import { createClient } from "@rest-rpc/server";
import { app } from "./app";

export const client = createClient(app, { origin: "http://localhost" });
`,
		calls: (i) => `import { client } from "../client";
import type { Post } from "../shared";

export const list: readonly Post[] = (await client.posts${i}.list({ query: { limit: "10" } })).body;
export const get: Post = (await client.posts${i}.get({ params: { id: "1" } })).body;
export const created: Post = (await client.posts${i}.create({ body: { title: "a", body: "b" } })).body;
export const updated: Post = (await client.posts${i}.update({ params: { id: "1" }, body: { title: "a" } })).body;
export const removed: { ok: boolean } = (await client.posts${i}.remove({ params: { id: "1" } })).body;
`,
		checks: (i) => `import { client } from "./client";

// @ts-expect-error The title is a string.
await client.posts${i}.create({ body: { title: 1, body: "b" } });
// @ts-expect-error The response is a post.
export const wrong: number = (await client.posts${i}.get({ params: { id: "1" } })).body;
`,
	},
	orpc: {
		resource: (i) => `import { os } from "@orpc/server";
import { post, schema } from "../shared";

export const posts${i} = {
	list: os
		.route({ method: "GET", path: "/posts${i}" })
		.input(schema<{ limit?: string }>())
		.handler(() => [post]),
	get: os
		.route({ method: "GET", path: "/posts${i}/{id}" })
		.input(schema<{ id: string }>())
		.handler(({ input }) => ({ ...post, id: input.id })),
	create: os
		.route({ method: "POST", path: "/posts${i}" })
		.input(schema<{ title: string; body: string }>())
		.handler(({ input }) => ({ id: "1", ...input })),
	update: os
		.route({ method: "PATCH", path: "/posts${i}/{id}" })
		.input(schema<{ id: string; title?: string; body?: string }>())
		.handler(({ input }) => ({ ...post, ...input })),
	remove: os
		.route({ method: "DELETE", path: "/posts${i}/{id}" })
		.input(schema<{ id: string }>())
		.handler(() => ({ ok: true })),
};
`,
		app: (names) => `import "@orpc/openapi/extensions/route";
${names.map((name) => `import { ${name} } from "./resources/${name}";`).join("\n")}

export const app = { ${names.join(", ")} };
`,
		client: `import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import type { app } from "./app";

export const client: RouterClient<typeof app> = createORPCClient(new RPCLink({}));
`,
		calls: (i) => `import { client } from "../client";
import type { Post } from "../shared";

export const list: Post[] = await client.posts${i}.list({ limit: "10" });
export const get: Post = await client.posts${i}.get({ id: "1" });
export const created: Post = await client.posts${i}.create({ title: "a", body: "b" });
export const updated: Post = await client.posts${i}.update({ id: "1", title: "a" });
export const removed: { ok: boolean } = await client.posts${i}.remove({ id: "1" });
`,
		checks: (i) => `import { client } from "./client";

// @ts-expect-error The title is a string.
await client.posts${i}.create({ title: 1, body: "b" });
// @ts-expect-error The response is a post.
export const wrong: number = await client.posts${i}.get({ id: "1" });
`,
	},
	hono: {
		resource: (i) => `import { sValidator } from "@hono/standard-validator";
import { Hono } from "hono";
import { post, schema } from "../shared";

export const posts${i} = new Hono()
	.get("/", sValidator("query", schema<{ limit?: string }>()), (c) => c.json([post]))
	.get("/:id", (c) => c.json({ ...post, id: c.req.param("id") }))
	.post("/", sValidator("json", schema<{ title: string; body: string }>()), (c) =>
		c.json({ id: "1", ...c.req.valid("json") }),
	)
	.patch("/:id", sValidator("json", schema<{ title?: string; body?: string }>()), (c) =>
		c.json({ ...post, ...c.req.valid("json"), id: c.req.param("id") }),
	)
	.delete("/:id", (c) => c.json({ ok: true }));
`,
		// Modules of ten resources, since one chain of every resource exceeds
		// TypeScript's instantiation depth.
		app: (names) => `import { Hono } from "hono";
${names.map((name) => `import { ${name} } from "./resources/${name}";`).join("\n")}

${groups(names)
	.map(
		(group, i) =>
			`const module${i} = new Hono()\n${group.map((name) => `\t.route("/${name}", ${name})`).join("\n")};`,
	)
	.join("\n")}

export const app = new Hono()
${groups(names).map((_, i) => `\t.route("/", module${i})`).join("\n")};
`,
		client: `import { hc } from "hono/client";
import type { app } from "./app";

export const client = hc<typeof app>("http://localhost");
`,
		// Responses include the validators' 400, so calls check \`ok\` first.
		calls: (i) => `import { client } from "../client";
import type { Post } from "../shared";

const resource = client.posts${i};
const list = await resource.$get({ query: { limit: "10" } });
if (list.ok) { const value: Post[] = await list.json(); }
const get = await resource[":id"].$get({ param: { id: "1" } });
if (get.ok) { const value: Post = await get.json(); }
const created = await resource.$post({ json: { title: "a", body: "b" } });
if (created.ok) { const value: Post = await created.json(); }
const updated = await resource[":id"].$patch({ param: { id: "1" }, json: { title: "a" } });
if (updated.ok) { const value: Post = await updated.json(); }
const removed = await resource[":id"].$delete({ param: { id: "1" } });
if (removed.ok) { const value: { ok: boolean } = await removed.json(); }
`,
		checks: (i) => `import { client } from "./client";

// @ts-expect-error The title is a string.
await client.posts${i}.$post({ json: { title: 1, body: "b" } });
const response = await client.posts${i}[":id"].$get({ param: { id: "1" } });
// @ts-expect-error The response is a post.
if (response.ok) { const wrong: number = await response.json(); }
`,
	},
	elysia: {
		resource: (i) => `import { Elysia } from "elysia";
import { post, schema } from "../shared";

export const posts${i} = new Elysia({ prefix: "/posts${i}" })
	.get("/", { query: schema<{ limit?: string }>() }, () => [post])
	.get("/:id", ({ params }) => ({ ...post, id: params.id }))
	.post("/", { body: schema<{ title: string; body: string }>() }, ({ body }) => ({
		id: "1",
		...body,
	}))
	.patch("/:id", { body: schema<{ title?: string; body?: string }>() }, ({ params, body }) => ({
		...post,
		...body,
		id: params.id,
	}))
	.delete("/:id", () => ({ ok: true }));
`,
		// Modules of ten resources, as for Hono.
		app: (names) => `import { Elysia } from "elysia";
${names.map((name) => `import { ${name} } from "./resources/${name}";`).join("\n")}

${groups(names)
	.map((group, i) => `const module${i} = new Elysia()\n${group.map((name) => `\t.use(${name})`).join("\n")};`)
	.join("\n")}

export const app = new Elysia()
${groups(names).map((_, i) => `\t.use(module${i})`).join("\n")};
`,
		client: `import { treaty } from "@elysia/eden";
import type { app } from "./app";

export const client = treaty<typeof app>("localhost");
`,
		// \`data\` is null when the call fails.
		calls: (i) => `import { client } from "../client";
import type { Post } from "../shared";

const resource = client.posts${i};
export const list: Post[] | null = (await resource.get({ query: { limit: "10" } })).data;
export const get: Post | null = (await resource({ id: "1" }).get()).data;
export const created: Post | null = (await resource.post({ title: "a", body: "b" })).data;
export const updated: Post | null = (await resource({ id: "1" }).patch({ title: "a" })).data;
export const removed: { ok: boolean } | null = (await resource({ id: "1" }).delete()).data;
`,
		checks: (i) => `import { client } from "./client";

// @ts-expect-error The title is a string.
await client.posts${i}.post({ title: 1, body: "b" });
// @ts-expect-error The response is a post.
export const wrong: number | null = (await client.posts${i}({ id: "1" }).get()).data;
`,
	},
};

const dir = import.meta.dir;
const tsc = path.resolve(dir, "../node_modules/.bin/tsc");
const split = process.argv.indexOf("--");
const counts = (split === -1 ? process.argv.slice(2) : process.argv.slice(2, split)).map(Number);
const chosen = split === -1 ? Object.keys(frameworks) : process.argv.slice(split + 1);

const generate = (name: string, framework: Framework, resources: number) => {
	const root = path.join(dir, "generated", name);
	rmSync(root, { recursive: true, force: true });
	for (const folder of ["src/resources", "src/calls"]) mkdirSync(path.join(root, folder), { recursive: true });
	const names = Array.from({ length: resources }, (_, i) => `posts${i}`);
	const write = (file: string, content: string) => writeFileSync(path.join(root, file), content);
	write("tsconfig.json", JSON.stringify({ extends: "../../tsconfig.base.json", include: ["src"] }));
	write("src/shared.ts", shared);
	write("src/app.ts", framework.app(names));
	write("src/client.ts", framework.client);
	write("src/checks.ts", framework.checks(resources - 1));
	for (let i = 0; i < resources; i++) {
		write(`src/resources/posts${i}.ts`, framework.resource(i));
		write(`src/calls/posts${i}.ts`, framework.calls(i));
	}
	return root;
};

type Result = {
	framework: string;
	routes: number;
	instantiationsPerRoute: number | null;
	/** `null` when the check timed out or failed. */
	checkSeconds: number | null;
	timedOut: boolean;
	errors: number;
};

const routeCounts = counts.length ? counts : [150, 600, 3000];
const results: Result[] = [];
for (const routes of routeCounts) {
	for (const name of chosen) {
		const framework = frameworks[name];
		if (!framework) throw new Error(`Unknown framework ${name}.`);
		const cwd = generate(name, framework, Math.ceil(routes / 5));
		const result = Bun.spawnSync([tsc, "-p", ".", "--singleThreaded", "--extendedDiagnostics"], {
			cwd,
			timeout: 300_000,
			maxBuffer: 1 << 26,
		});
		const output = result.stdout.toString();
		const value = (label: string) => {
			const match = new RegExp(`^${label}:\\s+([\\d.]+)`, "m").exec(output)?.[1];
			return match === undefined ? null : Number(match);
		};
		const errors = output.split("\n").filter((line) => line.includes("error TS"));
		const instantiations = value("Instantiations");
		results.push({
			framework: displayNames[name]!,
			routes,
			instantiationsPerRoute: instantiations === null ? null : Math.round(instantiations / routes),
			checkSeconds: value("Check time"),
			timedOut: result.exitedDueToTimeout ?? false,
			errors: errors.length,
		});
		console.log(results.at(-1));
		for (const error of errors.slice(0, 3)) console.log(`  ${error}`);
	}
}

const table = (cell: (result: Result) => string | number | undefined) =>
	markdownTable(
		["Routes", ...chosen.map((name) => displayNames[name]!)],
		routeCounts.map((routes) => [
			routes,
			...chosen.map((name) => {
				const result = results.find((r) => r.routes === routes && r.framework === displayNames[name]);
				return result && cell(result);
			}),
		]),
	);
const checkTimes = table((r) =>
	r.checkSeconds === null ? (r.timedOut ? "timed out" : "–") : `${r.checkSeconds.toFixed(2)} s`,
);
const instantiations = table((r) => r.instantiationsPerRoute ?? "–");
console.log(`\nCheck time:\n\n${checkTimes}\n\nInstantiations per route:\n\n${instantiations}\n`);

// Only the default run of every framework at every route count is written,
// so a partial run can't replace the published results.
if (!process.argv.slice(2).length) {
	const measuredVersions = await versions();
	const measuredOn = machine();
	await writeResults("typecheck", {
		updated: new Date().toISOString(),
		machine: measuredOn,
		versions: measuredVersions,
		results,
	});
	await updateReadme(
		"typecheck",
		[
			`Check time, TypeScript ${measuredVersions.TypeScript}, on ${describeMachine(measuredOn)}:`,
			checkTimes,
			"Instantiations per route:",
			instantiations,
		].join("\n\n"),
	);
	await updateReadmeVersions();
}
