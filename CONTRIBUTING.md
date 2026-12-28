# Contributing to thecli.ai

Thank you for helping. The site is one HTML file, `site/index.html`, with inline CSS and inline JavaScript and no framework. That file is joined from the sources in `src/page/` (one head file and the script in parts, in file-name order). Edit a source file, run `sh scripts/build.sh`, and commit the source along with the rebuilt `site/index.html` and `src/cli-server.js`.

A change is ready to merge when it follows the three sets of rules below.

## Safety rules

1. Everything stays inside the browser tab. The Linux machine, the Node box and Python are sandboxes where files and packages can be created, changed and deleted in the tab's memory. No command changes, installs or deletes anything on the visitor's device or on any other system.
2. On the main prompt the sample file tree stays fixed: `rm`, `mv`, `cp`, `chmod`, `chown`, `mkdir`, `touch`, `apt`, `brew`, `kill`, `shutdown` and output redirection (`>`) print the short message that points to `linux`, where they run for real.
   `npm install <name>` and `npx <package>` install into the Node box, an in-memory file system inside a sandboxed frame in the tab. `pip install <name>` loads a package into the Python box the same way. They install nothing on any device. At `/v1`, the classic terminal, `npm install` instead loads a pure JavaScript package into the isolated `js` worker.
3. An unknown command prints `cli: command not found: <name>` and sets `$?` to 127.
4. Input is limited to 500 characters. Fetched text is limited to 60,000 characters.
5. Escape all output before you print it. Use `x.print`, `x.node` with `textContent`, or `el(tag, cls, text)`. Never insert fetched HTML into the page. Never use `innerHTML` with outside data.
6. Every network request has a timeout, and a one-line message when a source does not answer. Use the `get()` helper; it does both.
7. Ask for a device permission only when the user runs the command that needs it.
8. Load nothing until the user runs the command that needs it. The page makes no outside request before the first command.
9. Use only data sources that answer browser requests with no key. Replace any source that fails that test.
10. Never put a key, token or password in the address bar, the share link, the history listing or the saved session. Pass text through `mask()` before you draw or keep it.
11. No login, no payment, no cookies, no tracking of people, no analytics on people. Store nothing on a server. History lives in the tab only. (Reads by AI agents on `/`, `/linux` and `/terms` are counted by the Mobian gateway; see `mobian()` in `src/worker.js`.)
12. Put no key, token or account id in the repository.
13. curl sends GET, HEAD and POST. Other methods print a one-line message that says so.

## The relay

`src/worker.js` is the site's one Worker. `curl` and `http` use it to reach addresses that a browser tab cannot read. Keep these properties:

1. It stores nothing and logs nothing. Observability stays off in `wrangler.toml`.
2. It accepts requests only from the terminal page (same origin).
3. It reaches public https addresses on port 443 by name. Address literals and private names are refused.
4. It is rate limited for each connection and for the whole site. The counter lives in memory for one minute and is never written to storage.
5. It reads at most 1 MB from a target and waits at most 12 seconds.

## The Node box

`site/node/` is the Node box. Keep these properties:

1. The box frame keeps `sandbox="allow-scripts"` and nothing more. It must never get `allow-same-origin`.
2. The page treats every message from the box as text and prints it with `textContent`.
3. The box loads only when a Node box command runs (`npm`, `npx`, `node`, `box`).
4. Outside script hosts are allowed only in the box's own Content-Security-Policy, never in the terminal page's.
5. When you rebuild `almostnode.js`, update `NOTICE.txt` with the versions and licenses.

## The Linux machine

`site/vm/` is the real Linux. Keep these properties:

1. Its frame keeps `sandbox="allow-scripts"` and nothing more.
2. Its Content-Security-Policy names no outside host. Web requests from the machine go to the terminal page as messages, and the page sends them through `/relay` with its limits. Keep it to GET, HEAD and POST.
3. The page treats everything from the machine as text and prints it with `textContent`.
4. It loads only when `linux`, `machine vm` or `vm` is run, or the `/linux` address is opened.
5. `linux full` and everything under `site/vm/full/` load only when `linux full` is run. What `linux save` keeps stays in the browser's own storage.
6. When you change a file in `site/vm/`, update `NOTICE.txt` with its version, license and source.

## Wording rules

1. Say what a thing is. Do not say what it is not. Example for ping: "Web requests to https://example.com/ timed from your browser."
2. Keep every message short and plain.
3. Name an outside service only in the muted source line under its result (`x.src('Name')`).

## Look

1. Use only the grays defined as CSS variables at the top of the file. No accent color, no green, no red, no gradients.
2. Draw every effect with text characters.
3. Check your change at 390 px and at 1440 px wide, in both themes. No element scrolls sideways.
4. Tap targets are at least 40 px high on a phone.

## How to send a change

1. Fork the repository and make a branch.
2. Edit the source in `src/page/` and run `sh scripts/build.sh`. Add your command with `C(...)` (see the README).
3. Run the page locally and try your command, a pipe into it, and a pipe out of it.
4. Regenerate `site/cli.md` by running the hidden `_md` command and pasting its output, or add your line by hand.
5. Open a pull request that says what the command does and which data source it uses.

## Command and package tests

Use Node 24. Run the following from the repository root.

```sh
npm ci --ignore-scripts
cd tests
npm ci --ignore-scripts
npx playwright install --only-shell chromium
npm test
```

If Chrome is already installed, you can skip the browser download and run `BROWSER_CHANNEL=chrome npm test`. Run `npm run unit` for the offline checks or `npm test -- --grep requests` for the requests regression.

Run `npm run audit` in `tests/` for just the command checks. The root install supplies RE2JS to the local Worker. The page itself still runs without an install.

The audit compares the command cases with the visible rows in `help`. Add a case to `tests/commands.spec.mjs` when you add a command. Check the output, status, and a failure or boundary case. For interactive views, exercise the controls and return to the prompt. External lookups and devices use synthetic inputs in `tests/command-fixtures.mjs`. The sandboxes run real Linux, Node and Python. The Node box can fetch its compiler. The regression suite also checks the local HTTP API and MCP and runs shell pipelines at both target widths in both themes.

Playwright starts the local Worker and opens a fresh terminal for every package. Each case checks the install exit status and uses the package in the same tab. The four declaration-only npm packages have their type declarations checked. The suite also interrupts a dependency download, retries in place and makes a real HTTPS request with `requests`.

The lists use the first 100 entries by downloads from [Top PyPI Packages](https://hugovk.dev/top-pypi-packages/) on December 1, 2026 and [npm-high-impact 1.14.0](https://github.com/wooorm/npm-high-impact/blob/1.14.0/lib/top-download.js). They stay fixed until reviewed. Installs use the versions a user gets from an unpinned command. The browser tests need network access and can take several minutes.

All 200 cases run. Playwright counts an expected failure as a successful test outcome. Use `npm run strict` to fail on every incompatible package. The regular run allows only the known error for the specified package and step in [packages.spec.mjs](tests/packages.spec.mjs). Timeouts, network errors and new failures still fail the run.

- The Python box lacks compatible wheels for `ruff`, `greenlet`, `psutil`, `watchfiles` and `grpcio`. This also affects `grpcio-status`.
- The Node box cannot run the native commands in `@esbuild/linux-x64` and `pnpm`. The runtime lacks the decompression APIs used by `undici`.
