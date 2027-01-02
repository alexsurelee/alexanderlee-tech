## Development

Use TypeScript for new code, configuration, scripts, and tests. Do not introduce
JavaScript files.

Use pnpm for dependency management and project commands. Use `pnpm install` to
install dependencies, `pnpm <script>` to run package scripts, and `pnpm exec <tool>`
for local binaries. Keep `pnpm-lock.yaml` updated when dependencies change; do not
introduce lockfiles from other package managers.

We practice true continuous integration: work directly on `main` and commit small
changes frequently. Do not create feature branches or use a pull request workflow.

Push straight to `main` after the required checks pass. By default, ask before
pushing unless the user has explicitly authorized pushing the current changes.
Use pragmatic judgment: small, low-risk documentation updates, formatting changes,
and tiny bug fixes may be pushed automatically. Keep this exception narrow; ask
before pushing broader changes, features, or changes with meaningful risk or
user-visible impact. Do not bundle changes requiring approval into an automatic
push. Continuous integration and permission to edit or commit do not otherwise
imply permission to push, and authorization for one push does not carry over to
subsequent pushes.

When starting the dev server, use background mode:

```
pnpm astro dev --background
```

Manage the background server with `pnpm astro dev stop`, `pnpm astro dev status`, and `pnpm astro dev logs`.

Run `pnpm typecheck` after code or configuration changes as part of the development
loop, and fix reported errors before considering the work complete. This checks
Astro components and TypeScript files, including the Storybook configuration.

When WebStorm IDE tools are available, inspect diagnostics for changed code and
configuration files before considering the work complete. For reported editor
errors, query the affected file's IDE diagnostics first instead of assuming the
issue is IDE-only. Use the JetBrains IDE tool's `get_file_problems` command with
`--filePath <project-relative-path>`. Keep `pnpm typecheck` as the project-wide
check; IDE diagnostics complement it. If IDE tools are unavailable, continue with
the CLI check and state that IDE diagnostics could not be verified.

After implementing and validating any fix or feature, explain its architecture
to the user. Describe the components involved, how they interact, and the key
design decisions, with detail proportional to the scope of the change. Include
how the implementation was validated and any material limitations or tradeoffs.

## Design principles

Follow *Tidy First?* (Kent Beck) when planning and implementing:

- Separate structural changes (renames, moves, extractions) from behaviour changes.
  Put them in separate commits, and never mix the two in one.
- Before changing behaviour, ask whether a small tidying would make the change
  easier. Tidy first when it pays off now; otherwise tidy after, later, or not at all.
- Keep tidyings small and limited to the code the task touches.

Follow *A Philosophy of Software Design* (John Ousterhout) and *Code That Fits in
Your Head* (Mark Seemann) for design and interfaces:

- Prefer deep modules: a small, simple interface that hides substantial
  implementation. Avoid shallow wrappers and pass-through layers.
- Hide design decisions inside one module. If a change to one decision means
  editing several files, the decision has leaked.
- Define errors and special cases out of existence where you can, rather than
  making every caller handle them.
- Consider at least two designs before settling on a significant interface.
- Keep each function small enough to hold in your head: about seven things going on
  at most. When it grows past that, split it so each level reads on its own.
- Keep queries free of side effects, and keep side effects at the edges around
  pure logic.
- Use comments for what the code cannot say: the reasons and the interface contract.

These are judgment calls, not quotas. When splitting a function would only create
shallow pieces, prefer the version that is easier to understand as a whole.

## Documentation

Full documentation: https://docs.astro.build

Consult these guides before working on related tasks:

- [Adding pages, dynamic routes, or middleware](https://docs.astro.build/en/guides/routing/)
- [Working with Astro components](https://docs.astro.build/en/basics/astro-components/)
- [Using React, Vue, Svelte, or other framework components](https://docs.astro.build/en/guides/framework-components/)
- [Adding or managing content](https://docs.astro.build/en/guides/content-collections/)
- [Adding styles or using Tailwind](https://docs.astro.build/en/guides/styling/)
- [Supporting multiple languages](https://docs.astro.build/en/guides/internationalization/)
