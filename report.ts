// Shared by the benchmarks: writes their results to `results/*.json` with the
// tables they show, which the better-rest docs read, and the same tables to
// README.md as Markdown.
//
//   bun report.ts    rebuilds the tables and the README from results/*.json
import { cpus, platform, release } from "node:os";

const root = import.meta.dir;

/** The display names of the servers, in table order. */
export const names: Record<string, string> = {
	// Named by runtime in the HTTP table.
	baseline: "Baseline",
	"better-rest": "better-rest",
	elysia: "Elysia",
	hono: "Hono",
	orpc: "oRPC",
	fastify: "Fastify",
};

/** The machine a run is measured on. */
export const machine = () => ({
	cpu: cpus()[0]?.model.trim() ?? "unknown",
	cores: cpus().length,
	os: `${platform()} ${release()}`,
});
type Machine = ReturnType<typeof machine>;

const installed = async (name: string) =>
	(await Bun.file(`${root}/node_modules/${name}/package.json`).json()).version as string;

/**
 * The version of a `bun --revision`, such as `1.4.5+a7733435c`. A stable
 * release drops the commit. A canary keeps it, such as
 * `1.5.0-canary.1+be938fd23`, since only the commit tells its builds apart.
 */
export const parseBunRevision = (revision: string) => {
	const version = revision.trim();
	return version.includes("-") ? version : version.replace(/\+.*$/, "");
};

/** The running Bun's version. `Bun.version` leaves out that it is a canary. */
export const bunVersion = () => {
	const { success, stdout } = Bun.spawnSync([process.execPath, "--revision"]);
	if (!success) throw new Error("Could not read the version of Bun.");
	return parseBunRevision(stdout.toString());
};

/** The installed version of each package the benchmarks compare. */
export const versions = async () => ({
	"better-rest": await installed("@better-rest/server"),
	oRPC: await installed("@orpc/server"),
	Hono: await installed("hono"),
	"@hono/node-server": await installed("@hono/node-server"),
	Elysia: await installed("elysia"),
	"@elysia/node": await installed("@elysia/node"),
	Fastify: await installed("fastify"),
	TypeScript: await installed("typescript"),
});
type Versions = Awaited<ReturnType<typeof versions>>;

/** Describes where results were measured, such as "AMD Ryzen 7 5700X3D, linux 7.3.6". */
export const describeMachine = ({ cpu, os }: Machine) => `${cpu}, ${os}`;

/** A table cell: text, or inline code. */
export type Cell = string | { code: string };

/**
 * A table as results/*.json holds it for the docs and the README shows it:
 * a caption, then the table, every cell already formatted.
 */
export type Table = {
	caption: string;
	headers: Cell[];
	align: ("left" | "right")[];
	rows: Cell[][];
};

/** A table with the columns after the first `text` right-aligned, and numbers formatted. */
const table = (caption: string, headers: Cell[], rows: (Cell | number | undefined)[][], text = 1): Table => ({
	caption,
	headers,
	align: headers.map((_, i) => (i < text ? "left" : "right")),
	rows: rows.map((row) =>
		row.map((cell) => (typeof cell === "number" ? cell.toLocaleString("en-US") : (cell ?? ""))),
	),
});

const markdownCell = (cell: Cell) => (typeof cell === "string" ? cell : `\`${cell.code}\``);

/** Tables as Markdown, each under its caption. */
export const tablesMarkdown = (tables: Table[]) =>
	tables
		.flatMap(({ caption, headers, align, rows }) => [
			...(caption ? [caption] : []),
			[
				`| ${headers.map(markdownCell).join(" | ")} |`,
				`| ${align.map((side) => (side === "left" ? "---" : "---:")).join(" | ")} |`,
				...rows.map((row) => `| ${row.map(markdownCell).join(" | ")} |`),
			].join("\n"),
		])
		.join("\n\n");

/** Requests per second by case, then by server. */
export type HttpMeasured = Record<string, Record<string, number>>;

