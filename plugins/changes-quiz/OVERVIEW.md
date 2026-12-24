Opens [Changes Quiz](https://github.com/dinhmai74/changes-quiz) for the workspace and agent you are looking at, as a browser tab inside Paseo. Changes Quiz walks you through a diff and quizzes you on it, with the agent you opened it from already selected.

## Setup

- The Changes Quiz binary must be on the daemon machine. Run `make install` in the Changes Quiz repository, which puts it in `~/.local/bin`. The `CHANGES_QUIZ_BIN` environment variable points the plugin at another copy.
- The workspace must be a Git working tree.
- Use the Paseo desktop app on the same machine as the daemon. In the web and phone apps the plugin shows a link, which works only on that machine.
- Send to Neovim needs a Neovim already open in the repository, or a tmux session with a pane in it.
- Requires Paseo 0.22.1 or later.

## What it does

- The Changes Quiz pill above the composer opens a review for that agent. The Command Center item "Open Changes Quiz" does the same for the focused agent, or for the workspace when no agent is focused.
- Opening again for the same agent returns to the open tab.
- Review turns go into the selected Paseo agent's chat and wait for a running turn to finish.

## Processes and limits

The plugin starts one local Changes Quiz process for each workspace and agent. It listens on `127.0.0.1` only. Closing the browser tab leaves the process running. Archiving the agent or workspace, or reloading or disabling the plugin, stops it. Ports are random, so a browser tab restored after a reload or daemon restart no longer connects. Close it and open Changes Quiz again. Saved walkthroughs are kept.
