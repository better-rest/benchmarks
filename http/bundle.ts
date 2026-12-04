// Bundles each framework's Bun server of the HTTP benchmark, minified for
// Bun, and writes its size, minified and gzipped, to results/bundle.json and
// to README.md as a Markdown table. Run with Bun.
import { gzipSync } from "node:zlib";
import { markdownTable, names, updateReadme, updateReadmeVersions, versions, writeResults } from "../report.ts";

const results: { framework: string; minifiedBytes: number; gzippedBytes: number }[] = [];
for (const framework of ["rest-rpc", "hono", "orpc", "elysia"]) {
	const result = await Bun.build({
		entrypoints: [new URL(`./bun/${framework}.ts`, import.meta.url).pathname],
		target: "bun",
		minify: true,
	});
	if (!result.success) throw new AggregateError(result.logs, `Failed to bundle ${framework}.`);
	const code = await result.outputs[0]!.arrayBuffer();
	results.push({
		framework: names[framework]!,
		minifiedBytes: code.byteLength,
		gzippedBytes: gzipSync(code, { level: 9 }).byteLength,
	});
}

await writeResults("bundle", {
	updated: new Date().toISOString(),
	bun: Bun.version,
	versions: await versions(),
	results,
});
const kB = (bytes: number) => `${(bytes / 1000).toFixed(1)} kB`;
const block = `Bun ${Bun.version}:\n\n${markdownTable(
	["Framework", "Minified", "Gzipped"],
	results.map((r) => [r.framework, kB(r.minifiedBytes), kB(r.gzippedBytes)]),
)}`;
console.log(`\n${block}\n`);
await updateReadme("bundle", block);
await updateReadmeVersions();
