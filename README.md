<img src="site/icon-512.png" width="96" height="96" alt="thecli logo">

# thecli.ai

A terminal in a browser tab. Runs a real Linux shell, Node with npm, Python with pip, and network tools such as dig, whois and curl. Client side, sandboxed, open source. Live at https://thecli.ai

One HTML page with a shell parser (pipes, `&&`, `;`, quotes, `$VAR`, `$(command)`) and over 160 built-in commands: network tools, developer tools, live data, device sensors and games. Works on a phone and on a desktop.

- **Sandboxed.** Linux, Node and Python each run in a frame with `sandbox="allow-scripts"`. Files and packages live in the tab's memory; `linux save` writes the full Linux to IndexedDB.
- **Free.** No login, no payment, no cookies and no tracking of people. AI agents on a list (`AGENT_TOKENS` in `src/worker.js`) that read `/`, `/linux` or `/terms` are served a machine-readable version of the page by the Mobian gateway, which counts those reads. It fails open to the site's own page.
- **Client side.** Every command runs in the tab. One Worker relays `curl` requests that browsers block (CORS).
- **Open source.** MIT license.

A blank terminal is at https://thecli.ai/x. The site includes a full Node box for `npm install`, `npx` and `node`. A link of the form `https://thecli.ai/?run=<command>` runs that command when the page loads if it only shows information, and stops it after one minute. A command that runs code, opens a machine, asks the device for something or saves a file is typed at the prompt and runs when the person presses Enter.

## How it is built

- `site/index.html` is the terminal page: one HTML file with inline CSS and inline JavaScript. No framework, no outside scripts, fonts or images.
- `src/page/` holds that page's sources (the head, then the script in parts). `sh scripts/build.sh` joins them into `site/index.html`.
- The page loads nothing from other sites until the user runs a command that needs it.
- `site/_headers` sets the Content-Security-Policy and the other security headers.
- `site/sw.js` and `site/manifest.webmanifest` give the offline copy. The page registers the offline cache when the user runs `install`.
- `src/worker.js` is one small Worker, the relay.
- `site/node/` holds the Node box: `box.html`, `engine.js` and the bundled runtime.
- `site/vm/` holds the Linux machine: the v86 emulator, a BIOS and a small Linux image.
- `site/py/` holds Python: Pyodide and the browser builds of numpy and pandas.

### Why there is a Worker

A browser tab can read another site only when that site allows it. `curl` and `http` are meant to reach any https address, including APIs that take a key in a header. The relay passes one request on and returns the answer.

- It stores nothing and logs nothing. A key passes through memory over TLS and is gone when the request ends.
- It counts requests for one minute, in memory only, to hold each connection to 30 a minute and the whole site to 900 a minute.
- It keeps a day's count, in UTC days: 3,000 requests and 300 MB for one connection, held in memory, and 40,000 requests and 20 GB for the whole site, held as two numbers in the Durable Object's storage. When the site reaches its day's ceiling the relay switches itself off until the next day. Setting the Worker variable `RELAY` to `off` switches it off by hand.
- Large downloads, up to 48 MB, are for installing software: Alpine packages, source from GitHub, Python and JavaScript packages. Every other host is held to 4 MB.
- A zone firewall rule blocks the relay for hosting and cloud networks and for Tor. Pages, `cli.md`, `llms.txt` and the sitemap stay open to every visitor and crawler.
- It accepts requests only from the terminal page, sends GET, HEAD and POST, reaches public https addresses on port 443, and is rate limited for each connection.
- A request that carries a key is sent straight from the browser first. The relay is used when the target refuses browser requests. `curl --direct` keeps a request in the browser. `curl --relay` sends it through the relay.
- Keys never go into the address bar, the share link, the history listing or the saved session. They are masked on screen.

The same Worker also sets the headers for the Node box files under `/node/`, the Linux machine files under `/vm/` and the Python files under `/py/` (see below). It adds no logic there.

The relay also carries web requests made inside the Linux machine. Every other command runs with no server.

## The Node box

The Node box is a real Node runtime in the tab.

- `npm install <name>` installs from the npm registry into an in-memory file system.
- `npx <package> <args>` installs the package when needed and runs its command.
- `node -e "<code>"`, `node -p "<expression>"` and `node <file>` run Node code.
- `box '<shell command>'` runs any shell command inside the box. `box reset` empties it.

How it is built, and why it is safe:

