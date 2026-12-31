# thecli.ai commands

Every command runs in the browser tab. Linux, Node and Python run in sandboxes there, in memory.

## start

- `help [command]` - List every command.
- `man <command>` - Explain one command.
- `about` - What this site is.
- `terms` - The terms of use.
- `source` - Repository link and license.
- `theme [dark|light]` - Switch between dark and light.
- `clear` - Clear the screen.
- `home` - Back to the start screen.
- `try [weather|flight|medicine|stock|qr|games] [words]` - Six things to try, with no commands to learn.

## shell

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

## files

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

## text filters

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

## data tools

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

## network

- `dig <name> [type] [+short]` - DNS records for a name.
- `nslookup <name> [type]` - Look up a name.
- `host <name>` - Addresses and mail servers for a name.
- `whois <domain or address>` - Registration data for a domain or address.
- `ip <address>` - Owner, range and country of an address.
- `curl [-I] [-A "user agent"] [-H "name: value"] [-d data] <https address>` - Request an https address. Headers and API keys work.
- `ping [-c count] <host>` - Time web requests to a host.
- `traceroute` - What traceroute does.
- `ssh` - What ssh does.

## your connection

- `http <https address>` - Timing breakdown for one request.
- `myip` - Your address, country and connection details.
- `speedtest` - Latency, jitter, download and upload speed.
- `net` - Connection type and online state, live.

## any domain

- `scan <domain>` - One report: DNS, registration, name servers, mail.
- `mail <domain>` - Read SPF and DMARC in plain words.
- `propagation <domain> [type]` - Ask three DNS services and compare.
- `watch <seconds> <command>` - Run a command again on a timer and mark changes.

## device and sensors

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

## live data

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

## developer tools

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

## time

- `timer <5m | 90s | 1:30> [label]` - A countdown with a tone at the end.
- `stopwatch` - A running stopwatch with laps.
- `countdown <date>` - Count down to a date.
- `world` - Live clocks in several cities.

## npm commands

- `npx <package> <args>` - Run a package command, with real Node.
- `brandfacts <brand or domain>` - Look up a brand, its products, or search the Brand Facts registry.
- `npm install <name>` - Install and run packages in the Node box.

## travel

- `flight <airline and number>  or  flight <from> to <to> [date]   examples: flight UA1, flight ASE to MIA 1/15/27` - A flight by number, or the flights between two airports.
- `holidays <country code> [year]   example: holidays JP` - Public holidays in a country.
- `advisory [country]   example: advisory Japan` - US travel advisory for a country.
- `alerts <US state code>   example: alerts CA` - Active weather alerts for a US state.

## markets

- `stock <symbol or company>   example: stock AAPL` - Price and day range for a stock symbol.
- `crypto <coin>   example: crypto bitcoin` - Price and one-day change of a coin.

## health and science

- `medicine <name>   example: medicine advil` - What a medicine is for, and its warnings, from the official label.
- `recalls <product or company>   example: recalls spinach` - Recent US drug and food recalls that match a word.
- `trials <condition or treatment>   example: trials EGFR lung cancer` - Clinical trials for a condition or treatment.
- `pubmed <words>   example: pubmed osimertinib resistance` - Medical research papers for a search.
- `arxiv <words>   example: arxiv protein folding` - Recent research preprints for a search.
- `papers <words>   example: papers attention is all you need` - Research papers in any field, with citation counts.

## posts

- `x <post link or @name>   example: x @jack` - Read a post or a profile on X.

## cards

- `rip   rip binder   rip card <id>   rip odds   rip key [key]` - Open a pack of five collectible cards.

## node box

- `box <command>   example: box 'ls /node_modules | head'` - Run a shell command inside the Node box.

## system views

- `machine [cli|linux|mac|windows|vm|node]` - Switch the terminal between machine profiles.
- `colour [on|off]` - Show the colours programs print in Linux, or keep the grays.
- `vm <command>   example: vm 'uname -a; ls /'` - Run a command in the real Linux machine.
- `linux [full|big|64|save|saves|load|forget|autosave|off|command]` - Turn on a real Linux in this tab. exit turns it off.
- `tab [new|1|2|3|close]` - Open or switch a Linux tab. Each tab is its own shell.
- `ps` - What runs in this tab.
- `top` - Live tab statistics.
- `neofetch` - A summary of this browser and device.

## screen effects

- `matrix` - Falling characters.
- `sl` - A train crosses the screen.
- `life` - The game of life.
- `figlet <text>` - Large letters.
- `cowsay <text>` - A cow says your text.
- `fortune` - A short saying.
- `hack` - A harmless fake scan, labeled as a demo.

## games

- `2048` - Slide and merge tiles to reach 2048.
- `snake` - Eat, grow, avoid the walls.
- `tetris` - Stack falling blocks into full rows.
- `mines` - Clear the field, avoid the mines.
- `guess` - Find the five-letter word in six tries.
- `games` - List the games.
- `scores` - Best scores in this tab.

## sharing

- `share` - Share a link that replays the last command.
- `shot` - Make an image of the last output.
- `save` - Download this session as a text file.
- `install` - Add this site to your home screen.

## surprises

- `vim` - To leave vim: press Esc, type :q! and press Enter.
- `exit` - Prints a goodbye line and clears the screen.
- `sudo <anything>` - Prints "Permission denied. For a real shell, type linux."
- `make me a sandwich`, `sudo make me a sandwich` - The two classic answers.
- `help` three times in a row - Prints the hidden list.

## names that point to linux

These print "These sample files stay fixed. Type linux for a real shell where this runs.":

`rm mv cp chmod chown chgrp mkdir rmdir touch ln dd mkfs fdisk mount umount apt apt-get dpkg yum dnf pacman brew snap yarn pnpm gem cargo go kill killall pkill shutdown reboot halt poweroff su useradd userdel usermod crontab systemctl service iptables wget tar unzip zip gzip truncate shred` and output redirection (`>`).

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

## 64-bit Linux

`linux 64` turns on a 64-bit Alpine Linux as a machine in the terminal. It runs on https://thecli.ai/linux64, the same terminal on an isolated page, and `linux 64` typed elsewhere goes there. A phone gets a small machine. `exit` returns to thecli.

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
