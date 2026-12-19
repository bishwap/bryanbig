#!/usr/bin/env bash
# Build and publish dist/ to the gh-pages branch (served by GitHub Pages).
set -euo pipefail
cd "$(dirname "$0")"
npm run build
tmp=$(mktemp -d)
cp -r dist/. "$tmp"
touch "$tmp/.nojekyll"
cd "$tmp"
git init -q -b gh-pages
git add -A
git -c user.name="$(git -C "$OLDPWD" config user.name)" -c user.email="$(git -C "$OLDPWD" config user.email)" commit -qm "Deploy $(git -C "$OLDPWD" rev-parse --short HEAD)"
git push -qf "$(git -C "$OLDPWD" remote get-url origin)" gh-pages
rm -rf "$tmp"
echo deployed