/** results/http.json: the latest complete run on each runtime. */
export type HttpResults = {
	runtimes: Partial<
		Record<
			"bun" | "node",
			{
				version: string;
				updated: string;
				machine: Machine;
				duration: string;
				/** Absent in runs from before there were rounds. */
				rounds?: number;
				/** The median of the rounds. */
				results: HttpMeasured;
			}
		>
	>;
	versions: Versions;
};

/** How each runtime and its baseline server are named in the HTTP table. */
export const runtimeLabels = {
	bun: { label: "Bun", baseline: "Bun" },
	node: { label: "Node", baseline: "node:http" },
};

/**
 * The HTTP results as a table: a row per server and runtime, sorted by the
 * mean of the cases, which comes first. The baseline row is named by runtime,
 * such as `node:http`. A server a runtime doesn't run, such as Fastify on Bun,
 * has no row. Cases are in the order they were measured.
 */
export const httpTable = (
	caption: string,
	byRuntime: [label: string, baseline: string, results: HttpMeasured][],
) => {
	const caseNames = [...new Set(byRuntime.flatMap(([, , results]) => Object.keys(results)))];
	return table(
		caption,
		["Framework", "Runtime", "Average", ...caseNames.map((name) => ({ code: name }))],
		byRuntime
			.flatMap(([label, baseline, results]) =>
				Object.keys(names).flatMap((server) => {
					const values = caseNames.map((name) => results[name]?.[server]);
					const measured = values.filter((value) => value !== undefined);
					if (!measured.length) return [];
					const average = Math.round(measured.reduce((sum, value) => sum + value, 0) / measured.length);
					const name = server === "baseline" ? baseline : names[server]!;
					return [{ average, row: [name, label, average, ...values] }];
				}),
			)
			.sort((a, b) => b.average - a.average)
			.map(({ row }) => row),
		2,
	);
};

/**
 * The HTTP results' table, captioned with the runtimes' versions and where
 * they were measured, once when every run shares the setup and otherwise for
 * each.
 */
export const httpTables = (results: HttpResults): Table[] => {
	const runs = (["bun", "node"] as const).flatMap((name) => {
		const run = results.runtimes[name];
		return run ? [{ ...runtimeLabels[name], ...run }] : [];
	});
	const setup = (run: (typeof runs)[number]) => `${run.rounds ? `median of ${run.rounds} rounds of ` : ""}${run.duration} per case, on ${describeMachine(run.machine)}`;
	const shared = runs.every((run) => setup(run) === setup(runs[0]!));
	const runtimeList = runs.map((run) => `${run.label} ${run.version}`).join(" and ");
	const caption = shared
		? `Requests per second, ${runtimeList}, ${setup(runs[0]!)}.`
		: `Requests per second. ${runs.map((run) => `${run.label} ${run.version}: ${setup(run)}.`).join(" ")}`;
	return [httpTable(caption, runs.map((run) => [run.label, run.baseline, run.results]))];
};

/** results/typecheck.json: each framework at each route count. */
export type TypecheckResults = {
	updated: string;
	machine: Machine;
	versions: Versions;
	results: {
		framework: string;
		routes: number;
		instantiationsPerRoute: number | null;
		/** `null` when the check timed out or failed. */
		checkSeconds: number | null;
		timedOut: boolean;
		errors: number;
	}[];
};

/** Check time and instantiations per route, a row per route count and a column per framework. */
export const typecheckTables = ({ machine, versions, results }: TypecheckResults): Table[] => {
	const frameworks = [...new Set(results.map((r) => r.framework))];
	const routeCounts = [...new Set(results.map((r) => r.routes))];
	const byRoutes = (caption: string, cell: (result: TypecheckResults["results"][number]) => Cell | number) =>
		table(
			caption,
			["Routes", ...frameworks],
			routeCounts.map((routes) => [
				routes,
				...frameworks.map((framework) => {
					const result = results.find((r) => r.routes === routes && r.framework === framework);
					return result && cell(result);
				}),
			]),
		);
	return [
		byRoutes(`Check time, TypeScript ${versions.TypeScript}, on ${describeMachine(machine)}:`, (r) =>
			r.checkSeconds === null ? (r.timedOut ? "timed out" : "–") : `${r.checkSeconds.toFixed(2)} s`,
		),
		byRoutes("Instantiations per route:", (r) => r.instantiationsPerRoute ?? "–"),
	];
};

