#!/usr/bin/env bash
# Sets up a development environment for this repo on a fresh clone: Homebrew packages, Node, pnpm, git identity, the
# dependency install, the `rando` command on your PATH with its shell completion, and the local Postgres container with
# its schema. Safe to run again: it installs only what is missing and upgrades what Homebrew and gh already manage.
# `doctor` changes nothing and reports what is missing.
#
#   ./.humans/setup.sh                      set everything up, upgrading what is already installed
#   ./.humans/setup.sh --no-upgrade         the same, but leave installed tools at their version
#   ./.humans/setup.sh --no-completion      the same, but leave your shell's rc files alone (no completion)
#   ./.humans/setup.sh doctor               report only
set -uo pipefail

CHECK=0
UPGRADE=1
COMPLETION=1
for arg in "$@"; do
	case "$arg" in
		doctor) CHECK=1 ;;
		--no-upgrade) UPGRADE=0 ;;
		--no-completion) COMPLETION=0 ;;
		-h | --help)
			sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'
			exit 0
			;;
		*)
			echo "unknown argument: $arg (try --help)" >&2
			exit 2
			;;
	esac
done

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT" || exit 1

failed=()
manual=()

ok() { printf '  \033[32m✔\033[0m %s\n' "$1"; }
bad() {
	printf '  \033[31m✗\033[0m %s\n' "$1"
	failed+=("$1")
}
todo() {
	printf '  \033[33m→\033[0m %s\n' "$1"
	manual+=("$1")
}
step() { printf '\n\033[1m%s\033[0m\n' "$1"; }
have() { command -v "$1" >/dev/null 2>&1; }

# The strictest `engines.node` minimum in the workspace, so the version needed is never written down twice.
node_minimum() {
	find . -maxdepth 4 -name package.json -not -path '*/node_modules/*' -print0 |
		xargs -0 grep -h '"node": ">=' 2>/dev/null |
		sed -E 's/.*">=([0-9.]+)".*/\1/' |
		sort -V | tail -1
}

version_at_least() { [ "$(printf '%s\n%s\n' "$2" "$1" | sort -V | head -1)" = "$2" ]; }

step "Homebrew packages"
# `brew bundle` would install a second copy of a tool that is already on the PATH from somewhere else, so a Brewfile line
# is installed only when its command is missing: `brew "gh"` is the command gh, `cask "x" # bin: y` is the command y.
missing=()
present=()
while IFS= read -r line; do
	case "$line" in
		brew\ \"* | cask\ \"*) ;;
		*) continue ;;
	esac
	kind="${line%% *}"
	name="${line#*\"}"
	name="${name%%\"*}"
	bin="$name"
	case "$line" in *"# bin: "*) bin="${line##*# bin: }" ;; esac
	if have "$bin"; then
		ok "$bin"
		present+=("$kind:$name")
	else
		missing+=("$kind:$name")
	fi
done <.humans/Brewfile

if [ "${#missing[@]}" -eq 0 ]; then
	:
elif [ "$(uname -s)" != "Darwin" ]; then
	todo "Not macOS: install ${missing[*]#*:} with your package manager (see .humans/Brewfile)."
elif ! have brew; then
	bad "Homebrew is not installed, and ${missing[*]#*:} are missing. Install it from https://brew.sh, then run this again."
elif [ "$CHECK" -eq 1 ]; then
	bad "not installed: ${missing[*]#*:} (run ./.humans/setup.sh to install them)"
else
	for entry in "${missing[@]}"; do
		flag=()
		[ "${entry%%:*}" = "cask" ] && flag=(--cask)
		if brew install ${flag[@]+"${flag[@]}"} "${entry#*:}"; then ok "installed ${entry#*:}"; else bad "brew install ${entry#*:} failed"; fi
	done
fi

