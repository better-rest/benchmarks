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
| better-rest | 0.3.0 |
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
| Bun | Bun | 134,129 | 153,473 | 136,357 | 116,758 | 129,928 |
| Elysia | Bun | 127,685 | 147,986 | 133,851 | 111,847 | 117,055 |
| better-rest | Bun | 120,912 | 145,912 | 118,759 | 108,007 | 110,968 |
| Hono | Bun | 109,740 | 140,019 | 118,231 | 88,392 | 92,317 |
| node:http | Node | 82,031 | 96,752 | 93,085 | 69,867 | 68,419 |
| Fastify | Node | 69,226 | 88,918 | 86,594 | 54,129 | 47,261 |
| better-rest | Node | 64,567 | 86,609 | 66,579 | 51,736 | 53,343 |
| Elysia | Node | 64,401 | 83,703 | 71,668 | 50,439 | 51,793 |
| oRPC | Bun | 51,532 | 68,704 | 49,433 | 52,081 | 35,910 |
| Hono | Node | 47,490 | 83,579 | 47,101 | 42,210 | 17,068 |
| oRPC | Node | 33,499 | 53,940 | 19,977 | 33,605 | 26,472 |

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
| 600 | 0.46 s | 0.15 s | 1.03 s | 0.50 s |
| 3,000 | 2.39 s | 0.80 s | 15.46 s | 2.88 s |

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
| better-rest | 22.3 kB | 8.2 kB |
| Hono | 24.7 kB | 9.8 kB |
| oRPC | 51.7 kB | 16.7 kB |
| Elysia | 156.3 kB | 58.9 kB |

<!-- /results:bundle -->
