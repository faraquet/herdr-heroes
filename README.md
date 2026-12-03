# Heroes for Herdr

Two [Herdr](https://herdr.dev) layouts in the style of a classic fantasy strategy game, sharing one mod:

- **Heroes** (`heroes`): your terminals inside a gold-framed map window. Agents are heroes and spaces are towns. A sidebar hero window shows the focused agent's model, context, usage, branch and last prompt.
- **Kingdom Map** (`heroes-map`): a pannable adventure map. Roads connect your spaces’ towns, and agents appear as mounted heroes whose positions reflect their work. Click a town to select its space or a rider to open its terminal.

## Install

Copy `layouts/*` into `~/.config/herdr-app/layouts/`, `themes/heroes.json` into `~/.config/herdr-app/themes/` and `mods/heroes/` into `~/.config/herdr-app/mods/`, then run `herdr-app check ~/.config/herdr-app/mods/heroes` and switch with the palette command "Switch to Heroes layout".

The hero window runs `python3 mods/heroes/agent_stats.py`, which reads Claude Code (`~/.claude/projects`) and Codex (`~/.codex/sessions`) session logs on your machine to show model and usage. These session details are read locally.

Use **Usage** in the top bar to toggle the Agent Usage panel. Selecting a hero in the terminal roster opens its usage. Selecting one on the map returns to its terminal and preserves your panel choice. Choose **Hero** for subscription windows associated with that hero, or **All** for accounts on this machine. The panel uses the optional [Herdr Agent Usage collector](https://github.com/senna-lang/herdr-agent-usage/tree/main/app). It reads local agent state and can query providers using their existing CLI logins. Heroes disables browser-cookie lookup for these requests.

Claude Code rate limits come from its status line: set `"statusLine": {"type": "command", "command": "python3 ~/.config/herdr-app/mods/heroes/claude_limits.py"}` in `~/.claude/settings.json` to save them to `~/.claude/heroes-rate-limits.json`.

See [RECIPE.md](RECIPE.md) for the full description.
