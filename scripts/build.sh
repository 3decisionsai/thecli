#!/bin/sh
# Joins the page sources in src/page/ into the one file the site serves, site/index.html.
# Run it after editing a source file: sh scripts/build.sh
set -e
cd "$(dirname "$0")/.."
P=src/page
JS="$P/10-core.js $P/20-std.js $P/30-net.js $P/40-device.js $P/50-dev.js $P/55-brand.js $P/56-data.js $P/58-node.js $P/59-machine.js $P/59b-vm.js $P/59c-python.js $P/59d-screen.js $P/59e-files.js $P/59f-tabs.js $P/60-fun.js"
cat $P/00-head.html $JS > site/index.html
# The last three lines of the last file close the script and the page; the rest must be valid JavaScript.
T=$(mktemp); cat $JS | sed '$d' | sed '$d' | sed '$d' > "$T.js"; node --check "$T.js"; rm -f "$T" "$T.js"
wc -c site/index.html
