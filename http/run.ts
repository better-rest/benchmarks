// Starts each framework's Bun server for each case, warms it up for 2 seconds
// and loads it with bombardier for 5 (`BENCH_DURATION`). `--check` sends each
// request once and prints the response instead. Arguments filter the cases.
// Requires `bun` and `bombardier` on PATH.
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const port = 3737;
const base = `http://127.0.0.1:${port}`;
// `bun` is Bun's own routes without a framework, the floor for the others.
const servers = ["bun", "rest", "elysia", "hono", "orpc"] as const;
type Request = { method?: string; path: string; body?: string };
type Case = { status?: "4xx"; request: Request };

const cases: Record<string, Case> = {
	hello: { request: { path: "/" } },
	"params + query": { request: { path: "/id/1?name=bun" } },
	"json body": { request: { method: "POST", path: "/json", body: '{"hello":"world"}' } },
	error: { status: "4xx", request: { path: "/posts/1" } },
};

const args = process.argv.slice(2);
const check = args.includes("--check");
const filters = args.filter((arg) => !arg.startsWith("--"));
const duration = process.env.BENCH_DURATION ?? "5s";

const startServer = async (server: string) => {
	if (await fetch(base).catch(() => undefined)) throw new Error(`${base} is already in use.`);
	const child = spawn("bun", [fileURLToPath(new URL(`./${server}.ts`, import.meta.url))], {
		env: { ...process.env, PORT: String(port), NODE_ENV: "production" },
		stdio: ["ignore", "inherit", "inherit"],
	});
	let exited = false;
	child.once("exit", () => (exited = true));
	while (!(await fetch(base).catch(() => undefined))) {
		if (exited) throw new Error(`The ${server} server exited before it answered.`);
		await sleep(50);
	}
	return child;
};

const bombardier = (time: string, { method = "GET", path, body }: Request) =>
	JSON.parse(
		execFileSync("bombardier", [
			"-d", time, "-p", "r", "-o", "json", "-m", method,
			...(body ? ["-H", "content-type: application/json", "-b", body] : []),
			`${base}${path}`,
		]).toString(),
	).result;

const rows: Record<string, string | number>[] = [];
for (const [name, { status = "2xx", request }] of Object.entries(cases)) {
	if (filters.length && !filters.some((filter) => name.includes(filter))) continue;
	const row: Record<string, string | number> = { case: name };
	for (const server of servers) {
		const child = await startServer(server);
		try {
			if (check) {
				const response = await fetch(`${base}${request.path}`, {
					method: request.method ?? "GET",
					headers: request.body ? { "content-type": "application/json" } : {},
					body: request.body,
				});
				console.log(`${name.padEnd(15)} ${server.padEnd(7)} ${response.status} ${response.headers.get("content-type")} ${await response.text()}`);
				continue;
			}
			bombardier("2s", request);
			const result = bombardier(duration, request);
			const expected = result[`req${status}`];
			const total = ["1xx", "2xx", "3xx", "4xx", "5xx"].reduce((sum, bucket) => sum + result[`req${bucket}`], result.others);
			if (expected === 0 || expected !== total)
				throw new Error(`${name} / ${server}: ${total - expected} of ${total} responses are not ${status}`);
			row[server] = Math.round(result.rps.mean);
			console.log(`${name} / ${server}: ${row[server].toLocaleString()} req/s`);
		} finally {
			child.kill();
			await once(child, "exit");
		}
	}
	rows.push(row);
}
if (!check) {
	console.table(
		rows.map((row) =>
			Object.fromEntries(
				Object.entries(row).map(([key, value]) => [key, typeof value === "number" ? value.toLocaleString() : value]),
			),
		),
	);
}
