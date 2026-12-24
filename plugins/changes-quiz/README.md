# Changes Quiz for Paseo

Opens [Changes Quiz](https://github.com/dinhmai74/changes-quiz) for the current workspace and agent in a Paseo browser tab. See [OVERVIEW.md](OVERVIEW.md) for what it does and its limits.

## Prerequisites

- Run `make install` in the Changes Quiz repository first. The plugin needs a binary that has the `--embedded` flag. It looks at `CHANGES_QUIZ_BIN`, then `~/.local/bin/changes-quiz`, then `PATH`.
- Paseo 0.22.1 or later, with the desktop app on the daemon's machine.
- **Send to Neovim** needs a Neovim already open in the repository, or a tmux session with a pane in it.

## Install

From the root of this checkout:

```sh
./install.sh changes-quiz
```

`install.sh` installs a copy. To edit the plugin, install the folder itself instead, so `paseo plugin reload` picks up changes:

```sh
paseo plugin install "$PWD/plugins/changes-quiz"
paseo plugin reload changes-quiz
paseo plugin logs changes-quiz
```

## Develop

```sh
npm install
npm run typecheck
```