# Upgrade what Homebrew itself installed. A tool on the PATH from somewhere else (the 1Password installer, an older prefix)
# is not Homebrew's to upgrade, so only the names `brew list` shows are touched, and `brew upgrade` skips what is current.
# A failed upgrade is reported but never stops the run.
brew_upgrade() {
	local kind_flag="$1" label="$2"
	shift 2
	[ "$#" -gt 0 ] || return 0
	if brew upgrade "$kind_flag" "$@"; then ok "upgraded $label (if newer)"; else todo "brew upgrade $kind_flag $* failed; run it by hand"; fi
}
if [ "$CHECK" -eq 0 ] && [ "$UPGRADE" -eq 1 ] && [ "$(uname -s)" = "Darwin" ] && have brew; then
	formulae=()
	casks=()
	installed_formulae="$(brew list --formula -1 2>/dev/null)"
	installed_casks="$(brew list --cask -1 2>/dev/null)"
	for entry in ${present[@]+"${present[@]}"}; do
		name="${entry#*:}"
		short="${name##*/}"
		if [ "${entry%%:*}" = "cask" ]; then
			printf '%s\n' "$installed_casks" | grep -qx "$short" && casks+=("$name")
		else
			printf '%s\n' "$installed_formulae" | grep -qx "$short" && formulae+=("$name")
		fi
	done
	brew_upgrade --formula "Homebrew formulae" ${formulae[@]+"${formulae[@]}"}
	brew_upgrade --cask "Homebrew casks" ${casks[@]+"${casks[@]}"}
fi

step "Node and pnpm"
need="$(node_minimum)"
if ! have node; then
	bad "node is not installed. Install Node ${need:-22} or newer (see .nvmrc; for example with n, nvm or fnm)."
else
	have_node="$(node -p 'process.versions.node')"
	if [ -n "$need" ] && ! version_at_least "$have_node" "$need"; then
		bad "node $have_node is older than the $need the workspace needs. Upgrade Node (for example: n $need)."
	else
		ok "node $have_node"
	fi
	if have pnpm; then
		ok "pnpm $(pnpm --version 2>/dev/null)"
	elif [ "$CHECK" -eq 1 ]; then
		bad "pnpm is not available (run ./.humans/setup.sh to enable it with corepack)"
	elif have corepack && corepack enable >/dev/null 2>&1 && have pnpm; then
		ok "pnpm $(pnpm --version 2>/dev/null) (enabled with corepack)"
	else
		bad "pnpm is not available. Run: corepack enable (Node 25 and later do not ship corepack: brew install pnpm)"
	fi
fi

step "Git"
if [ -n "$(git config user.name)" ] && [ -n "$(git config user.email)" ]; then
	ok "git identity: $(git config user.name) <$(git config user.email)>"
else
	bad "git user.name and user.email are not set (commits are signed off with them: git commit -s)"
fi

step "Accounts"
if have gh && gh auth status >/dev/null 2>&1; then
	ok "gh is signed in"
else
	todo "Sign in to GitHub: gh auth login"
fi
if have op && op whoami >/dev/null 2>&1; then
	ok "op is signed in"
else
	todo "Turn on the 1Password CLI integration (1Password app > Settings > Developer > Integrate with 1Password CLI), then: op whoami"
fi
# The layers are 1Password Environments named `rando-id/rando.id - <layer>`. The account that holds them is not the
# default of every machine, so `op` and the Holocron CLI are told which one to use.
if [ -z "${OP_ACCOUNT:-}" ]; then
	todo "Set OP_ACCOUNT to the 1Password account that holds the rando-id/rando.id Environments (iamnewton.1password.com), for example in your shell rc: export OP_ACCOUNT=iamnewton.1password.com"
else
	ok "OP_ACCOUNT is $OP_ACCOUNT"
fi

step "Dependencies"
if ! have pnpm; then
	bad "skipped: pnpm is not available"
elif [ "$CHECK" -eq 1 ]; then
	if [ -d node_modules ]; then ok "dependencies are installed"; else bad "pnpm install has not been run"; fi
elif pnpm install --frozen-lockfile; then
	ok "installed (this also sets up the git hooks)"
else
	bad "pnpm install failed"
fi

step "The rando command"
# `cli/bin/rando.mjs` runs from source through tsx, so there is no build: the install above is what makes it work. It is
# linked into a directory on your PATH so `rando ...` works from anywhere. An existing file that is not a symlink is never
# replaced.
rando_bin="$ROOT/cli/bin/rando.mjs"
rando_link=""
for dir in "$HOME/.local/bin" "$HOME/bin"; do
	case ":$PATH:" in *":$dir:"*) [ -d "$dir" ] && rando_link="$dir/rando" && break ;; esac
