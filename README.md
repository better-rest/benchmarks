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
| better-rest | 0.9.0 |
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
  about the floor for the frameworks' overhead.
- **Fastify** on Node only.

`http/run.ts` runs every server on Bun and on Node in 5 rounds (set
`BENCH_ROUNDS`), and the results are the medians. In each round a server starts
once, warms up on each case for a second, and is then loaded with each case in
order by [bombardier](https://github.com/codesenberg/bombardier) for 2 seconds
(set `BENCH_DURATION`). Every other round runs the servers in reverse. On Linux,
the server has a CPU core to itself. Requires `bombardier` and `node` on `PATH`.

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

Requests per second, Bun 1.5.1-canary.1+eb0b80c9f and Node 26.15.0, median of 5 rounds of 2s per case, on AMD Ryzen 7 5700X3D 8-Core Processor, linux 7.3.9-1-cachyos.

| Framework | Runtime | Average | `plaintext` | `params + query` | `json` | `real world` |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Bun | Bun | 138,647 | 175,788 | 149,639 | 130,506 | 98,655 |
| Elysia | Bun | 127,788 | 168,997 | 137,481 | 121,868 | 82,805 |
| better-rest | Bun | 119,443 | 157,906 | 136,606 | 113,884 | 69,377 |
| Hono | Bun | 114,031 | 159,585 | 134,123 | 106,307 | 56,107 |
| node:http | Node | 79,950 | 106,835 | 94,235 | 68,768 | 49,961 |
| Fastify | Node | 71,970 | 96,888 | 90,963 | 59,296 | 40,732 |
| better-rest | Node | 71,500 | 97,114 | 89,569 | 59,925 | 39,390 |
| Elysia | Node | 63,451 | 92,456 | 76,674 | 55,911 | 28,763 |
| Hono | Node | 58,657 | 91,046 | 67,877 | 50,845 | 24,859 |
| oRPC | Bun | 46,341 | 57,887 | 46,842 | 49,654 | 30,981 |
| oRPC | Node | 24,481 | 22,178 | 19,786 | 33,897 | 22,063 |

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
| 150 | 0.10 s | 0.03 s | 0.18 s | 0.09 s |
| 600 | 0.33 s | 0.11 s | 0.70 s | 0.37 s |
| 3,000 | 1.67 s | 0.53 s | 11.16 s | 2.04 s |

Instantiations per route:

| Routes | better-rest | oRPC | Hono | Elysia |
| --- | ---: | ---: | ---: | ---: |
| 150 | 1,234 | 250 | 3,131 | 1,271 |
| 600 | 1,216 | 241 | 2,495 | 1,279 |
| 3,000 | 1,211 | 238 | 2,512 | 1,415 |

<!-- /results:typecheck -->

## Bundle Size

`http/bundle.ts` bundles each framework's Bun HTTP benchmark server with
`Bun.build`, minified for Bun. Elysia is built with
its AOT plugin. Sizes exclude the validation library.

<!-- results:bundle -->

Bun 1.5.1-canary.1+eb0b80c9f:

| Framework | Minified | Gzipped |
| --- | ---: | ---: |
| better-rest | 27.0 kB | 9.9 kB |
| Hono | 25.5 kB | 10.1 kB |
| oRPC | 51.8 kB | 17.1 kB |
| Elysia | 163.9 kB | 60.4 kB |

<!-- /results:bundle -->
