# prompt-bundler

Prompt templates that pull in partials with `@include(name)` and flatten into
one file. Dependency-free TypeScript, partials read from a single directory,
bundle written to stdout.

## Quick start

```sh
node --experimental-strip-types src/main.ts prompts/zone-explainer.md \
  --partials prompts/partials
```

Input, `prompts/zone-explainer.md`:

```md
You explain DNS changes to on-call engineers.

@include(zone-context)

## Task

@include(record-types)
Explain why the TTL change below matters.
```

`prompts/partials/zone-context.md`:

```md
Zone: staging.internal
Records under review: 14
```

`prompts/partials/record-types.md`:

```md
Record types in play: A, AAAA, CNAME, MX, TXT, SRV.
```

Output:

```md
You explain DNS changes to on-call engineers.

Zone: staging.internal
Records under review: 14

## Task

Record types in play: A, AAAA, CNAME, MX, TXT, SRV.
Explain why the TTL change below matters.
```

## How it works

Each `@include(name)` is replaced by `partials/<name>.md`, recursively. A
partial included twice is inlined twice; `--list` dedupes names for reporting.
The resolver refuses names that leave the partials directory, include cycles,
and nesting deeper than `--max-depth`.

## Options

| flag | default | purpose |
| --- | --- | --- |
| `--partials <dir>` | `partials` | directory holding partials |
| `--out <file>` | stdout | write the bundle to a file |
| `--max-depth <n>` | `8` | include nesting limit |
| `--list` | off | print inlined partial names |
| `--json` | off | report with text and byte size |
| `--check` | off | resolve only, exit 1 on failure |

## Exit codes

| code | meaning |
| --- | --- |
| `0` | bundle written, checked, or listed |
| `1` | resolution failed: missing partial, cycle, depth, unreadable entry |
| `2` | bad usage: unknown flag, missing entry, bad depth |

## Project layout

`src/bundle.ts` resolves includes, `src/cli.ts` parses flags and prints,
`src/main.ts` is the process entry, `tests/` holds the node:test suites.

## Limits

No front matter parsing, no variable substitution, no file watching. Partials
are plain Markdown; the `.md` suffix is added when a name has none.

## Development

```sh
npm test
node --experimental-strip-types src/main.ts --help
```

Source: https://github.com/derenifk/prompt-bundler
