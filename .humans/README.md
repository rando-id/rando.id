# .humans

Everything a person needs to work on this repo on a fresh clone.

```bash
./.humans/setup.sh                   # set everything up, and upgrade what is already installed (safe to run again)
./.humans/setup.sh --no-upgrade      # the same, but leave installed tools at their version
./.humans/setup.sh --no-completion   # the same, but leave your shell's rc files alone (no completion)
./.humans/setup.sh doctor            # change nothing, report what is missing
```

| File                     | What it is                                                                          |
| ------------------------ | ----------------------------------------------------------------------------------- |
| [`setup.sh`](./setup.sh) | The setup script. Bash, because Node may not exist yet; it runs on macOS's bash 3.2 |
| [`Brewfile`](./Brewfile) | The one list of the tools the repo needs besides Node and pnpm                      |

## What the script does

It runs these steps in order, prints a line for each, and ends with a list of what failed (exit 1) and what only you can
do. Running it again installs only what is missing and upgrades what Homebrew already manages.

1. **Installs the tools in the Brewfile** that are not already on your `PATH` (see below), then **upgrades** the ones
   Homebrew installed (`brew upgrade`, which skips what is current). `--no-upgrade` skips the upgrades.
2. **Checks Node** against the strictest `engines.node` in the workspace, and turns pnpm on through corepack when it is
   missing (Node 25 and later do not ship corepack: `brew install pnpm`).
3. **Checks your git identity.**
4. **Checks `gh` and `op` are signed in, and that `OP_ACCOUNT` is set.** It reports; it never signs in for you.
5. **Runs `pnpm install`**, which also sets up the git hooks.
6. **Links `rando`** into `~/.local/bin` (or `~/bin`, when that is the one on your `PATH`). `cli/bin/rando.mjs` runs from
   source through `tsx`, so there is no build. An existing file that is not a symlink is never replaced.
7. **Installs the shell completion** for zsh, bash or fish (see below).
8. **Allows `.envrc`** with `direnv allow` when direnv is installed, and tells you if its hook is not in your rc.
9. **Starts Postgres + PostGIS** (`docker compose up -d postgres`) and applies the schema (`db:migrate`), when Docker is
   running. Both are safe to repeat.
10. **Reports whether `.env` exists.**

`doctor` does the same checks and installs, links, writes and starts nothing.

## The Brewfile

Each `brew` or `cask` line is installed only when its command is not already on your `PATH`, however it got there, so
the script never puts a second copy next to one you installed another way. A line names the command when it differs from
the package, as in `cask "1password-cli" # bin: op`. `brew bundle --file .humans/Brewfile` also works on its own.

## Shell completion

`rando completion <shell>` prints the script. The setup keeps it in `~/.local/share/rando/` (fish: its own
`completions/` folder), rewrites it when the CLI's output changes, and, for zsh and bash, adds **one marked block** to
your rc file (`~/.zshrc`, or `~/.bashrc` / `~/.bash_profile`) that loads it. The block is added once, only when it is not
there already, and the rest of your rc file is never touched. `--no-completion` skips all of it.

To undo it, delete the lines between `# >>> rando completion (./.humans/setup.sh) >>>` and
`# <<< rando completion <<<` in your rc file, and the folder `~/.local/share/rando` (fish:
`~/.config/fish/completions/rando.fish`).

## What you do by hand

- **The 1Password desktop app**, then Settings > Developer > Integrate with 1Password CLI, so `op whoami` works.
- **`OP_ACCOUNT`**: the layers are 1Password Environments named `rando-id/rando.id - <layer>` (`dev`, `ci`, `preview`,
  `prod`), held in the account `iamnewton.1password.com`. Set it in your shell rc:
  `export OP_ACCOUNT=iamnewton.1password.com`. It is an account name, not a secret.
- **`gh auth login`.**
- **`.env`**: copy `.env.example` and fill it from the `dev` Environment (`op environment read <id> > .env`, once `op` is
  signed in; `op environment list` shows the ids).
- **A container runtime** (OrbStack is in the Brewfile) if Docker is not installed or not running yet; run the script
  again for the database.