- The runtime is [almostnode](https://github.com/macaly/almostnode) (MIT), bundled into `site/node/almostnode.js`. `site/node/NOTICE.txt` lists the bundled packages, their licenses and the build command.
- The box runs in a frame with `sandbox="allow-scripts"`, so it has its own empty origin. Package code cannot read the terminal page, its history, typed API keys or any storage, and it cannot use the relay. The page and the box exchange text messages only, and the page prints them as text.
- Nothing is installed on the visitor's device. The box's files live in the tab's memory and are gone when it closes.
- The box loads only when one of its commands runs. The page still makes no outside request before the first command.
- The box's own Content-Security-Policy (set in `src/worker.js`) allows code evaluation and the esm.sh host, because the runtime fetches its code transformer (esbuild-wasm) from there. The terminal page's policy allows no outside script.
- Limits: one command runs for at most 120 seconds, and printed output is capped at 60,000 characters. Packages that need native binaries or raw network sockets do not run.

## Python

`python` runs real CPython 3.14 in the tab through [Pyodide](https://pyodide.org) (MPL-2.0). `python` alone opens a prompt, `python -c "<code>"` runs one line, `python <file>` runs a file from the terminal's file tree, and piped text runs as a script. `pip install <name>` installs a package in the Python box.

- It runs in a Worker inside a frame with `sandbox="allow-scripts"`, so it has its own empty origin and cannot read the terminal page. The page exchanges text messages with it and prints them with `textContent`.
- A run stops after 30 seconds or on Ctrl+C. Package installs have up to 120 seconds. Stopping ends the Worker, so the next run starts a fresh Python.
- The files are in `site/py/`, about 13 MB (about 5 MB over the wire), loaded only when `python` or `pip` is first used. `site/py/NOTICE.txt` lists each file, its license and where it comes from.
- Packages are installed into the tab's memory only. `pip install numpy` and `pip install pandas` load the browser builds kept in `site/py/` (about 8 MB, fetched only then). Other packages in the Pyodide lockfile, including `requests`, load from the matching Pyodide release on jsDelivr with the lockfile's integrity checks. For packages outside the lockfile, micropip looks for compatible wheels on PyPI. Native code needs a browser build.

Try the following at the main prompt. The Linux VM has its own separate networking limits.

```sh
pip install requests
python -c "import requests; print(requests.get('https://pypi.org/pypi/requests/json').status_code)"
```

## Machines

`machine linux`, `machine mac` and `machine windows` switch the terminal's look-alike profile: the prompt, the home folder, the system name and familiar command names (`dir`, `cls`, `type`, `Get-ChildItem`, `pbcopy`, `sw_vers`, `ifconfig`). `machine cli` returns to the default. `machine node` describes the Node box. Every command still runs in the browser tab.

### A real Linux: `linux`

`linux` (or `machine vm`) boots an actual 32-bit Linux (kernel 6.8, BusyBox, Lua) inside the tab and sends every line you type to its shell. https://thecli.ai/linux opens straight into it. `vm <command>` runs one line there from any machine, and its output works in pipes. `exit` returns to thecli. `vm reset` starts the machine fresh.

- It runs on the [v86](https://github.com/copy/v86) emulator (BSD-2-Clause) in a frame with `sandbox="allow-scripts"`, so it has its own empty origin and cannot read the terminal page. Its Content-Security-Policy allows no outside host.
- Internet: web requests only. A request made inside the machine (`wget -qO- http://example.com`) is handed to the terminal page, which sends it through the same rate-limited relay as `curl`: GET, HEAD and POST, public names only, up to 4 MB, upgraded to HTTPS on the way out. `wget` there takes `http://` and `https://` addresses, and `curl <address>` prints a page. ssh and other ports stay offline, and ping is answered inside the machine.
- Commands there are real: files can be created and deleted, but only inside the machine's memory. Nothing touches the visitor's device, and it is gone when the tab closes.
- While a program runs, each line you type is sent to it, so prompts and interpreters work (`read`, `lua`, `python3` after `apk add python3`). Ctrl+D ends input and Ctrl+C stops the program.
- It is a line mode over the machine's serial console. Programs that redraw the whole screen (vi, top) open in screen mode, below.
- The files are in `site/vm/`, about 13 MB, loaded only when the machine is first used. `site/vm/NOTICE.txt` lists each file, its license and where it comes from.

### The full Linux: `linux full`

`linux full` is opt-in and larger: Alpine Linux 3.21 (kernel 6.12) with 256 MB of memory and the `apk` package manager. `apk add python3`, `apk add git` and `apk add gcc` install real tools.

- It starts from a snapshot of an already booted machine (`site/vm/full/state.bin.zst`, about 24 MB), so it is ready in seconds. Its files (`site/vm/full/flat/`, about 40 MB in all) are fetched one at a time, only when the machine reads them.
- `linux save` keeps the whole machine, installs and files included, in this browser's own storage (IndexedDB, under the site's name). `linux full` opens the kept copy next time. `linux forget` deletes it. Nothing is sent to a server.
- Packages arrive through the same relay as other web requests, as plain `http://` addresses upgraded to HTTPS on the way out, up to 48 MB each. Programs that open their own HTTPS connections (`git clone https://...`, `pip install`) stay offline.
- `site/vm/full/NOTICE.txt` says how the image was built and lists the licenses.

### The 64-bit Linux: `linux 64`

`linux 64` turns on Alpine Linux for x86_64 as a machine in the terminal, the same way `linux` turns on the 32-bit one: the same prompt, and `exit` returns to thecli. It is experimental.

- The emulator is QEMU compiled to WebAssembly (the QEMU Wasm project). It needs shared memory, which a browser gives only to a cross-origin isolated page. `/linux64` is the terminal page served that way (`Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`), and `linux 64` typed anywhere else goes there. `ping` and `http` use a kind of request an isolated page may not send, so they stay on the standard page.
- The machine runs in a frame, `site/vm64/engine.js`, that speaks the same messages as the 32-bit machine's frame, so the terminal's Linux mode drives either one. The frame is same-origin, because a sandboxed frame is not given shared memory.
- A computer gets a machine with 1 GB of memory; the emulator reserves 2.3 GB for itself. A phone or tablet gets a small machine: 128 MB inside a 448 MB reservation (`qemu-small.wasm` is the same emulator with only that reservation changed). `linux 64 small` and `linux 64 full` pick one by hand.
- It loads about 120 MB and reaches a prompt in one to two minutes. Nothing in it is kept between visits.
- Two files are larger than one static asset may be (the emulator, 41 MB, and the root file system, 83 MB). They are stored in parts in `site/vm64/` and the Worker joins them (`vm64()` in `src/worker.js`).
- `python`, `pip`, `node`, `npm`, `npx` and `brandfacts` typed in Linux mode run in thecli when the machine has no program of that name, which is the case here.
- Internet: the network stack runs in the browser and asks for pages with `fetch`, so it reaches sites that answer a browser page (the npm registry, for example). The Alpine package servers do not, so `apk add` does not work there yet.
- `/linux64?classic=1` is the earlier stand-alone page, with its own screen.

### Saving

`linux save` keeps the machine that is on, small or full, in the browser's own storage; `linux save <name>` keeps a named copy. `linux saves` lists them, `linux load <name>` opens one and `linux forget [name]` deletes one. `linux` and `linux full` open the copy named `main` when there is one. `linux autosave on` saves when you type `exit` or `linux off`. If saving fails, Linux stays open. Free some browser storage or wait for running commands to finish, then retry `linux save`. Nothing is sent to a server.

### The big machine

`linux big` is the full Linux with 512 MB of memory, for a desktop. It starts from its own snapshot (`site/vm/full/state512.bin.zst`).

### Git and HTTPS addresses

Web requests leave the machine as plain HTTP and the relay upgrades them to HTTPS, so the machine's own HTTPS connections stay offline. The full Linux is set up so the common tools work anyway: `wget` and `curl` take `https://` addresses, and `/etc/gitconfig` rewrites `https://` to `http://`, so `git clone https://github.com/...` works after `apk add git`. Request bodies travel as bytes. `pip install` inside Linux stays offline; use `apk add py3-<name>`, or the `pip` of the Python box.

### Colour

Programs' colour codes are drawn in the page's grays by default: bold is bright, dim is muted. `colour on` shows the real colours and tells programs the screen takes them; `colour off` goes back.

### One file, any sandbox

`xcp <place>:<file> <place>:[file]` copies a file between `linux`, `python` (the Python box), `node` (the Node box) and `cli` (the sample files, as a source). `copyto python data.csv` and `copyfrom python out.txt` are the short forms from and to Linux. While Linux is on, `python script.py` copies the script from Linux into the Python box and runs it there.

### Tabs and background jobs

`tab new` opens a second shell in the same Linux, with its own folder, variables and screen of output; `tab 1`, `tab 2` and `tab 3` switch, and `exit` closes an extra tab. Each tab is a real shell on its own serial port of the machine. A command still running when you leave a tab keeps running there, and its tab is marked with a star. A command ended with `&` runs in the background and its output is shown when it arrives. Ctrl+Z pauses the running program; `fg`, `bg` and `jobs` work as usual. A command typed at the prompt runs until it ends or is stopped with Ctrl+C.

### Files in and out

`upload` opens the device's file picker and puts the chosen files into the current Linux folder. On a desktop, dropping a file on the terminal does the same. `download <file>` saves a file from Linux to the device. A file never leaves the tab: in the full Linux it is written straight into the machine's files, and in the small Linux it travels over the machine's console as base64 text in small parts. Sizes: 10 MB in the full Linux, 2 MB in the small one.

### Suggestions and completion

Light text after the cursor is a suggestion: the rest of a line typed before, or the completion of the word being typed. Swipe right on a phone, or press Tab or the right arrow at the end of the line, to take it. Tab with several matches lists them. While Linux is on, the names come from the machine itself: its real commands and files, asked for with one short hidden command while the machine is idle. Lines that hold a key or token are never suggested.

### Screen mode

`vi`, `nano`, `top`, `less` and `man` open on a full screen in either machine. The page draws the screen from the cursor and erase codes the program sends, and a row of buttons gives Esc, Tab, Ctrl and the arrow keys on a phone.

To add a look-alike machine, add one entry to the `MACH` map in `src/page/59-machine.js`: a label, a `uname` line and an `alias` map from that system's command names to built-in commands.

## Commands

The same list is served at https://thecli.ai/cli.md and printed by `help`.


### start

- `home` - Back to the start screen.
- `try [weather|flight|medicine|stock|qr|games] [words]` - Six things to try, with no commands to learn.
- `help [command]` - List every command.
- `man <command>` - Explain one command.
- `about` - What this site is.
- `source` - Repository link and license.
- `theme [dark|light]` - Switch between dark and light.
- `clear` - Clear the screen.
- `v2` - About the Node box, and the classic terminal at /v1.
- `terms` - The terms of use.

### shell

- `echo <text>` - Print text.
- `printf <format> [values]` - Print formatted text.
- `date [-u] [+format]` - Show the date and time.
- `cal [month] [year]` - Show a month calendar.
- `uptime` - Time since this tab opened.
- `whoami` - Your user name here.
- `id` - User and group ids.
- `hostname` - This terminal's name.
- `uname [-a]` - System name.
- `pwd` - Current folder.
- `env` - List variables.
- `export NAME=value` - Set a variable for this tab.
- `unset <NAME>` - Remove a variable.
- `alias [name=command]` - Name a shortcut for this tab.
- `unalias <name>` - Remove a shortcut.
- `history` - Commands typed in this tab.
- `which <command>` - Where a command lives.
- `type <name>` - What a name means.
- `true` - Succeed.
- `false` - Fail.
- `sleep <seconds>` - Wait some seconds.
- `seq [first] [step] <last>` - Print a run of numbers.
- `yes [text]` - Repeat a word, 100 lines.
- `time <command>` - Time a command.

### files

- `ls [-la] [path]` - List a folder.
- `cd [folder]` - Change folder.
- `cat <file>` - Print a file.
- `less <file>` - Read a file from the top.
- `find [path] -name <pattern>` - Search for files by name.
- `tree [folder]` - Draw a folder as a tree.
- `stat <file>` - Details for one file.
- `file <name>` - Guess a file type.
- `du [-sh] [folder]` - Size of a folder.
- `df` - Storage summary.
- `upload` - Put a file from this device into Linux.
- `download <file>` - Save a file from Linux to this device.
- `xcp <linux|python|node|cli>:<file> <linux|python|node>:[file]` - Copy a file between Linux, the Python box and the Node box.
- `copyto <python|node> <file>` - Copy a Linux file into the Python box or the Node box.
- `copyfrom <python|node> <file>` - Copy a file from the Python box or the Node box into Linux.

### text filters

- `grep [-i -v -n -c -o] [-m N] <pattern> [file]  (or after a pipe)` - Keep lines that match.
- `head [-n N] [file]` - First lines.
- `tail [-n N] [file]` - Last lines.
- `wc [-l -w -c -m] [file]` - Count lines, words, bytes or characters.
- `sort [-r -n -u -k N] [file]` - Sort lines.
- `uniq [-c -d -u] [file]` - Drop repeated neighbor lines.
- `cut -d <sep> -f <list>  or  cut -c <list>` - Pick columns or characters.
- `text | tr <from> <to>   or   tr -d <chars>` - Swap or delete characters.
- `sed 's/old/new/g' [file]` - Substitute text: s/old/new/.
- `awk [-F sep] '{print $1, $2}' [file]` - Print chosen fields.
- `text | rev` - Reverse each line.
- `text | tac` - Print lines last to first.
- `text | nl` - Number the lines.
- `fold [-w N] [file]` - Wrap lines at a width.
- `column -t [-s sep] [file]` - Line up columns.
- `text | tee` - Pass text through to the screen.

### data tools

- `json | jq '.path[0].name'` - Read JSON: paths, keys, length, map.
- `base64 [-d] <text>` - Encode or decode base64.
- `md5sum <text or file>` - MD5 hash of text.
- `sha1sum <text or file>` - SHA1 hash of text.
- `sha256sum <text or file>` - SHA256 hash of text.
- `xxd <text or file>` - Show bytes in hex.
- `calc <expression>` - Calculate. Example: calc 2^32 / 7
- `expr 6 * 7` - Evaluate a simple expression.
- `factor <number>` - Prime factors of a number.
- `urlencode <text>` - Encode text for a URL.
- `urldecode <text>` - Decode URL text.
- `uuidgen` - A random UUID.
- `convert <amount> <from> <to>` - Convert units. Example: convert 5 mi km

### network

- `dig <name> [type] [+short]` - DNS records for a name.
- `nslookup <name> [type]` - Look up a name.
- `host <name>` - Addresses and mail servers for a name.
- `whois <domain or address>` - Registration data for a domain or address.
- `ip <address>` - Owner, range and country of an address.
- `curl [-I] [-A "user agent"] [-H "name: value"] [-d data] <https address>` - Request an https address. Headers and API keys work.
- `ping [-c count] <host>` - Time web requests to a host.
- `traceroute` - What traceroute does.
- `ssh` - What ssh does.

### your connection

- `http <https address>` - Timing breakdown for one request.
- `myip` - Your address, country and connection details.
- `speedtest` - Latency, jitter, download and upload speed.
- `net` - Connection type and online state, live.

### any domain

- `scan <domain>` - One report: DNS, registration, name servers, mail.
- `mail <domain>` - Read SPF and DMARC in plain words.
- `propagation <domain> [type]` - Ask three DNS services and compare.
- `watch <seconds> <command>` - Run a command again on a timer and mark changes.

### device and sensors

- `camera [snap] [back]` - Live video as text. "camera snap" freezes one frame.
- `ascii [--width N]` - Pick a photo and print it as text.
- `mic` - A live sound level meter.
- `tuner` - Show the nearest musical note.
- `tilt` - A live view of device angle.
- `level` - A bubble level.
- `whereami` - Your coordinates and nearest city.
- `battery` - Battery level and charging state.
- `screen` - Screen size and pixel density.
- `mem` - Memory the browser reports.
- `cpu` - Processor cores and a quick speed score.
- `say <text>` - Speak text aloud.
- `morse <text>` - Play text as Morse code and print it.
- `beep` - One short tone.
- `play <notes>` - Play notes. Example: play c e g c5

### live data

- `weather <city>` - Weather now and for three days.
- `fx <amount> <from> <to>` - Convert currency with the rate date.
- `iss` - Where the space station is now.
- `quakes` - Earthquakes above 4.5 in the last day.
- `moon` - Moon phase now, computed here.
- `sun <city>` - Sunrise and sunset for a city.
- `wiki <term>` - A three-sentence summary and the link.
- `define <word>` - Meanings and an example.
- `news` - Top developer news stories.
- `repo <owner/name>` - Stars, issues and last commit of a repository.
- `pkg <name>` - Latest version, downloads and license of a package.
- `tldr <command>` - Short examples for a real terminal command.

### developer tools

- `js [expression]` - A JavaScript prompt in an isolated worker.
- `jwt <token>` - Decode a token and explain its expiry.
- `cron "<minute hour day month weekday>"` - Explain a cron expression and list the next runs.
- `epoch [timestamp or date]` - Convert between a timestamp and a date.
- `regex "<pattern>" "<text>"` - Show each match and group.
- `diff [file1 file2]` - Compare two texts line by line.
- `text | json [--from json|yaml|csv]` - Format and check JSON. Converts YAML and CSV.
- `text | yaml yml [--from json|yaml|csv]` - Convert JSON or CSV to YAML, or check YAML.
- `text | csv [--from json|yaml|csv]` - Convert JSON or YAML rows to CSV, or check CSV.
- `password [--length N] [--words N]` - A random password or passphrase.
- `qr [--save] <text>` - Draw a scannable code. "qr --save" makes an image.
- `command | copy` - Put piped output on the clipboard.
- `python [-c "<code>"] [file]` - Real Python, in a sandboxed box in this tab.
- `pip install <name> [name ...]` - Install a Python package in this tab.

### time

- `timer <5m | 90s | 1:30> [label]` - A countdown with a tone at the end.
- `stopwatch` - A running stopwatch with laps.
- `countdown <date>` - Count down to a date.
- `world` - Live clocks in several cities.

### npm commands

- `npx <package> <args>` - Run a built-in npm command.
- `brandfacts <brand or domain>` - Look up a brand, its products, or search the Brand Facts registry.
- `npm install <name>` - Load a pure JavaScript package into this tab for the js prompt.

### travel

- `flight <airline and number>  or  flight <from> to <to> [date]   examples: flight UA1, flight ASE to MIA 1/15/27` - A flight by number, or the flights between two airports.
- `holidays <country code> [year]   example: holidays JP` - Public holidays in a country.
- `advisory [country]   example: advisory Japan` - US travel advisory for a country.
- `alerts <US state code>   example: alerts CA` - Active weather alerts for a US state.

### markets

- `stock <symbol or company>   example: stock AAPL` - Price and day range for a stock symbol.
- `crypto <coin>   example: crypto bitcoin` - Price and one-day change of a coin.

### health and science

- `medicine <name>   example: medicine advil` - What a medicine is for, and its warnings, from the official label.
- `recalls <product or company>   example: recalls spinach` - Recent US drug and food recalls that match a word.
- `trials <condition or treatment>   example: trials EGFR lung cancer` - Clinical trials for a condition or treatment.
- `pubmed <words>   example: pubmed osimertinib resistance` - Medical research papers for a search.
- `arxiv <words>   example: arxiv protein folding` - Recent research preprints for a search.
- `papers <words>   example: papers attention is all you need` - Research papers in any field, with citation counts.

### posts

- `x <post link or @name>   example: x @jack` - Read a post or a profile on X.

### cards

- `rip   rip binder   rip card <id>   rip odds   rip key [key]` - Open a pack of five collectible cards.

### node box

- `box <command>   example: box 'ls /node_modules | head'` - Run a shell command inside the Node box.

### system views

- `machine [cli|linux|mac|windows|vm|node]` - Switch the terminal between machine profiles.
- `colour [on|off]` - Show the colours programs print in Linux, or keep the grays.
- `vm <command>   example: vm 'uname -a; ls /'` - Run a command in the real Linux machine.
- `linux [full|big|64|save|saves|load|forget|autosave|off|command]` - Turn on a real Linux in this tab. exit turns it off.
- `tab [new|1|2|3|close]` - Open or switch a Linux tab. Each tab is its own shell.
- `ps` - What runs in this tab.
- `top` - Live tab statistics.
- `neofetch` - A summary of this browser and device.

### screen effects

- `matrix` - Falling characters.
- `sl` - A train crosses the screen.
- `life` - The game of life.
- `figlet <text>` - Large letters.
- `cowsay <text>` - A cow says your text.
- `fortune` - A short saying.
- `hack` - A harmless fake scan, labeled as a demo.

### games

- `2048` - Slide and merge tiles to reach 2048.
- `snake` - Eat, grow, avoid the walls.
- `tetris` - Stack falling blocks into full rows.
- `mines` - Clear the field, avoid the mines.
- `guess` - Find the five-letter word in six tries.
- `games` - List the games.
- `scores` - Best scores in this tab.

### sharing

- `share` - Share a link that replays the last command.
- `shot` - Make an image of the last output.
- `save` - Download this session as a text file.
- `install` - Add this site to your home screen.

### surprises

- `vim` - To leave vim: press Esc, type :q! and press Enter.
- `exit` - Prints a goodbye line and clears the screen.
- `sudo <anything>` - Prints "Permission denied. For a real shell, type linux."
- `make me a sandwich`, `sudo make me a sandwich` - The two classic answers.
- `help` three times in a row - Prints the hidden list.

### names that point to linux

These print "These sample files stay fixed. Type linux for a real shell where this runs.":

`rm mv cp chmod chown chgrp mkdir rmdir touch ln dd mkfs fdisk mount umount apt apt-get dpkg yum dnf pacman brew snap yarn pnpm gem cargo go kill killall pkill shutdown reboot halt poweroff su useradd userdel usermod crontab systemctl service iptables wget tar unzip zip gzip truncate shred` and output redirection (`>`).

## Run it locally

No install is needed for the page itself.

```sh
git clone https://github.com/3decisionsai/thecli thecli
cd thecli/site
python3 -m http.server 8080
# open http://localhost:8080
```

To run the page together with the relay Worker:

```sh
npm ci --ignore-scripts
npx wrangler@4 dev
```

`myip` and the relay need the Cloudflare edge, so they answer on the deployed site and under `wrangler dev`.

## Deploy

The site deploys from the `main` branch with the workflow in `.github/workflows/deploy.yml`. It runs `wrangler deploy --env production`, which publishes the page and the Worker to thecli.ai.

To deploy your own copy:

1. Create a Cloudflare API token that can edit Workers.
2. Add two repository secrets on GitHub: `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`.
3. Change the domain in `wrangler.toml` under `[env.production]`.
4. Push to `main`.

From your own computer:

```sh
export CLOUDFLARE_API_TOKEN=...   # keep it in your shell, never in a file in the repository
export CLOUDFLARE_ACCOUNT_ID=...
npm ci --ignore-scripts
npx wrangler@4 deploy --env preview      # a preview address
npx wrangler@4 deploy --env production   # the live site
```

No key, token or account id belongs in the repository.

## Add a command

Open the source file for the group in `src/page/`, add one `C(...)` call near commands of the same group:

```js
C('shout', 'text filters', 'Print text in capitals.', (a, x) => {
  const t = a.length ? a.join(' ') : x.stdin;
  if (!t) return x.err('usage: shout <text>');
  x.print(t.toUpperCase());
}, { u: 'shout <text>' });
```

- `C(names, group, description, handler, { u: usage })` registers the command. `names` can hold aliases separated by spaces.
- `a` is the list of arguments. `x` is the command context.
- `x.stdin` holds piped input, or `null`.
- `x.print(text)` prints. `x.head(text)` prints a heading. `x.mute(text)` prints muted text. `x.err(text)` prints an error and sets `$?` to 1.
- `x.src('Name')` prints the muted source line. Name an outside service only there.
- `await get(url, x)` fetches JSON with a timeout and the size limit. `get(url, x, { type: 'text' })` fetches text.
- `live(x, { onKey, onSwipe, onStop })` makes a live view with a stop button. Call `L.set(text)` to draw and `await L.done` to wait.
- `await x.read('prompt > ')` reads one line from the user.
- Return a number to set the exit status.

### Built-in npm commands

`npx <package>` runs the package in the Node box. A built-in command can stand in for a package and answer at once: `npx brandfacts <brand or domain>` (second name `bfp`) is the first one. To add another, write its command with `C(...)` and add one line to the `PKGS` map: `{ packagename: 'commandname' }`. `npx name`, `npx -y name`, `npx name@version` and plain `name` then all run it. Any other package prints the list of built-in npm commands.

Then add the command to `site/cli.md`. Read `CONTRIBUTING.md` for the safety rules and the wording rules.

## Data sources

Each result that uses an outside source names it in a muted line under the result. All sources answer browser requests with no key: Cloudflare DNS, Google Public DNS and DNS.SB (DNS over HTTPS), rdap.org (registry data), Cloudflare speed test servers, Open-Meteo, Frankfurter, wheretheiss.at, USGS, Wikipedia, Free Dictionary API, Hacker News through Algolia, GitHub API, npm, PyPI, crates.io, tldr-pages, BigDataCloud, the Brand Facts registry (thebrandfacts.ai), esm.sh (npm packages), the npm registry, adsbdb (flight routes), adsb.lol (aircraft positions), airport-data.com (airports), Nager.Date (holidays), the US Department of State (travel advisories), the US National Weather Service (alerts), Yahoo Finance (stock quotes), CoinGecko (coin prices), openFDA (drug labels and recalls), ClinicalTrials.gov, PubMed, arXiv, OpenAlex and FxTwitter (posts on X). Sources that turn browsers away are asked through the relay. The `flight` command lists the flights on a route from the route files in `site/routes/`, which `scripts/routes.py` builds from the adsb.lol route list (https://vrs-standing-data.adsb.lol/, ODbL 1.0) and the airline names in vradarserver/standing-data (CC0). `scripts/times.py` adds the time each flight last took off and landed, read from one day of the adsb.lol history (https://github.com/adsblol/globe_history_2026, ODbL 1.0). The `rip` command opens packs at Agent Rip (https://agentrip.ai). The collector key it returns is the visitor's own: it is held in the tab's memory, sent only in the `X-Rip-Key` header, never stored and never put in an address, and a line that holds one is refused by `/api/run`, `/mcp` and share links.

## Terms

The hosted site's terms of use are at https://thecli.ai/terms and in `site/terms.html`. The `terms` command prints a short form.

## License

MIT. See `LICENSE`.

## Link previews

A link that carries a command, such as `https://thecli.ai/?run=company+nike`, previews with the command as its title and a picture of the terminal showing the command's answer. The picture is `/og/run.png?c=<command>`: it takes the commands `/api/run` takes, under the same limits, and is kept for ten minutes. Opening the link fills in the command; a link that would run code waits for a tap.

## Finance

`finance` lists these. `indices` shows world stock indices; `movers` the day's gainers, losers and most active; `chart apple 5y` a price history drawn in the terminal; `dividends coca cola` payments, yield and splits; `company nvidia` a company at a glance (what it is, where, share price, market value, revenue, profit); `financials microsoft` five fiscal years side by side; `rates` the Fed, Treasury yields and mortgage rates; `currencies` and `commodities` the day's prices; `econ japan` a country's economy in numbers.

Each also answers to the code a Bloomberg terminal uses: `wei`, `mov`, `gp`, `dvd`, `des`, `fa`, `btmm`, `fxc`, `glco`, `ecst`. Sources: Yahoo Finance for prices, the SEC for company figures, the New York Fed, US Treasury and Freddie Mac for rates, the World Bank for economies.

## Sports, maps, music and more

- Sports: a team's name alone (`knicks`, `red sox`) or `team knicks` gives its record, place, last games, next games and table. `nba`, `nfl`, `mlb` and `nhl` give scores and standings.
- Maps: `directions soho nyc to jfk airport` (drive distance, time and turns), `distance nyc to cabo`, `near coffee 10014`, `zipcode 10014`, and `tesla charging 10014` (or a city, or no place to use your location) for the nearest Superchargers.
- Money: `insiders apple` reads the company's latest insider filings (who bought or sold, shares and price); `mortgage 800000 down 20%` gives a monthly payment at this week's average rate; `rates history` charts a year of mortgage and Treasury rates.
- Music: `artist radiohead`, `album ok computer`, `song creep radiohead`.
- Health and travel: `interactions advil warfarin` quotes what each medicine's official label says about the other; `delays jfk` shows FAA delays; `country japan` gives capital, money, language, plugs and driving side.

Sources: ESPN and the NHL (scores), supercharge.info (chargers), OpenStreetMap and OSRM (places and routes), SEC EDGAR (insiders), Freddie Mac (mortgage rates), Deezer (music), openFDA (labels), the FAA (delays), Wikidata (countries).

## Company filings

`10q apple` prints a company's latest quarterly report with its key figures: revenue, gross profit, operating income, net income, earnings per share, margins, operating cash, and the balance sheet, each beside the year before. `10k apple` does the same for the annual report. `8k apple` lists recent current reports and what each announced. `13f berkshire` shows a fund manager's largest holdings. `filings apple` lists recent filings, and `sec <form> <company>` finds the latest of any form.

A period can follow the name: `10q apple q2 2026`, `10q apple 12/25`, `10q apple december 2025`, `10k nvidia 2025`. A company can be a name, a ticker or an SEC company number. The data is the SEC's (EDGAR), and the figures are the ones tagged in that filing.

## For agents and other sites

Agent mode: open https://thecli.ai/agent in a browser you control. It is the same terminal, built to be driven by a program.

- In the page, `await thecli.run('uname -a')` returns `{command, output, status, ms, timedOut, truncated}`.
- `https://thecli.ai/agent?run=uname+-a` runs the command on open. `<html data-state>` reads `ready` or `busy`.
- `thecli.input(text)` answers a question a command asks. `thecli.stop()` stops the running command.

Embed mode: put the terminal in any page and drive it with messages.

```html
<iframe id="cli" src="https://thecli.ai/embed" style="width:100%;height:420px;border:0"></iframe>
<script>
const cli = document.getElementById('cli');
addEventListener('message', e => {
  if (e.origin !== 'https://thecli.ai' || !e.data || e.data.thecli !== 1) return;
  if (e.data.type === 'ready') cli.contentWindow.postMessage({ thecli: 1, id: 1, run: 'uname -a' }, 'https://thecli.ai');
  if (e.data.type === 'result') console.log(e.data.output);
});
</script>
```

Messages to the frame: `{thecli:1, id, run}`, `{thecli:1, id, input}`, `{thecli:1, id, stop:true}`. Answers carry the same `id` and a `type`: `ready`, `result`, `error`, `input` or `stopped`.

Limits in both modes: 30 commands a minute, one at a time, 120 seconds each, 500 characters in, 60,000 characters out. Nothing is saved in the browser. The camera, microphone, location, sensors, sound, clipboard, downloads and uploads are off. A line that carries a key, token or password is refused. Web requests through the relay have a smaller daily count than the main page. Both modes need a browser that runs JavaScript.

### With no browser: a plain address and an MCP server

An agent that cannot run a page can still run commands that read public information or work on text. The site runs them and returns the text.

- `https://thecli.ai/api/run?cmd=weather+london` returns JSON: `{command, output, status, ms, cached, truncated}`. Add `&format=text` for plain text.
- `https://thecli.ai/api` lists the commands offered and the limits.
- `https://thecli.ai/mcp` is a Model Context Protocol server (streamable HTTP, no sign-in) with two tools: `run_command` and `list_commands`.

The API and MCP use [RE2JS](https://github.com/le0pard/re2js) for `regex`. Use the browser terminal for JavaScript patterns with lookaround or backreferences. Both versions show up to 100 matches in the first 20,000 characters.

Offered there: weather, dig, host, nslookup, ip, mail, propagation, stock, flight, holidays, advisory, alerts, drug, recalls, trials, pubmed, brandfacts, wiki, movie, define, news, fx, iss, quakes, moon, sun, pkg, tldr, x, and the text tools (jq, base64, grep, sed, awk, sort, head, tail, wc, calc, cron, epoch and more). Pipes work.

Not offered there: Linux, Node, Python, curl and anything that takes an address to fetch, runs code or uses a device. Those run in a browser, on the visitor's own machine, at https://thecli.ai/agent.

Limits: one command of at most 300 characters, 15 seconds, 60,000 characters out, 10 commands a minute and 300 a day for one connection, and a daily count for everyone. A line that carries a key, token or password is refused. Each call starts fresh, and nothing is stored or logged.
