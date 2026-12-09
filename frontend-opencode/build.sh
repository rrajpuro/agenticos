#!/usr/bin/env bash
set -euo pipefail

# OpenCode's web application, from the same upstream monorepo as its desktop renderer.
root=$(cd "$(dirname "$0")" && pwd)
upstream_url=https://github.com/anomalyco/opencode.git
upstream_tag=v2.5.0
upstream_sha=e6b216fd824d02493c7696e0dd012ddead3e6135
bun_version=1.4.4
cache="$root/.upstream"
mkdir -p "$cache"
source_cache="$cache/source-$upstream_sha.git"
build_dir=$(mktemp -d "$cache/build.XXXXXX")
trap 'rm -rf "$build_dir"' EXIT

if [[ ! -e "$source_cache" ]]; then
  git clone --bare --single-branch --branch "$upstream_tag" --depth=1 "$upstream_url" "$build_dir/source.git"
  mv -T "$build_dir/source.git" "$source_cache"
fi
if [[ $(git --git-dir="$source_cache" rev-parse "$upstream_tag^{commit}") != "$upstream_sha" ]]; then
  echo "OpenCode $upstream_tag does not match the pinned commit." >&2
  exit 1
fi

checkout="$build_dir/opencode"
git clone -q --local "$source_cache" "$checkout"
git -C "$checkout" checkout --quiet --detach "$upstream_sha"
git -C "$checkout" apply --check "$root/upstream.patch"
git -C "$checkout" apply "$root/upstream.patch"

integration="$checkout/packages/app/src/agenticos"
mkdir -p "$integration/shared"
cp -R "$root/integration/." "$integration/"
cp -R "$root/adapter" "$integration/adapter"
cp "$root/../frontend/src/lib/auth-lock.ts" "$integration/shared/auth-lock.ts"

if command -v bun >/dev/null && [[ $(bun --version) == "$bun_version" ]]; then
  pinned_bun=(bun)
else
  pinned_bun=(npm exec --yes --package="bun@$bun_version" -- bun)
fi
(
  cd "$checkout"
  "${pinned_bun[@]}" install --frozen-lockfile --filter @opencode/app
  cd packages/app
  "${pinned_bun[@]}" run build --base=/opencode/
)

output="$checkout/packages/app/dist"
mkdir -p "$output/licenses"
cp "$checkout/LICENSE" "$output/licenses/OpenCode-MIT.txt"
notices="$checkout/packages/app/src/settings/about/notices"
cp "$notices/fonts/"*.txt "$notices/nerd-fonts-"*.txt "$output/licenses/"
cp "$output/assets/OpenMono-OFL.txt" "$output/licenses/"
cp "$checkout/packages/app/src/settings/about/notices/fonts.ts" "$output/licenses/upstream-font-attribution.ts"
printf '%s\n' "$upstream_url" "$upstream_tag" "$upstream_sha" > "$output/licenses/upstream-version.txt"
# Keep the previous distribution available throughout the build.
if [[ -e "$root/dist" ]]; then mv "$root/dist" "$build_dir/previous-dist"; fi
mv "$output" "$root/dist"
echo "Built $root/dist from OpenCode $upstream_tag ($upstream_sha)."
