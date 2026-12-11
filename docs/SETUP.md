# The setup wizard

The first time you open Dekki, the home screen offers a **Set up** button. It is also in the command palette. The wizard turns a plain folder of projects into a place where a manager agent can work.

![The first screen of the setup wizard, dark theme](screenshots/setup-wizard.png)

## What it asks

Four steps:

1. Your working folder, the one that holds your projects.
2. A docs folder. There is no default; you choose where the project docs live.
3. A few preferences: reply style, autonomy, git habits and language.
4. What must stay safe.

A review screen then lists what would be created, left alone, outdated or modified, before anything is written.

## What it writes

A manager playbook and the delegate scripts go into the working folder, along with deny rules for risky git commands and the docs layout. The wizard never overwrites a file, and it never edits an existing `CLAUDE.md` unless you tick the box for it. It finishes with a health check and tells you which folders to trust once. The health check also looks at the Claude account you are using (its skills, its global settings, and whether it has trusted the working folder) and ends with Ready, Ready with notes or Not ready. A new account starts empty: the wizard reports what is missing but copies nothing into the account's config directory.

When a file in the working folder differs from the template (you edited it, or it predates the manifest), the review screen shows a short diff and the `diff` command to run yourself. The file is never changed. For a `delegate.sh` that is older than the template, compare it, merge by hand, or ask the manager to merge.

What each file is for, and how reruns and newer versions behave, is in [How I work with agents](APPROACH.md).

## Make it yours

The playbook is a baseline, not a finished system. Everyone works differently, so change it: run the wizard again, edit the playbook text, or adjust the tiers and the docs rules ([how](APPROACH.md#how-to-adapt-it)). You can also ask the manager to propose improvements to its own rules. It suggests, you approve.

Dekki works with Claude Code only. The way of working is not tied to it, and you can borrow it for another tool, but the app and the setup are not portable.
