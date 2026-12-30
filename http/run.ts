// Loads each framework's server with bombardier, on Bun and on Node, in 5 rounds
// (`BENCH_ROUNDS`). In each round every server starts once, warms up on each
// case for a second, and is then loaded with each case for 2 seconds
// (`BENCH_DURATION`). Every other round runs the servers in reverse, so a machine
// that slows down over the run doesn't favor any of them. The result is the
// median of the rounds. On Linux with `taskset`, the server has a CPU core to
// itself. Run with Bun. Requires `bombardier` and `node` on PATH.
//
//   bun http/run.ts                             every case on every server
//   bun http/run.ts json real                   chosen cases
//   bun http/run.ts --servers=better-rest,hono     chosen servers, on every runtime
//   bun http/run.ts --servers=node/better-rest     a server on one runtime
//   bun http/run.ts --servers=node              every server on one runtime
//   bun http/run.ts --check                     each request once, printed
//   bun http/run.ts --dry-run                   print the results, write nothing
//
// A run of every case on every server writes its results to results/http.json
// and README.md. A run of chosen cases or servers only prints them.
import { readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import {
	bunVersion,
	type HttpMeasured,
	type HttpResults,
	httpTable,
	machine,
	publish,
	runtimeLabels,
	tablesMarkdown,
	versions,
} from "../report.ts";

const port = 3737;
const base = `http://127.0.0.1:${port}`;
// Servers by file name, in http/<runtime>/. `baseline` is each runtime's own
// server without a framework, the floor for the others. Fastify runs on
// Node only.
const runtimes = {
	bun: { command: process.execPath, servers: ["baseline", "better-rest", "elysia", "hono", "orpc"] },
	node: { command: "node", servers: ["baseline", "better-rest", "elysia", "hono", "orpc", "fastify"] },
};
type Runtime = keyof typeof runtimes;
type Request = { method?: string; path: string; headers?: Record<string, string>; body?: string };

const json = { "content-type": "application/json" };
const cases: Record<string, Request> = {
	plaintext: { path: "/" },
	"params + query": { path: "/id/1?name=bun" },
	json: { method: "POST", path: "/json", headers: json, body: '{"hello":"world"}' },
	"real world": {
		method: "PUT",
		path: "/orgs/acme/posts/42?version=3",
		headers: { ...json, authorization: "Bearer token" },
		body: JSON.stringify({
			title: "Hello, World!",
			content: "Lorem ipsum dolor sit amet, consectetur adipiscing elit. ".repeat(10),
			published: true,
			tags: ["http", "benchmark"],
			author: { name: "Ada", email: "ada@example.com" },
		}),
	},
};

const args = process.argv.slice(2);
const check = args.includes("--check");
const dryRun = args.includes("--dry-run");
const filters = args.filter((arg) => !arg.startsWith("--"));
const duration = process.env.BENCH_DURATION ?? "2s";
const rounds = Number(process.env.BENCH_ROUNDS ?? 5);
if (!Number.isInteger(rounds) || rounds < 1) throw new Error("BENCH_ROUNDS must be a positive integer.");
const warmup = "1s";

// The threads of the first CPU core for the server, and the others for bombardier.
const pinning = (() => {
	if (process.platform !== "linux" || !Bun.which("taskset")) return undefined;
	const siblings = readFileSync("/sys/devices/system/cpu/cpu0/topology/thread_siblings_list", "utf8").trim();
	const server = siblings.split(",").flatMap((range) => {
		const [from, to = from] = range.split("-").map(Number) as [number, number?];
		return Array.from({ length: to - from + 1 }, (_, i) => from + i);
	});
	const load = Array.from({ length: availableParallelism() }, (_, cpu) => cpu).filter((cpu) => !server.includes(cpu));
	return load.length ? { server: server.join(","), load: load.join(",") } : undefined;
})();
const pinned = (cpus: string | undefined) => (cpus ? ["taskset", "-c", cpus] : []);

const chosenCases = Object.entries(cases).filter(
	([name]) => !filters.length || filters.some((filter) => name.includes(filter)),
);

// Every server on every runtime, then the chosen ones: `name` on every runtime
// that has it, `runtime/name` on one, and `runtime` every server on it.
const allTargets = (Object.keys(runtimes) as Runtime[]).flatMap((runtime) =>
	runtimes[runtime].servers.map((server) => ({ runtime, server })),
);
const choices = args.find((arg) => arg.startsWith("--servers="))?.slice("--servers=".length).split(",");
const matches = (choice: string, { runtime, server }: (typeof allTargets)[number]) => {
	const [first, second] = choice.split("/");
	if (second !== undefined) return runtime === first && server === second;
	return first === runtime || first === server;
};
for (const choice of choices ?? [])
	if (!allTargets.some((target) => matches(choice, target)))
		throw new Error(`No server matches ${choice}: ${allTargets.map((t) => `${t.runtime}/${t.server}`).join(", ")}.`);
const targets = choices ? allTargets.filter((target) => choices.some((choice) => matches(choice, target))) : allTargets;

// Only a complete run is written, so a partial one can't replace the
// published results.
const complete = !filters.length && !choices && !dryRun && !check;

const startServer = async (runtime: Runtime, server: string) => {
	if (await fetch(base).catch(() => undefined)) throw new Error(`${base} is already in use.`);
	const child = Bun.spawn([...pinned(pinning?.server), runtimes[runtime].command, `${import.meta.dir}/${runtime}/${server}.ts`], {
		env: { ...process.env, PORT: String(port), NODE_ENV: "production" },
		stdio: ["ignore", "inherit", "inherit"],
	});
	while (!(await fetch(base).catch(() => undefined))) {
		if (child.exitCode !== null || child.signalCode !== null)
			throw new Error(`The ${runtime}/${server} server exited before it answered.`);
		await Bun.sleep(50);
	}
	return child;
};

const bombardier = (time: string, { method = "GET", path, headers = {}, body }: Request) => {
	const { success, stdout, stderr } = Bun.spawnSync([
		...pinned(pinning?.load), "bombardier", "-d", time, "-p", "r", "-o", "json", "-m", method,
		...Object.entries(headers).flatMap(([name, value]) => ["-H", `${name}: ${value}`]),
		...(body ? ["-b", body] : []),
		`${base}${path}`,
	]);
	if (!success) throw new Error(`bombardier failed: ${stderr.toString()}`);
	return JSON.parse(stdout.toString()).result;
};

const median = (values: number[]) => {
	const sorted = values.toSorted((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
};

const withServer = async (runtime: Runtime, server: string, run: () => void | Promise<void>) => {
	const child = await startServer(runtime, server);
	try {
		await run();
	} finally {
		child.kill();
		await child.exited;
	}
};

const checkCases = async (name: string) => {
	for (const [caseName, request] of chosenCases) {
		const response = await fetch(`${base}${request.path}`, {
			method: request.method ?? "GET",
			headers: request.headers,
			body: request.body,
		});
		console.log(`${name.padEnd(14)} ${caseName.padEnd(15)} ${response.status} ${response.headers.get("content-type")} ${await response.text()}`);
	}
};

const measure = (name: string, caseName: string, request: Request) => {
	const result = bombardier(duration, request);
	const total = ["1xx", "2xx", "3xx", "4xx", "5xx"].reduce((sum, bucket) => sum + result[`req${bucket}`], result.others);
	if (result.req2xx === 0 || result.req2xx !== total)
		throw new Error(`${name} / ${caseName}: ${total - result.req2xx} of ${total} responses are not 2xx`);
	return result.rps.mean as number;
};

// Requests per second by server and case, one for each round.
const samples: Record<string, Record<string, number[]>> = {};
for (let round = 0; round < (check ? 1 : rounds); round++) {
	if (!check) console.log(`Round ${round + 1} of ${rounds}`);
	for (const { runtime, server } of round % 2 ? targets.toReversed() : targets) {
		const name = `${runtime}/${server}`;
		await withServer(runtime, server, async () => {
			if (check) return checkCases(name);
			for (const [, request] of chosenCases) bombardier(warmup, request);
			for (const [caseName, request] of chosenCases)
				((samples[name] ??= {})[caseName] ??= []).push(measure(name, caseName, request));
		});
	}
}

// The medians, by runtime, case and server.
const measured: Partial<Record<Runtime, HttpMeasured>> = {};
if (!check)
	for (const { runtime, server } of targets)
		for (const [caseName] of chosenCases) {
			const values = samples[`${runtime}/${server}`]![caseName]!;
			const rps = Math.round(median(values));
			((measured[runtime] ??= {})[caseName] ??= {})[server] = rps;
			const spread = ((Math.max(...values) / Math.min(...values) - 1) * 100).toFixed(1);
			console.log(`${runtime}/${server} / ${caseName}: ${rps.toLocaleString("en-US")} req/s, rounds within ${spread}%`);
		}

if (!check) {
	const byRuntime = (Object.keys(measured) as Runtime[]).map(
		(runtime) => [runtimeLabels[runtime].label, runtimeLabels[runtime].baseline, measured[runtime]!] as const,
	);
	if (!complete) console.log(`\n${tablesMarkdown([httpTable("", byRuntime.map((entry) => [...entry]))])}`);
	else {
		const runtimeVersions: Record<Runtime, string> = {
			bun: bunVersion(),
			node: Bun.spawnSync(["node", "--version"]).stdout.toString().trim().replace(/^v/, ""),
		};
		const updated = new Date().toISOString();
		const results: HttpResults = {
			runtimes: Object.fromEntries(
				(Object.keys(measured) as Runtime[]).map((runtime) => [
					runtime,
					{ version: runtimeVersions[runtime], updated, machine: machine(), duration, rounds, results: measured[runtime]! },
				]),
			),
			versions: await versions(),
		};
		await publish("http", results);
	}
}
