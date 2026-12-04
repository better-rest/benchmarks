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

// Validates a value with a schema whose validation is synchronous.
export const validate = <T>(schema: StandardSchemaV1<T, T>, value: unknown) => {
	const result = schema["~standard"].validate(value);
	if (result instanceof Promise || result.issues) throw new Error("Invalid");
	return result.value;
};

export type Post = { id: string; title: string; body: string };

export const port = Number(process.env.PORT ?? 3737);

// Serves a Fetch app, with its routes on Bun's router when it has them.
export const serve = (app: {
	fetch: (request: Request) => Response | Promise<Response>;
	routes?: Record<string, unknown>;
}) => Bun.serve({ ...app, port });

process.on("SIGTERM", () => process.exit());
