// Shared by the benchmarks: writes their results to `results/*.json`, which
// the rest-rpc docs read, and prints them as Markdown tables for the README.
import { cpus, platform, release } from "node:os";

const root = import.meta.dir;

/** The display names of the servers, in table order. */
export const names: Record<string, string> = {
	// Named by runtime in the HTTP table.
	baseline: "Baseline",
	"rest-rpc": "rest-rpc",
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

const installed = async (name: string) =>
	(await Bun.file(`${root}/node_modules/${name}/package.json`).json()).version as string;

/** The installed version of each package the benchmarks compare. */
export const versions = async () => ({
	"rest-rpc": await installed("@rest-rpc/server"),
	oRPC: await installed("@orpc/server"),
	Hono: await installed("hono"),
	"@hono/node-server": await installed("@hono/node-server"),
	Elysia: await installed("elysia"),
	Fastify: await installed("fastify"),
	TypeScript: await installed("typescript"),
});

/** Reads `results/<name>.json`, or `undefined` before the first full run. */
export const readResults = async <T>(name: string): Promise<T | undefined> => {
	const file = Bun.file(`${root}/results/${name}.json`);
	return (await file.exists()) ? file.json() : undefined;
};

/** Writes `results/<name>.json`. */
export const writeResults = async (name: string, results: unknown) => {
	await Bun.write(`${root}/results/${name}.json`, `${JSON.stringify(results, null, "\t")}\n`);
	console.log(`Wrote results/${name}.json`);
};

/** A Markdown table, with the columns after the first `text` right-aligned. */
export const markdownTable = (
	headers: string[],
	rows: (string | number | undefined)[][],
	text = 1,
) =>
	[
		`| ${headers.join(" | ")} |`,
		`| ${headers.map((_, i) => (i < text ? "---" : "---:")).join(" | ")} |`,
		...rows.map(
			(row) =>
				`| ${row.map((cell) => (typeof cell === "number" ? cell.toLocaleString("en-US") : (cell ?? ""))).join(" | ")} |`,
		),
	].join("\n");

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
				machine: ReturnType<typeof machine>;
				duration: string;
				results: HttpMeasured;
			}
		>
	>;
	versions: Awaited<ReturnType<typeof versions>>;
};

/** How each runtime and its baseline server are named in the HTTP table. */
export const runtimeLabels = {
	bun: { label: "Bun", baseline: "Bun" },
	node: { label: "Node", baseline: "node:http" },
};

/**
 * The HTTP results as a Markdown table: a row per server and runtime, sorted
 * by the mean of the cases, which comes first. The baseline row is named by
 * runtime, such as `node:http`. A server a runtime doesn't run, such as Elysia
 * on Node, has no row.
 */
export const httpTable = (
	caseOrder: string[],
	byRuntime: [label: string, baseline: string, results: HttpMeasured][],
) => {
	const caseNames = caseOrder.filter((name) => byRuntime.some(([, , results]) => results[name]));
	return markdownTable(
		["Framework", "Runtime", "Average", ...caseNames.map((name) => `\`${name}\``)],
		byRuntime
			.flatMap(([label, baseline, results]) =>
				Object.keys(names).flatMap((server) => {
					const values = caseNames.map((name) => results[name]?.[server]);
					const measured = values.filter((value) => value !== undefined);
					if (!measured.length) return [];
					const average = Math.round(measured.reduce((sum, value) => sum + value, 0) / measured.length);
					const name = server === "baseline" ? baseline : names[server];
					return [{ average, row: [name, label, average, ...values] }];
				}),
			)
			.sort((a, b) => b.average - a.average)
			.map(({ row }) => row),
		2,
	);
};

/**
 * The README's HTTP results: the runtimes' versions and where they were
 * measured, once when every run shares the setup and otherwise for each, then
 * the table.
 */
export const httpReadmeBlock = (caseOrder: string[], results: HttpResults) => {
	const runs = (["bun", "node"] as const).flatMap((name) => {
		const run = results.runtimes[name];
		return run ? [{ ...runtimeLabels[name], ...run }] : [];
	});
	const setup = (run: (typeof runs)[number]) => `${run.duration} per case, on ${describeMachine(run.machine)}`;
	const shared = runs.every((run) => setup(run) === setup(runs[0]!));
	const runtimeList = runs.map((run) => `${run.label} ${run.version}`).join(" and ");
	const description = shared
		? `Requests per second, ${runtimeList}, ${setup(runs[0]!)}.`
		: `Requests per second. ${runs.map((run) => `${run.label} ${run.version}: ${setup(run)}.`).join(" ")}`;
	return `${description}\n\n${httpTable(caseOrder, runs.map((run) => [run.label, run.baseline, run.results]))}`;
};

/**
 * Replaces the content between `<!-- results:<name> -->` and
 * `<!-- /results:<name> -->` in README.md.
 */
export const updateReadme = async (name: string, content: string) => {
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

/** Describes where results were measured, such as "AMD Ryzen 7 5700X3D, linux 7.3.6". */
export const describeMachine = ({ cpu, os }: ReturnType<typeof machine>) => `${cpu}, ${os}`;

// The packages of each framework in the versions table, the framework first.
const packages: [string, string[]][] = [
	["rest-rpc", ["@rest-rpc/server"]],
	["oRPC", ["@orpc/server"]],
	["Hono", ["hono", "@hono/standard-validator", "@hono/node-server"]],
	["Elysia", ["elysia", "@elysia/eden"]],
	["Fastify", ["fastify", "@fastify/error"]],
	["TypeScript", ["typescript"]],
];

/** Updates the versions table in README.md from the installed packages. */
export const updateReadmeVersions = async () => {
	const rows = await Promise.all(
		packages.map(async ([name, [main, ...helpers]]) => {
			const extra = await Promise.all(helpers.map(async (helper) => `\`${helper}\` ${await installed(helper)}`));
			return [name, `${await installed(main!)}${extra.length ? ` (${extra.join(", ")})` : ""}`];
		}),
	);
	await updateReadme("versions", markdownTable(["Framework", "Version"], rows, 2));
};
