# better-rest benchmarks

Compares [better-rest](https://github.com/better-rest/better-rest) with oRPC, Hono,
Elysia and Fastify: HTTP throughput on Bun and Node, and type-checking time as
the number of routes grows. Every framework is installed from npm at a pinned
version.

The benchmarks run on [Bun](https://bun.com). The HTTP servers run on both
Bun and Node.

```sh
bun install
bun run bench:http            # every case on every framework, on Bun and Node
bun run bench:typecheck       # 150, 600 and 3,000 routes
bun run bench:bundle          # size of each framework's HTTP server, bundled
bun run typecheck             # type-checks the benchmarks themselves
```

Results are from one machine and differ between machines. Compare frameworks
measured in the same run only.

## Results Files

Each benchmark writes its results to `results/`, with the machine and the
versions it measured, and updates its tables in this README and the versions
below:

- `results/http.json`: requests per second by runtime, case and framework.
- `results/typecheck.json`: instantiations per route and check time.
- `results/bundle.json`: bundle sizes in bytes.

Each file also holds the tables this README shows, under `tables`, each a
`caption`, `headers`, an `align` per column and `rows`, with every cell
formatted text or `{ "code": text }`. The better-rest docs render them as they
are. `bun report.ts` rebuilds the tables and this README from the results.

Only a complete run writes them: a run of chosen cases, route counts or
frameworks, or with `--check`, prints its tables and writes nothing.

## Versions

<!-- results:versions -->

| Framework | Version |
| --- | --- |
| better-rest | 0.9.2 |
| oRPC | 2.0.0-beta.54 |
| Hono | 4.13.23 (`@hono/standard-validator` 0.4.1, `@hono/node-server` 2.1.11) |
| Elysia | 2.0.0-rc.6 (`@elysia/eden` 2.0.0-rc.1) |
| Fastify | 5.12.8 (`@fastify/error` 4.3.0) |
| TypeScript | 7.0.2 |

<!-- /results:versions -->

## HTTP Throughput

`http/apps/` defines the better-rest, Hono and oRPC apps once. `http/bun/` and
`http/node/` serve them on each runtime with the framework's own adapter for
it, along with:

- **`baseline`:** the runtime's own server (Bun's routes, or `node:http`)
  doing each case's reading and writing with no framework and no validation,
  the floor for the frameworks' overhead.
- **Elysia** on Bun only: Elysia 2.0 has no Node adapter.
- **Fastify** on Node only.

`http/run.ts` runs every server on Bun, then on Node. Each server starts
once, warms up on each case for 2 seconds, and is then loaded with each case
in order by [bombardier](https://github.com/codesenberg/bombardier) for 10
seconds (set `BENCH_DURATION`). Requires `bombardier` and `node` on `PATH`.

- Arguments filter the cases: `bun run bench:http error json`.
- `--servers=` chooses servers by file name: `better-rest` on both runtimes,
  `node/better-rest` on one, and `node` every server on a runtime.
- `--check` sends each request once and prints the response.
- `--dry-run` prints the results without writing them.

| Case | Request |
| --- | --- |
| `hello` | `GET /`, a JSON object |
| `params + query` | `GET /id/1?name=bun`, a path param and a validated query, answered as plain text |
| `json body` | `POST /json`, echoes a validated JSON body |
| `error` | `GET /posts/1`, a thrown 404 error |

Every framework serves every case in its own style:

- **Routing.** On Bun, better-rest and the baseline are matched by Bun's own
  router; oRPC, Hono and Elysia match routes themselves. On Node, every
  framework matches routes itself.
- **Validation.** Every input a case reads goes through a schema. The schema
  is a Standard Schema that accepts any value, so the numbers measure each
  framework's validation plumbing rather than a schema library. Fastify runs
  it through its validator compiler.
- **Errors.** Every framework throws its own error: better-rest and oRPC their
  typed errors, Hono an `HTTPException`, Elysia `status(404, ...)` and
  Fastify an `@fastify/error` error.
- **oRPC** is served with its OpenAPI (REST) handler. It JSON-encodes a
  returned string, even with a `text/plain` header, so it answers plain text
  with a `Blob`, which it sends as a file.

<!-- results:http -->

Requests per second, Bun 1.4.5 and Node 26.13.1, 10s per case, on AMD Ryzen 7 5700X3D 8-Core Processor, linux 7.3.6-3-cachyos.

| Framework | Runtime | Average | `hello` | `params + query` | `json body` | `error` |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Bun | Bun | 123,787 | 136,517 | 125,264 | 102,275 | 131,092 |
| Elysia | Bun | 113,431 | 130,783 | 122,305 | 93,899 | 106,737 |
| better-rest | Bun | 99,691 | 124,682 | 107,222 | 81,700 | 85,158 |
| Hono | Bun | 91,174 | 123,491 | 96,285 | 71,983 | 72,938 |
| node:http | Node | 87,194 | 94,510 | 93,593 | 66,837 | 93,834 |
| Fastify | Node | 65,676 | 82,329 | 80,456 | 54,768 | 45,149 |
| better-rest | Node | 59,381 | 78,623 | 65,100 | 51,394 | 42,405 |
| Hono | Node | 47,942 | 82,730 | 47,912 | 43,635 | 17,492 |
| oRPC | Bun | 38,776 | 51,080 | 36,031 | 39,250 | 28,744 |
| oRPC | Node | 33,430 | 53,728 | 20,150 | 33,757 | 26,084 |

<!-- /results:http -->

Differences under about 5% are within run-to-run noise.

## Type-Checking

`typecheck/run.ts` generates a project per framework with blog post
resources of five routes each (list, get, create, update and remove), every
input a Standard Schema, and a typed client call for every route: better-rest's
client, oRPC's `RouterClient`, Hono's `hc` and Elysia's Eden `treaty`.
It runs `tsc --singleThreaded --extendedDiagnostics` on each and reports
instantiations per route and check time. Instantiations are the same in every
run; check time varies between runs and machines.

Each project has lines that must be type errors, so inference falling back to
`any` fails the check.

Hono and Elysia apps chain their routes, so their resources are grouped into
modules of ten, as a large app would be. Chaining every resource on one
Elysia app exceeds TypeScript's instantiation depth from about 120 resources.

<!-- results:typecheck -->

Check time, TypeScript 7.0.2, on AMD Ryzen 7 5700X3D 8-Core Processor, linux 7.3.6-3-cachyos:

| Routes | better-rest | oRPC | Hono | Elysia |
| --- | ---: | ---: | ---: | ---: |
| 150 | 0.11 s | 0.04 s | 0.25 s | 0.13 s |
| 600 | 0.44 s | 0.15 s | 0.94 s | 0.50 s |
| 3,000 | 2.29 s | 0.78 s | 14.95 s | 2.87 s |

Instantiations per route:

| Routes | better-rest | oRPC | Hono | Elysia |
| --- | ---: | ---: | ---: | ---: |
| 150 | 1,199 | 251 | 3,016 | 1,271 |
| 600 | 1,182 | 242 | 2,293 | 1,279 |
| 3,000 | 1,178 | 240 | 2,246 | 1,415 |

<!-- /results:typecheck -->

## Bundle Size

`http/bundle.ts` bundles each framework's Bun HTTP benchmark server with
`Bun.build`, minified for Bun.

<!-- results:bundle -->

Bun 1.4.5:

| Framework | Minified | Gzipped |
| --- | ---: | ---: |
| better-rest | 24.6 kB | 9.0 kB |
| Hono | 24.7 kB | 9.8 kB |
| oRPC | 51.6 kB | 16.8 kB |
| Elysia | 189.2 kB | 67.4 kB |

<!-- /results:bundle -->
