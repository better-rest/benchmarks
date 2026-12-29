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
| better-rest | 0.8.0 |
| oRPC | 2.0.0-beta.55 |
| Hono | 5.0.6 (`@hono/node-server` 2.1.13) |
| Elysia | 2.0.0-rc.13 (`@elysia/eden` 2.0.0-rc.2, `@elysia/node` 2.0.0-rc.2) |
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
| Bun | Bun | 133,106 | 168,768 | 137,711 | 129,312 | 96,634 |
| Elysia | Bun | 127,516 | 168,747 | 137,617 | 124,873 | 78,828 |
| better-rest | Bun | 115,974 | 153,624 | 132,643 | 112,934 | 64,695 |
| Hono | Bun | 112,561 | 157,602 | 130,888 | 107,153 | 54,600 |
| node:http | Node | 77,451 | 101,868 | 92,347 | 65,912 | 49,675 |
| Fastify | Node | 70,960 | 95,719 | 90,675 | 58,866 | 38,580 |
| better-rest | Node | 70,175 | 97,777 | 88,370 | 56,412 | 38,139 |
| Elysia | Node | 64,368 | 92,935 | 78,097 | 56,469 | 29,970 |
| Hono | Node | 56,906 | 90,029 | 64,765 | 48,482 | 24,349 |
| oRPC | Bun | 45,905 | 58,969 | 45,359 | 49,580 | 29,711 |
| oRPC | Node | 23,887 | 22,336 | 19,604 | 32,338 | 21,269 |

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
| 150 | 0.09 s | 0.03 s | 0.18 s | 0.09 s |
| 600 | 0.33 s | 0.11 s | 0.70 s | 0.36 s |
| 3,000 | 1.68 s | 0.53 s | 11.07 s | 2.05 s |

Instantiations per route:

| Routes | better-rest | oRPC | Hono | Elysia |
| --- | ---: | ---: | ---: | ---: |
| 150 | 1,275 | 250 | 3,131 | 1,271 |
| 600 | 1,257 | 241 | 2,495 | 1,279 |
| 3,000 | 1,251 | 238 | 2,512 | 1,415 |

<!-- /results:typecheck -->

## Bundle Size

`http/bundle.ts` bundles each framework's Bun HTTP benchmark server with
`Bun.build`, minified for Bun. Elysia is built with
its AOT plugin. Sizes exclude the validation library.

<!-- results:bundle -->

Bun 1.5.1-canary.1+17e422faa:

| Framework | Minified | Gzipped |
| --- | ---: | ---: |
| better-rest | 23.3 kB | 8.6 kB |
| Hono | 25.5 kB | 10.1 kB |
| oRPC | 51.8 kB | 17.1 kB |
| Elysia | 163.9 kB | 60.4 kB |

<!-- /results:bundle -->
