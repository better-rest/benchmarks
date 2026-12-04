import type { StandardSchemaV1 } from "@standard-schema/spec";

// Accepts any value, so validation measures each framework's plumbing rather
// than a schema library. The input is still read and passed to it whole.
export const passthrough = <T>(): StandardSchemaV1<T, T> => ({
	"~standard": {
		version: 1,
		vendor: "passthrough",
		validate: (value) => ({ value: value as T }),
	},
});

export type Post = { id: string; title: string; body: string };

export const port = Number(process.env.PORT ?? 3737);

process.on("SIGTERM", () => process.exit());
