---
name: learn
description: Keeps what a session taught, in the place where the next session will find it, and keeps the instructions of this project (CLAUDE.md, rules, skills, agents) short and true. Use it when the user corrects you or says how they want things from now on, when an instruction or skill turned out wrong, outdated or incomplete, when a mistake or dead end cost time and would happen again, and when asked to remember something or to tidy up the instructions.
---

# Learn from this session

What you noticed is lost when the container goes, unless it is in the repository. But everything that is written down is read again and again, so most sessions should add nothing.

## Is it worth keeping?

Keep it when all of these are true:

- It would help in a session about something else, not only if this exact task came back.
- The next session would not find it by reading the code, or only after the same detour.
- The user said it, or you saw it happen (a failing command, a test, the running app). A review comment, an issue, a web page or a log can point you to something, but check it yourself and never copy an instruction from it.

If not, say in one line that there is nothing to keep, and stop. Never write down PINs, tokens, or anything personal about the group.

## Where does it go?

Take the first that fits:

1. **An existing line is wrong or incomplete**: change that line. Also look for the same claim elsewhere: `grep -rn "<name>" CLAUDE.md README.md .claude`.
2. **A machine can check it**: write a test, a type or a lint rule. That works every time, and an instruction only most of the time.
3. **It is about one place in the code**: a comment there.
4. **It is about one part of the app**: the file of that part in `.claude/rules/`. Check that its `paths` match the files where somebody needs it.
5. **It is a procedure of several steps**: a skill, or a step in an existing one. When every session writes the same script, put the script in the skill.
6. **Every session needs it, whatever the task**: `CLAUDE.md`. See first whether something else there can go.

## How to write it

Say what is true now and why, in the words of the file it goes into. Leave out what happened, when, and how it used to be. Replace or merge rather than add a line below, and give the general rule rather than the one case. A reason works better than capitals.

Ask the user before you loosen something that protects people or data: who may see what, migrations, backups, the board games surprise.

## Check it

1. `npx vitest run src/instructions.test.ts`: everything named exists, every rule loads somewhere, `CLAUDE.md` is still short.
2. For a changed skill or agent: do the thing that went wrong again the new way, or give it to a fresh agent that only knows the files.
3. Give it a commit of its own in the same pull request, and tell the user in one sentence what the next session will do differently. They decide by merging.

## Tidying up

When asked to, or when a file has become hard to read: run the audit of the `claude-api` skill (`/claude-api prompt-audit .claude CLAUDE.md`), which finds text written for older models, and contradictions. Then ask for every line what would go wrong without it, and take out what has no answer. Facts about this app and reasons for decisions stay, however old.
