#!/usr/bin/env bash
# the repository's history for the tower of time at the bottom of the site, OWLOS Git Tower in a frame (site/history.js),
# from git log: a block a commit, as git log gives them, the page puts them in the order they were written. the same
# script as OWLOS Git Tower's own. tabs between the fields. of the people their names only, never an address
#   C <unix time> <version> <author> <subject>   version: CHANGES.md's first "## " heading at that commit, a b after
#                                                a beta's number (0.16.1b), - where there was none
#   H <commit hash>                              the commit's own hash, so the page can link to it
#   T <tag>                                      a tag on this commit (a tag on a merge: on the last commit it brought)
#   A|M|D <path>                                 a file added, changed, deleted
#   R <old path> <new path>                      a file moved
#   N <lines added> <lines taken out> <path>     how much of it changed: - and - for a picture or another binary
# a reader that does not know a line's letter passes over it, so H and T change nothing for an older reader.
# needs the whole history: actions/checkout with fetch-depth: 0
#   bash .github/history.sh > public/history.txt
set -euo pipefail
declare -A tagged=()
while IFS= read -r tag; do
  # where the tag's history meets this branch: a tag on a release branch (rust-lang/rust tags 1.x on its stable
  # branch) stands where that release left the main line; a tag on this branch, at itself
  base=$(git merge-base "$tag" HEAD 2>/dev/null || true)
  at=$(git rev-list -n 1 --no-merges "${base:-$tag}" 2>/dev/null || true)
  if [ -n "$at" ]; then
    tagged[$at]+="T"$'\t'"$tag"$'\n'
  fi
done < <(git for-each-ref refs/tags --format='%(refname:short)')
git log --reverse --no-merges -M --format='@%x09%H%x09%at%x09%an%x09%s' --name-status |
while IFS= read -r line; do
  case "$line" in
    '') ;;
    '@'$'\t'*)
      IFS=$'\t' read -r _ sha at name subject <<< "$line"
      head=$(git show "$sha:CHANGES.md" 2>/dev/null | grep -m 1 '^## [0-9]' || true)
      ver=$(printf '%s\n' "$head" | sed -n 's/^## \([0-9][0-9.]*\).*/\1/p')
      case "$head" in *'(beta)'*) ver="${ver}b" ;; esac
      printf 'C\t%s\t%s\t%s\t%s\n' "$at" "${ver:--}" "$name" "$subject"
      printf 'H\t%s\n' "$sha"
      if [ -n "${tagged[$sha]:-}" ]; then
        printf '%s' "${tagged[$sha]}"
      fi
      git show --numstat -M --format= "$sha" | sed 's/^/N\t/' ;;
    *)
      st=${line%%$'\t'*}                        # A, M, D, R and how alike (R097), T a file's type changed
      case "$st" in T*) st=M ;; esac               # a link made a file or back: changed, never a tag line
      printf '%s\t%s\n' "${st:0:1}" "${line#*$'\t'}" ;;
  esac
done
