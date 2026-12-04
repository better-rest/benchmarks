// Loads each framework's server with bombardier, on Bun and then on Node. Each
// server starts once, warms up on each case for 2 seconds, and is then loaded
// with each case in order for 10 seconds (`BENCH_DURATION`). Run with Bun.
// Requires `bombardier` and `node` on PATH.
//
//   bun http/run.ts                             every case on every server
//   bun http/run.ts error json                  chosen cases
//   bun http/run.ts --servers=rest-rpc,hono     chosen servers, on every runtime
//   bun http/run.ts --servers=node/rest-rpc     a server on one runtime
//   bun http/run.ts --servers=node              every server on one runtime
//   bun http/run.ts --check                     each request once, printed
//   bun http/run.ts --dry-run                   print the results, write nothing
//
// A run of every case on every server writes its results to results/http.json
// and README.md. A run of chosen cases or servers only prints them.
import {
	type HttpMeasured,
	type HttpResults,
	httpReadmeBlock,
	httpTable,
	machine,
	runtimeLabels,
	updateReadme,
	updateReadmeVersions,
	versions,
	writeResults,
} from "../report.ts";

const port = 3737;
const base = `http://127.0.0.1:${port}`;
// Servers by file name, in http/<runtime>/. `baseline` is each runtime's own
// server without a framework, the floor for the others. Elysia runs on Bun
// only, Fastify on Node only.
const runtimes = {
	bun: { command: process.execPath, servers: ["baseline", "rest-rpc", "elysia", "hono", "orpc"] },
	node: { command: "node", servers: ["baseline", "rest-rpc", "hono", "orpc", "fastify"] },
};
type Runtime = keyof typeof runtimes;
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
const dryRun = args.includes("--dry-run");
const filters = args.filter((arg) => !arg.startsWith("--"));
const duration = process.env.BENCH_DURATION ?? "10s";
const warmup = "2s";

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
	const child = Bun.spawn([runtimes[runtime].command, `${import.meta.dir}/${runtime}/${server}.ts`], {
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

const bombardier = (time: string, { method = "GET", path, body }: Request) => {
	const { success, stdout, stderr } = Bun.spawnSync([
		"bombardier", "-d", time, "-p", "r", "-o", "json", "-m", method,
		...(body ? ["-H", "content-type: application/json", "-b", body] : []),
		`${base}${path}`,
	]);
	if (!success) throw new Error(`bombardier failed: ${stderr.toString()}`);
	return JSON.parse(stdout.toString()).result;
};

// Requests per second by runtime, case and server.
const measured: Partial<Record<Runtime, HttpMeasured>> = {};
for (const { runtime, server } of targets) {
	const name = `${runtime}/${server}`;
	const results = (measured[runtime] ??= {});
	const child = await startServer(runtime, server);
	try {
		if (check) {
			for (const [caseName, { request }] of chosenCases) {
				const response = await fetch(`${base}${request.path}`, {
					method: request.method ?? "GET",
					headers: request.body ? { "content-type": "application/json" } : {},
					body: request.body,
				});
				console.log(`${name.padEnd(14)} ${caseName.padEnd(15)} ${response.status} ${response.headers.get("content-type")} ${await response.text()}`);
			}
			continue;
		}
		for (const [, { request }] of chosenCases) bombardier(warmup, request);
		for (const [caseName, { status = "2xx", request }] of chosenCases) {
			const result = bombardier(duration, request);
			const expected = result[`req${status}`];
			const total = ["1xx", "2xx", "3xx", "4xx", "5xx"].reduce((sum, bucket) => sum + result[`req${bucket}`], result.others);
			if (expected === 0 || expected !== total)
				throw new Error(`${name} / ${caseName}: ${total - expected} of ${total} responses are not ${status}`);
			const rps = Math.round(result.rps.mean);
			(results[caseName] ??= {})[server] = rps;
			console.log(`${name} / ${caseName}: ${rps.toLocaleString("en-US")} req/s`);
		}
	} finally {
		child.kill();
		await child.exited;
	}
}

if (!check) {
	const caseOrder = Object.keys(cases);
	const byRuntime = (Object.keys(measured) as Runtime[]).map(
		(runtime) => [runtimeLabels[runtime].label, runtimeLabels[runtime].baseline, measured[runtime]!] as const,
	);
	if (!complete) console.log(`\n${httpTable(caseOrder, byRuntime.map((entry) => [...entry]))}`);
	else {
		const runtimeVersions: Record<Runtime, string> = {
			bun: Bun.version,
			node: Bun.spawnSync(["node", "--version"]).stdout.toString().trim().replace(/^v/, ""),
		};
		const updated = new Date().toISOString();
		const results: HttpResults = {
			runtimes: Object.fromEntries(
				(Object.keys(measured) as Runtime[]).map((runtime) => [
					runtime,
					{ version: runtimeVersions[runtime], updated, machine: machine(), duration, results: measured[runtime]! },
				]),
			),
			versions: await versions(),
		};
		await writeResults("http", results);
		const block = httpReadmeBlock(caseOrder, results);
		console.log(`\n${block}\n`);
		await updateReadme("http", block);
		await updateReadmeVersions();
	}
}
