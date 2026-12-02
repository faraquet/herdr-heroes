# Heroes for Herdr

Two [Herdr](https://herdr.dev) layouts in the style of a classic fantasy strategy game, sharing one mod:

- **Heroes** (`heroes`): your terminals inside a gold-framed map window. Agents are heroes, spaces are towns, and agent counts show as resources. A sidebar hero window shows the focused agent's model, context, usage, branch and last prompt.
- **Kingdom Map** (`heroes-map`): a pannable adventure map. Roads connect your spaces’ towns, and agents appear as mounted heroes whose positions reflect their work. Click a town to select its space or a rider to open its terminal.

## Install

Copy `layouts/*` into `~/.config/herdr-app/layouts/`, `themes/heroes.json` into `~/.config/herdr-app/themes/` and `mods/heroes/` into `~/.config/herdr-app/mods/`, then run `herdr-app check ~/.config/herdr-app/mods/heroes` and switch with the palette command "Switch to Heroes layout".

The hero window runs `python3 mods/heroes/agent_stats.py`, which reads Claude Code (`~/.claude/projects`) and Codex (`~/.codex/sessions`) session logs on your machine to show model and usage. Nothing is sent anywhere.

Claude Code rate limits come from its status line: set `"statusLine": {"type": "command", "command": "python3 ~/.config/herdr-app/mods/heroes/claude_limits.py"}` in `~/.claude/settings.json` to save them to `~/.claude/heroes-rate-limits.json`.

See [RECIPE.md](RECIPE.md) for the full description.
