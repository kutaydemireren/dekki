# How I work with agents

Dekki has two halves. The web UI is where I watch agents. The other half, which this page is about, is the way of working the setup wizard installs: a playbook, a few scripts and some short docs. That is what I actually use to get work done through agents. Take what fits you and change the rest.

## The approach

**I talk in goals, not folders.** I say "add the export button" or "the login flow should do this", and a manager agent works out which projects are involved. It tells me its plan in a few lines, then delegates. A request can touch one project or five.

**A manager delegates, workers do.** The manager runs in a folder that holds all my projects. It does not edit code, build or run tests. For each project it starts a background worker inside that project's own folder, so the project's own config, skills and `CLAUDE.md` load. It follows the workers, compares what they report, and tells me the outcome in plain words. I talk to one agent, not five.

**Workers are isolated.** Each one edits in its own git worktree, on its own branch. Deny rules stop it from pushing to protected branches (main, master and develop by default), from force-pushing, and from pushing without naming the branch. They are a safety net, not a wall, and a determined script can get around them. What they catch is the honest mistake.

**Evidence is sized by the diff.** Running everything for a typo is a waste, and "tests pass" is not enough for a payment change. So a small script, `classify-change.sh`, reads the diff and gives it a tier. Docs only need nothing. A change that mostly removes code needs a build and lint. Real logic adds scoped tests. Anything touching dependencies, CI, auth, payments, migrations, or a very large diff gets the full suite. Visible changes also need proof, such as a screenshot. The script is plain git and pattern counts, so the same diff always gets the same tier. You set the commands and sensitive paths per project.

**Every change leaves a trace.** Each project has five short docs outside its repo: START-HERE, SPEC, DECISIONS, LOG and INBOX. Before a worker changes anything it reads START-HERE and the newest LOG entry, and afterwards it updates the docs in the same session. A fact lives in one place: SPEC says what is true now, DECISIONS says why, LOG says what happened. That is what lets the next agent, who remembers nothing, pick up where the last one stopped.

**A person decides what is irreversible.** Pushes to protected branches, merges, releases, deletes and anything touching a live system stay with me. The manager asks with a proper question prompt rather than a sentence buried in a reply. Workers never ask me directly: they end with `result:`, `needs input:` or `failed:`, and the manager relays it.

## What a worker sees, and what it does not

Claude Code loads the `CLAUDE.md` of every folder above the one it starts in. Every project folder sits inside the manager folder, so every worker in a project, whether the manager started it or you started it yourself, also reads the manager playbook. A note at the very top of the playbook tells a worker that the manager sections are not addressed to it: if its brief carries a report contract, it follows its brief and its project's own rules.

What differs is what `delegate.sh` adds. A worker started through the manager's `delegate.sh` gets this appended to its brief:

- the guardrails: what must never be touched, the protected branches, the secrets rule
- the path of its project's docs, with the instruction to read and update them
- the project's check commands
- the report contract

It also runs with the rendered deny rules. A worker you start yourself in a project gets the playbook text and the project's own `CLAUDE.md`, but none of those additions: no docs path, no check commands, no deny rules, no report contract. If you want them, go through the manager, or copy what you need into the project's `CLAUDE.md`.

A worker, like the manager, only starts in a folder you have trusted once. After creating the files the wizard lists the docs folder and the git repos it found, each with a one-line command to run once: `claude`, accept the prompt, then `/exit`.

The manager folder's own `CLAUDE.md` is the playbook the manager follows. The wizard owns three marked blocks in it (preferences, guardrails, docs) and rewrites only those when you run it again. Everything else is yours. If a newer template has playbook fixes, the wizard still refreshes the blocks, keeps the rest, and saves the new text as `CLAUDE.md.new` with your blocks filled in, so a diff shows only the playbook changes. You copy over what you want.

## Per folder and per account

Some things belong to the working folder and some to the Claude account, and they are easy to mix up.

