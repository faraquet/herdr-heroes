# Heroes for Herdr

Two [Herdr](https://herdr.dev) layouts in the style of a classic fantasy strategy game, sharing one mod:

- **Heroes** (`heroes`): your terminals inside a gold-framed map window. Agents are heroes, spaces are towns, and agent counts show as resources. A sidebar hero window shows the focused agent's model, context, usage, branch and last prompt.
- **Kingdom Map** (`heroes-map`): one castle per space (up to 5), each listing its agents and their status.

## Install

Copy `layouts/*.json` into `~/.config/herdr-app/layouts/` and `mods/heroes/` into `~/.config/herdr-app/mods/`, then run `herdr-app check ~/.config/herdr-app/mods/heroes` and switch with the palette command "Switch to Heroes layout".

The hero window runs `python3 mods/heroes/agent_stats.py`, which reads Claude Code (`~/.claude/projects`) and Codex (`~/.codex/sessions`) session logs on your machine to show model and usage. Nothing is sent anywhere.

See [RECIPE.md](RECIPE.md) for the full description.
