#!/bin/bash
# Gebruik: bouw.sh <map-in-/bron>   (uitvoer naar /uit/<map>)
# Kopieert de proefextensie naar /werk/p, bouwt hem en meet de tijd.
set -u
naam=$1
mkdir -p /werk/p && find /werk/p -mindepth 1 -maxdepth 1 ! -name built -exec rm -rf {} + && cp -r /bron/$naam/. /werk/p/
ln -s /werk/node_modules /werk/p/node_modules
cd /werk/p
pxt install > /tmp/install.log 2>&1
start=$(date +%s)
PXT_DEBUG=${PXT_DEBUG:-} pxt build "${@:2}" > /tmp/build.log 2>&1
code=$?
eind=$(date +%s)
mkdir -p /uit/$naam
cp /tmp/install.log /tmp/build.log /uit/$naam/ 2>/dev/null
cp built/binary.hex built/codal.json /uit/$naam/ 2>/dev/null
echo "$naam: exit $code, bouwtijd $((eind-start)) s, hex $(stat -c %s built/binary.hex 2>/dev/null || echo -) bytes"
grep -iE "polling C\+\+|compile/|hexcache|error|cloud|local" /tmp/build.log | grep -v "^\s*$" | head -25
