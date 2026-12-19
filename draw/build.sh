#!/bin/bash
# Rebuilds public/vendor/excalidraw (Excalidraw 0.18.1, MIT, with React). Only needed to update it. Needs the internet and about 250 MB for a moment.
set -euo pipefail
cd "$(dirname "$0")"; out="$(cd .. && pwd)/public/vendor/excalidraw"; tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
cp draw.jsx fit.mjs panel.mjs "$tmp"; (cd "$tmp" && echo '{"private":true,"type":"module"}' > package.json && npm i --no-audit --no-fund @excalidraw/excalidraw@0.18.1 react@19 react-dom@19 esbuild)
cd "$tmp"; src=node_modules/@excalidraw/excalidraw/dist/prod; mkdir own; cp "$out/LICENSE" "$out"/fonts/*.txt own; rm -rf "$out"; mkdir -p "$out/fonts"; mv own/LICENSE "$out"; mv own/*.txt "$out/fonts"   # the package has no licence file of its own
npx esbuild draw.jsx --bundle --minify --splitting --format=esm --outdir="$out" --define:process.env.NODE_ENV='"production"' --define:process.env.IS_PREACT='"false"' --loader:.woff2=file --conditions=production --legal-comments=none --log-level=error --metafile=meta.json
# The licence of every package that went into the bundle.
node -e 'const fs=require("fs"),names=new Set(Object.keys(JSON.parse(fs.readFileSync("meta.json")).inputs).map((f)=>/.*node_modules\/((?:@[^/]+\/)?[^/]+)\//.exec(f)).filter(Boolean).map((m)=>m[0]));for(const d of [...names].sort()){const p=JSON.parse(fs.readFileSync(d+"package.json"));const l=fs.readdirSync(d).filter((f)=>/^(licen[sc]e|copying|notice)/i.test(f)).map((f)=>fs.readFileSync(d+f,"utf8").trim());console.log(`===== ${p.name} ${p.version} (${typeof p.license==="string"?p.license:JSON.stringify(p.license??p.licenses)}) =====\n${l.join("\n\n")||"No licence file in the package. Author: "+JSON.stringify(p.author??"")+" "+(p.repository?.url??"")}\n`)}' > "$out/LICENSES.txt"
{ echo "===== The MIT licence, for the MIT packages above that bring no file of their own ====="; sed -n '/Permission is hereby/,$p' "$out/LICENSE"; } >> "$out/LICENSES.txt"
cp "$src/index.css" "$out/draw.css"
# No font may come from the internet, not even as a second try.
perl -pi -e 's#`https://esm\.sh/.{0,160}?/dist/prod/`#(location.origin+"/vendor/excalidraw/")#' "$out"/*.js; if grep -q 'https://esm.sh' "$out"/*.js; then echo 'The outside font address is still there.'; exit 1; fi
# The zine's own handwriting takes the place of Excalidraw's two hand fonts. Xiaolai (12 MB, Chinese) is left out.
for f in Assistant Cascadia ComicShanns Excalifont Lilita Nunito Virgil; do cp -R "$src/fonts/$f" "$out/fonts/"; done
for f in "$out"/fonts/Excalifont/*; do cp "$out/../../fonts/shantell-sans-latin.woff2" "$f"; done
for f in "$out"/fonts/Lilita/*; do cp "$out/../../fonts/gochi-hand-400-latin.woff2" "$f"; done