- **Per working folder**, shared by any account that works in it: the playbook `CLAUDE.md`, `.claude/scripts`, the `delegate` skill, `.claude/settings.local.json`, and `.claude/harness.json` (docs folder, protected branches, your preferences, per-project commands and sensitive paths). `harness.json` is gitignored.
- **Per Claude account**, in the Claude config directory (`~/.claude` by default): installed skills such as the optional unslop skill, global settings and Claude's own memory. A second account has its own config directory, so a skill installed for one is not there for the other, and Claude's memory does not carry over. The wizard copies none of this; its health check only reads it and reports what is missing.
- **Per project**: the docs folder `<docs>/<project>/` and that project's entry in `harness.json`.

Dekki never reads your docs folder for another account. Each account gets its own.

## How to adapt it

- **Tone or autonomy.** Run the wizard again (reply style, how often to ask, who opens pull requests, language), or edit the playbook text outside the marked blocks.
- **What counts as sensitive or visible.** Edit the project's entry with `project-setup.sh <project> --sensitive '<regex>' --ui '<regex>'`. The regexes match changed file paths. The manager asks you once, the first time it works on a project, and saves the answer.
- **The tier thresholds.** They are variables at the top of `classify-change.sh`. Before you trust a change to them, check it against a few past commits with `classify-change.sh <repo> <rev>`.
- **The docs rules.** The docs folder's `README.md` holds them: size caps, how to archive decisions, how to compress the log. Edit it and workers follow it. `delegate.sh` warns the manager when LOG, DECISIONS or START-HERE is over its cap.
- **Your own skills.** Put them in the Claude config directory of the account that should have them, or in a project's own `.claude/skills`.

## If you already have your own setup

You do not have to run the wizard. Take only the parts you like. `classify-change.sh` reads `.claude/harness.json` only when it exists and otherwise falls back to its built-in sensitive paths, and the docs rules are a plain `README.md` you can copy into your own docs folder.

If you do run it on a folder that already has files, it never overwrites one. An existing `CLAUDE.md` with no setup markers is left alone unless you tick the option to add the setup blocks at the end. That option is off by default, and the review screen shows the text so you can paste it yourself. When the file already has the three marked blocks, only those are rewritten.

The wizard records what it installed in `.claude/harness.manifest.json`, with a hash per file. With a newer version, files you did not edit are updated and files you edited are flagged and left alone; for `CLAUDE.md`, the new text lands as `CLAUDE.md.new`. Before anything is written, the review screen lists what would be created, left alone, outdated or modified.

## How to expand

What works for me is to give agents somewhere to put what they learn, and to read it later. Add a `FINDINGS.md` to a project's docs, and one line to the playbook: "When you learn something about this project that is not obvious from the code (how a service really behaves, a trap, a fact you verified), add it to FINDINGS.md with how you checked it, and say 'unverified' when you did not." Workers then report discoveries into one file instead of burying them in a transcript, and I can read it when I want to know what the agents have found out. The same idea works for a `GLOSSARY.md`, a `RUNBOOK.md` or a list of known flaky tests.

To see how your own setup is doing, the template installs an optional check-in script: `python3 -I .claude/scripts/quality-baseline.py --since YYYY-MM-DD`, run from your working folder. It prints about ten lines from your session transcripts: how many workers ended with a proper `result:`, `needs input:` or `failed:` report, how often you had to follow up or correct them, how often the Stop hook asked for a rewrite, and how much of the cost sits in the top 10% of sessions. I use the numbers to decide what to tighten. It is read-only, sends nothing anywhere, and never runs on its own.

Two cautions. Let each new doc own one kind of fact, so it does not drift into a second copy of SPEC. And keep the first-read set small: START-HERE should point to the new file, not quote it.

## What I have not solved

The deny rules are pattern matches on commands, so they miss indirection. Workers cannot see each other, so two workers on one project can collide, and the manager has to sequence them. The tier script knows paths and the shape of a diff, not what the code means, so a one-line change in the wrong place can score low. When I can see a reason the script cannot, I raise the tier by hand. I never lower one.
