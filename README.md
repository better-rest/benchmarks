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
| better-rest | 0.7.0 |
| oRPC | 2.0.0-beta.55 |
| Hono | 5.0.5 (`@hono/node-server` 2.1.13) |
| Elysia | 2.0.0-rc.9 (`@elysia/eden` 2.0.0-rc.2, `@elysia/node` 2.0.0-rc.2) |
| Fastify | 5.12.10 |
| ArkType | 3.0.11 |
| TypeScript | 7.1.2 |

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

- Arguments filter the cases: `bun run bench:http json real`.
- `--servers=` chooses servers by file name: `better-rest` on both runtimes,
  `node/better-rest` on one, and `node` every server on a runtime.
- `--check` sends each request once and prints the response.
- `--dry-run` prints the results without writing them.

| Case | Request |
| --- | --- |
| `plaintext` | `GET /` |
| `params + query` | `GET /id/1?name=bun`, plain text with a response header |
| `json` | `POST /json`, echoes a JSON body |
| `real world` | `PUT /orgs/acme/posts/42?version=3`, with auth middleware, validated params, query and body, and an async handler |

`real world` uses the validation each framework recommends: ArkType for
better-rest, oRPC and Hono, `t` for Elysia and JSON Schema for Fastify. The
other cases don't validate.

oRPC JSON-encodes strings whatever their content type, so it answers plain text
with a `Blob`.

Every server also registers 50 routes that are never requested, except the
`node:http` baseline, which has no router.

<!-- results:http -->

Requests per second, Bun 1.5.1-canary.1+17e422faa and Node 26.15.0, 10s per case, on AMD Ryzen 7 5700X3D 8-Core Processor, linux 7.3.9-1-cachyos.

| Framework | Runtime | Average | `plaintext` | `params + query` | `json` | `real world` |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Bun | Bun | 132,428 | 170,769 | 140,046 | 126,839 | 92,059 |
| Elysia | Bun | 124,599 | 162,754 | 141,352 | 118,200 | 76,089 |
| better-rest | Bun | 119,820 | 156,723 | 139,548 | 117,518 | 65,492 |
| Hono | Bun | 112,188 | 156,451 | 133,785 | 104,687 | 53,830 |
| node:http | Node | 78,341 | 103,441 | 92,570 | 68,727 | 48,624 |
| Fastify | Node | 71,233 | 94,923 | 89,835 | 59,036 | 41,136 |
| better-rest | Node | 67,982 | 91,649 | 84,534 | 59,056 | 36,689 |
| Elysia | Node | 62,174 | 90,836 | 74,783 | 53,359 | 29,716 |
| Hono | Node | 58,214 | 91,944 | 66,350 | 49,549 | 25,013 |
| oRPC | Bun | 46,269 | 58,584 | 46,289 | 49,560 | 30,644 |
| oRPC | Node | 24,359 | 22,718 | 19,898 | 33,229 | 21,590 |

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
Elysia app exceeds TypeScript's instantiation depth from about 90 resources (450 routes).

<!-- results:typecheck -->

Check time, TypeScript 7.1.2, on AMD Ryzen 7 5700X3D 8-Core Processor, linux 7.3.9-1-cachyos:

| Routes | better-rest | oRPC | Hono | Elysia |
| --- | ---: | ---: | ---: | ---: |
| 150 | 0.09 s | 0.03 s | 0.17 s | 0.10 s |
| 600 | 0.33 s | 0.11 s | 0.67 s | 0.37 s |
| 3,000 | 1.67 s | 0.53 s | 10.75 s | 2.04 s |

Instantiations per route:

| Routes | better-rest | oRPC | Hono | Elysia |
| --- | ---: | ---: | ---: | ---: |
| 150 | 1,240 | 250 | 3,180 | 1,272 |
| 600 | 1,222 | 241 | 2,439 | 1,279 |
| 3,000 | 1,218 | 238 | 2,415 | 1,415 |

<!-- /results:typecheck -->

## Bundle Size

`http/bundle.ts` bundles each framework's Bun HTTP benchmark server with
`Bun.build`, minified for Bun. Elysia is built with
its AOT plugin. Sizes exclude the validation library.

<!-- results:bundle -->

Bun 1.5.1-canary.1+17e422faa:

| Framework | Minified | Gzipped |
| --- | ---: | ---: |
| better-rest | 24.5 kB | 9.0 kB |
| Hono | 25.5 kB | 10.1 kB |
| oRPC | 51.8 kB | 17.1 kB |
| Elysia | 159.8 kB | 57.5 kB |

<!-- /results:bundle -->
