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
| better-rest | 0.4.0 |
| oRPC | 2.0.0-beta.55 |
| Hono | 5.0.3 (`@hono/node-server` 2.1.13) |
| Elysia | 2.0.0-rc.9 (`@elysia/eden` 2.0.0-rc.2, `@elysia/node` 2.0.0-rc.2) |
| Fastify | 5.12.10 (`@fastify/error` 4.3.0) |
| TypeScript | 7.0.2 |

<!-- /results:versions -->

## HTTP Throughput

`http/apps/` defines the better-rest, Hono, Elysia and oRPC apps once. `http/bun/` and
`http/node/` serve them on each runtime with the framework's own adapter for
it, along with:

- **`baseline`:** the runtime's own server (Bun's routes, or `node:http`)
  doing each case's reading and writing with no framework and no validation,
  the floor for the frameworks' overhead.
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
  it through its validator compiler, and Hono through `defineHandler()`, new in
  Hono 5 and marked experimental.
- **Errors.** Every framework throws its own error: better-rest and oRPC their
  typed errors, Hono an `HTTPException`, Elysia `status(404, ...)` and
  Fastify an `@fastify/error` error. The baselines throw and catch an `Error`
  subclass.
- **oRPC** is served with its OpenAPI (REST) handler. It JSON-encodes a
  returned string, even with a `text/plain` header, so it answers plain text
  with a `Blob`, which it sends as a file.

<!-- results:http -->

Requests per second, Bun 1.5.0-canary.1+9604beadf and Node 26.15.0, 10s per case, on AMD Ryzen 7 5700X3D 8-Core Processor, linux 7.3.8-1-cachyos.

| Framework | Runtime | Average | `hello` | `params + query` | `json body` | `error` |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Bun | Bun | 133,681 | 152,721 | 137,185 | 117,255 | 127,561 |
| Elysia | Bun | 128,734 | 145,649 | 136,716 | 113,809 | 118,760 |
| better-rest | Bun | 126,028 | 144,477 | 131,923 | 114,063 | 113,650 |
| Hono | Bun | 110,039 | 140,407 | 120,235 | 88,957 | 90,556 |
| node:http | Node | 80,403 | 94,585 | 93,302 | 68,091 | 65,634 |
| Fastify | Node | 70,673 | 90,693 | 88,415 | 55,601 | 47,984 |
| better-rest | Node | 67,756 | 87,558 | 78,313 | 52,717 | 52,435 |
| Elysia | Node | 64,135 | 81,702 | 72,998 | 50,588 | 51,252 |
| oRPC | Bun | 51,257 | 68,066 | 48,352 | 51,155 | 37,455 |
| Hono | Node | 48,434 | 82,807 | 50,215 | 43,493 | 17,222 |
| oRPC | Node | 34,075 | 54,460 | 19,915 | 34,823 | 27,102 |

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

Check time, TypeScript 7.0.2, on AMD Ryzen 7 5700X3D 8-Core Processor, linux 7.3.8-1-cachyos:

| Routes | better-rest | oRPC | Hono | Elysia |
| --- | ---: | ---: | ---: | ---: |
| 150 | 0.12 s | 0.04 s | 0.27 s | 0.13 s |
| 600 | 0.45 s | 0.15 s | 1.02 s | 0.50 s |
| 3,000 | 2.35 s | 0.81 s | 15.74 s | 2.91 s |

Instantiations per route:

| Routes | better-rest | oRPC | Hono | Elysia |
| --- | ---: | ---: | ---: | ---: |
| 150 | 1,214 | 251 | 3,129 | 1,271 |
| 600 | 1,197 | 242 | 2,388 | 1,279 |
| 3,000 | 1,192 | 240 | 2,364 | 1,415 |

<!-- /results:typecheck -->

## Bundle Size

`http/bundle.ts` bundles each framework's Bun HTTP benchmark server with
`Bun.build`, minified for Bun.

<!-- results:bundle -->

Bun 1.5.0-canary.1+9604beadf:

| Framework | Minified | Gzipped |
| --- | ---: | ---: |
| better-rest | 22.4 kB | 8.2 kB |
| Hono | 24.7 kB | 9.8 kB |
| oRPC | 51.7 kB | 16.7 kB |
| Elysia | 156.3 kB | 58.9 kB |

<!-- /results:bundle -->