/** results/bundle.json: each framework's Bun server, minified. */
export type BundleResults = {
	updated: string;
	bun: string;
	versions: Versions;
	results: { framework: string; minifiedBytes: number; gzippedBytes: number }[];
};

export const bundleTables = ({ bun, results }: BundleResults): Table[] => {
	const kB = (bytes: number) => `${(bytes / 1000).toFixed(1)} kB`;
	return [
		table(
			`Bun ${bun}:`,
			["Framework", "Minified", "Gzipped"],
			results.map((r) => [r.framework, kB(r.minifiedBytes), kB(r.gzippedBytes)]),
		),
	];
};

const tablesOf = {
	http: httpTables,
	typecheck: typecheckTables,
	bundle: bundleTables,
} as const;
type Results = { http: HttpResults; typecheck: TypecheckResults; bundle: BundleResults };

/**
 * Writes `results/<name>.json` with the tables it shows, and those tables to
 * README.md, with the versions table.
 */
export const publish = async <N extends keyof Results>(name: N, results: Results[N]) => {
	const tables = (tablesOf[name] as (results: Results[N]) => Table[])(results);
	await Bun.write(`${root}/results/${name}.json`, `${JSON.stringify({ ...results, tables }, null, "\t")}\n`);
	console.log(`Wrote results/${name}.json`);
	const markdown = tablesMarkdown(tables);
	console.log(`\n${markdown}\n`);
	await updateReadme(name, markdown);
	await updateReadmeVersions();
};

/**
 * Replaces the content between `<!-- results:<name> -->` and
 * `<!-- /results:<name> -->` in README.md.
 */
const updateReadme = async (name: string, content: string) => {
	const file = Bun.file(`${root}/README.md`);
	const readme = await file.text();
	const start = `<!-- results:${name} -->`;
	const end = `<!-- /results:${name} -->`;
	const from = readme.indexOf(start);
	const to = readme.indexOf(end);
	if (from === -1 || to < from) throw new Error(`README.md has no ${start} … ${end} block.`);
	await Bun.write(file, `${readme.slice(0, from + start.length)}\n\n${content}\n\n${readme.slice(to)}`);
	console.log(`Updated the ${name} results in README.md`);
};

// The packages of each framework in the versions table, the framework first.
const packages: [string, string[]][] = [
	["better-rest", ["@better-rest/server"]],
	["oRPC", ["@orpc/server"]],
	["Hono", ["hono", "@hono/node-server"]],
	["Elysia", ["elysia", "@elysia/eden", "@elysia/node"]],
	["Fastify", ["fastify"]],
	["ArkType", ["arktype"]],
	["TypeScript", ["typescript"]],
];

/** Updates the versions table in README.md from the installed packages. */
const updateReadmeVersions = async () => {
	const rows = await Promise.all(
		packages.map(async ([name, [main, ...helpers]]) => {
			const extra = await Promise.all(helpers.map(async (helper) => `\`${helper}\` ${await installed(helper)}`));
			return [name, `${await installed(main!)}${extra.length ? ` (${extra.join(", ")})` : ""}`];
		}),
	);
	await updateReadme("versions", tablesMarkdown([table("", ["Framework", "Version"], rows, 2)]));
};

// Run directly, rebuilds every written result's tables and README block.
if (import.meta.main) {
	for (const name of Object.keys(tablesOf) as (keyof Results)[]) {
		const file = Bun.file(`${root}/results/${name}.json`);
		if (!(await file.exists())) continue;
		const { tables: _, ...results } = await file.json();
		await publish(name, results);
	}
}
