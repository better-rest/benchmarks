// Bundles each framework's server of the HTTP benchmark, minified for Bun, and
// prints its size, minified and gzipped. Run with Bun.
import { gzipSync } from "node:zlib";

for (const framework of ["rest", "elysia", "hono", "orpc"]) {
	const result = await Bun.build({
		entrypoints: [new URL(`./${framework}.ts`, import.meta.url).pathname],
		target: "bun",
		minify: true,
	});
	if (!result.success) throw new AggregateError(result.logs, `Failed to bundle ${framework}.`);
	const code = await result.outputs[0]!.arrayBuffer();
	const kB = (bytes: number) => `${(bytes / 1000).toFixed(1)} kB`;
	console.log(`${framework.padEnd(7)} ${kB(code.byteLength).padStart(9)} minified ${kB(gzipSync(code, { level: 9 }).byteLength).padStart(8)} gzipped`);
}