done
[ -n "$rando_link" ] || rando_link="$HOME/.local/bin/rando"
if [ ! -e "$rando_bin" ]; then
	bad "cli/bin/rando.mjs is missing"
elif [ -L "$rando_link" ] && [ "$(readlink "$rando_link")" = "$rando_bin" ]; then
	ok "rando is linked ($rando_link)"
elif [ "$CHECK" -eq 1 ]; then
	bad "rando is not linked into $(dirname "$rando_link") (run ./.humans/setup.sh)"
elif [ -e "$rando_link" ] && [ ! -L "$rando_link" ]; then
	bad "$rando_link exists and is not a symlink, so it was left alone; remove it, then run this again"
elif mkdir -p "$(dirname "$rando_link")" && ln -sfn "$rando_bin" "$rando_link"; then
	ok "linked rando ($rando_link)"
else
	bad "could not link rando into $(dirname "$rando_link")"
fi
case ":$PATH:" in
	*":$(dirname "$rando_link"):"*) ;;
	*) todo "Add $(dirname "$rando_link") to your PATH, for example in your shell rc: export PATH=\"$(dirname "$rando_link"):\$PATH\"" ;;
esac

step "Shell completion"
# `rando completion <shell>` prints the script; it is kept in a folder this script owns (~/.local/share/rando) and rewritten
# when the CLI's output changes. zsh and bash then need one marked block in the rc file to load it; fish loads a file from its
# own completions folder and needs no rc change. The block is added once, only if it is missing, and `--no-completion` skips
# the whole step. To undo: delete the block between the two marker lines and the folder ~/.local/share/rando.
comp_dir="${XDG_DATA_HOME:-$HOME/.local/share}/rando"
comp_begin="# >>> rando completion (./.humans/setup.sh) >>>"
comp_end="# <<< rando completion <<<"
case "$(basename "${SHELL:-}")" in
	zsh) comp_shell=zsh ;;
	bash) comp_shell=bash ;;
	fish) comp_shell=fish ;;
	*) comp_shell="" ;;
esac
if [ "$COMPLETION" -eq 0 ]; then
	ok "skipped (--no-completion)"
elif [ -z "$comp_shell" ]; then
	todo "Shell completion supports zsh, bash and fish; \$SHELL is ${SHELL:-unset}. Print it with: rando completion <shell>"
elif [ ! -x "$rando_bin" ] || [ ! -d node_modules ]; then
	if [ "$CHECK" -eq 1 ]; then bad "completion cannot be checked until the dependencies are installed"; else bad "skipped: the dependencies are not installed"; fi
else
	case "$comp_shell" in
		fish) comp_file="${XDG_CONFIG_HOME:-$HOME/.config}/fish/completions/rando.fish" ;;
		*) comp_file="$comp_dir/completion.$comp_shell" ;;
	esac
	rc_file=""
	case "$comp_shell" in
		zsh) rc_file="${ZDOTDIR:-$HOME}/.zshrc" ;;
		bash) if [ -f "$HOME/.bashrc" ]; then rc_file="$HOME/.bashrc"; else rc_file="$HOME/.bash_profile"; fi ;;
	esac
	fresh="$(node "$rando_bin" completion "$comp_shell" 2>/dev/null)"
	if [ -z "$fresh" ]; then
		bad "rando completion $comp_shell printed nothing"
	else
		if [ -f "$comp_file" ] && [ "$(cat "$comp_file")" = "$fresh" ]; then
			ok "the $comp_shell completion is current ($comp_file)"
		elif [ "$CHECK" -eq 1 ]; then
			bad "the $comp_shell completion is missing or out of date (run ./.humans/setup.sh)"
		elif mkdir -p "$(dirname "$comp_file")" && printf '%s\n' "$fresh" >"$comp_file"; then
			ok "wrote the $comp_shell completion ($comp_file)"
		else
			bad "could not write $comp_file"
		fi
		if [ -n "$rc_file" ]; then
			if [ -f "$rc_file" ] && grep -qF "$comp_begin" "$rc_file"; then
				ok "$rc_file loads it"
			elif [ "$CHECK" -eq 1 ]; then
				bad "$rc_file does not load the completion yet (run ./.humans/setup.sh, or --no-completion to skip it)"
			else
				if {
					printf '\n%s\n' "$comp_begin"
					case "$comp_shell" in
						zsh) printf '[ -r "%s" ] && { (( $+functions[compdef] )) || { autoload -Uz compinit && compinit; }; source "%s"; }\n' "$comp_file" "$comp_file" ;;
						*) printf '[ -r "%s" ] && . "%s"\n' "$comp_file" "$comp_file" ;;
					esac
					printf '%s\n' "$comp_end"
				} >>"$rc_file"; then
					ok "added one block to $rc_file (open a new shell to use it)"
				else
					bad "could not append to $rc_file"
				fi
			fi
		else
			ok "fish loads $comp_file by itself; open a new shell to use it"
		fi
	fi
