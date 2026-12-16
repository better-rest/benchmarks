// Bundles each framework's Bun server of the HTTP benchmark, minified for
// Bun, and writes its size, minified and gzipped, to results/bundle.json and
// to README.md as a table. Run with Bun.
import { gzipSync } from "node:zlib";
import { type BundleResults, bunVersion, names, publish, versions } from "../report.ts";

const results: BundleResults["results"] = [];
for (const framework of ["better-rest", "hono", "orpc", "elysia"]) {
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

await publish("bundle", {
	updated: new Date().toISOString(),
	bun: bunVersion(),
	versions: await versions(),
	results,
});
