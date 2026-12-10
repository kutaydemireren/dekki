# Cutting a release

This page is for the maintainer. If you only want to use a release, see the [install guide](INSTALL.md).

A release is a tested snapshot of `main`, published on the GitHub Releases page as source only. I cut them by hand.

The workflow releases the commit the run started on, which is the branch or tag you pick in "Use workflow from" (`main` for a normal release). The tag is `v` plus the `version` in `package.json` at that commit, so there is nothing to type when you run it. The run prints the branch or tag and the commit, and warns if it did not start from `main`. It stops before creating anything if the version is not plain `x.y.z`, if `package-lock.json` holds a different version, or if the tag already exists.

## Steps

1. Branch from `main` and run `npm version X.Y.Z --no-git-tag-version`. This changes `package.json` and `package-lock.json` and makes no commit or tag. Check that the diff is only the version lines: npm may also strip `libc` lines from the lockfile, and if it does, restore them.
2. Open a pull request named "Bump version to X.Y.Z" and merge it.
3. Go to Actions > Release > Run workflow, pick `main` in "Use workflow from", and tick `dry_run` first. The run prints the tag it would create, the commit and a preview of the notes. Run it again with `dry_run` unticked to create the tag and the release.

From a terminal, the same two runs are `gh workflow run release.yml --ref main -f dry_run=true`, then the same command without `-f dry_run=true`.

A first release needs no bump when `package.json` already holds the version you want. To release an older commit, create a branch or tag at that commit and pick it in "Use workflow from".