fi

step "direnv"
# `.envrc` loads `.env` into the shell on cd; direnv asks for one `direnv allow` per machine, and needs its hook in the rc.
if ! have direnv; then
	ok "direnv is not installed; .env is not loaded into your shell on cd (see .humans/Brewfile)"
elif [ "$CHECK" -eq 1 ]; then
	if direnv status 2>/dev/null | grep -q 'Found RC allowed 0'; then ok ".envrc is allowed"; else todo "Authorize .envrc: direnv allow"; fi
elif direnv allow . >/dev/null 2>&1; then
	ok "allowed .envrc"
else
	todo "Authorize .envrc: direnv allow"
fi
if have direnv && ! grep -qsE 'direnv hook' "${ZDOTDIR:-$HOME}/.zshrc" "$HOME/.bashrc" "$HOME/.bash_profile" "$HOME/.config/fish/config.fish"; then
	todo "Add direnv's hook to your shell rc so .env loads on cd: zsh: eval \"\$(direnv hook zsh)\"  bash: eval \"\$(direnv hook bash)\"  fish: direnv hook fish | source"
fi

step "Local database"
# Postgres + PostGIS run in the container docker-compose.yml describes; DATABASE_URL is fixed by that file, so it is written
# here rather than read from your shell. `docker compose up -d` and the migrations are both safe to repeat.
db_url='postgres://rando:rando@localhost:5432/rando'
if ! have docker; then
	todo "Install a container runtime (OrbStack: brew install --cask orbstack), then run ./.humans/setup.sh again for the local database"
elif ! docker info >/dev/null 2>&1; then
	todo "The Docker daemon is not running: start OrbStack or Docker Desktop, then run ./.humans/setup.sh again"
elif [ "$CHECK" -eq 1 ]; then
	if docker ps --format '{{.Names}}' 2>/dev/null | grep -qx rando-postgres; then ok "the rando-postgres container is running"; else bad "the rando-postgres container is not running (run ./.humans/setup.sh)"; fi
elif ! have pnpm || [ ! -d node_modules ]; then
	bad "skipped: the dependencies are not installed"
elif docker compose up -d postgres && DATABASE_URL="$db_url" pnpm --filter @rando/db db:migrate; then
	ok "Postgres is up and the schema is migrated (sample data: pnpm --filter @rando/db db:seed)"
else
	bad "docker compose up or the migrations failed"
fi

step "Environment values"
if [ -f .env ]; then
	ok ".env exists"
else
	todo "Create .env from .env.example (cp .env.example .env) and fill it from the 1Password Environment rando-id/rando.id - dev (op environment read <id> > .env once you are signed in to op; op environment list shows the ids)"
fi

printf '\n'
if [ "${#manual[@]}" -gt 0 ]; then
	echo "Still to do by hand:"
	printf '  - %s\n' "${manual[@]}"
fi
if [ "${#failed[@]}" -gt 0 ]; then
	echo "Needs attention:"
	printf '  - %s\n' "${failed[@]}"
	exit 1
fi
echo "Ready. Next: pnpm dev"
