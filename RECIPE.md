# Heroes

Two Herdr layouts in the style of a classic fantasy strategy game, sharing one mod. **Heroes** (`heroes`) is the adventure screen: your terminals inside a gold-framed map window, with wooden bars and a leather sidebar. Each agent is a hero with a pixel-art portrait, each space is a town, and agent counts show as resources. **Kingdom Map** (`heroes-map`) is the overview: a pixel-art meadow with one castle per space, and each castle's agents listed under it.

## What you see

### Heroes (`layouts/heroes.json`)

From top to bottom:

- **Title bar, 42px.** Wood texture (`img/wood-tex.png`), and you can drag the window by it. The macOS window buttons sit at 14,14, so the bar starts 80px in on macOS (not in fullscreen) and 8px in elsewhere.
  - **Kingdom button:** a town thumbnail and the space name in bold Georgia 14 `#f0d888`.
  - **One button per tab, at most 260px wide:** the agent's portrait (22px), a status light (an 8px dot), the program icon (16px), then the agent's name in Georgia 14. The name is cut off with "…" and is `#f4f0e0` on the active tab, `#c8c0a0` on the others. A tab without an agent shows a town thumbnail and the tab's name instead.
  - **Recruit button:** opens a new tab.
  - **Tavern "New Agent" button.**
  - **Files and Changes toggles,** on the right.
- **The realm row.** You can drag the boundary between the map and the side panel. Left to right:
  - **The map window:** a 10px gold frame around the active tab's panes.
    - Each pane has a 32px header from the `pane` role: portrait, nameplate with the status, zoom and close.
    - The pane border is `#8a6a30`, and `#f0d888` on the focused pane.
    - There's a 6px gap between panes, and unfocused panes are dimmed by 25%.
    - A 24px "rollover" strip under the frame names what has focus.
  - **Side panel `panel`:** a stack of the shipped `files` and `changes` mods. It's hidden at first, 368px wide, and you can drag it between 280px and 900px.
  - **Sidebar, 252px, a fixed width:**
    - **Minimap (144px)** in a compass frame (N/S/W/E). It shows up to 9 towns and marks the active space.
    - **Hero list:** one 60×42 slot per agent. Each castle's heroes sit inside one frame, light gold `#f0d888` for the active space and `#6a4a1c` for the others, so different spaces never share a frame.
    - **A 2×5 grid of 40px buttons.**
    - **Town list:** one 68×42 slot per space.
    - **Hero window** for the focused agent:
      - its portrait, its program and app, and its status
      - its full title, wrapped
      - Model, Context, Output, Codex rate limits, Mode, Branch, Folder, Quarters (space / tab), Marching (how long it has been working) and Session (when it started)
      - "Last orders": its last prompt
- **Resources bar, 34px.** Each count has a resource icon:
  - Wood: spaces
  - Mercury: working
  - Ore: tabs
  - Sulfur: idle
  - Crystal: blocked
  - Gems: done
  - Gold: live terminals

  The right end shows "Month: M, Week: W, Day: D" and the clock.

### Kingdom Map (`layouts/heroes-map.json`)

- **Map bar, 42px:** a "Kingdom Overview" plate, then one chip per status ("At the hut", "At the mine", "By the treasure", "In the castle") with a tooltip showing its count.
- **Same as Heroes:** the gold frame, rollover strip, sidebar and resources bar. The map takes the place of the terminals inside the frame, and there is no Files/Changes panel. Click the minimap to go back to Heroes.
- **Map:** `img/map-roads.png` (400×224 art, drawn at 4× in the file), scaled to cover the area and centered. It's a meadow with winding dirt roads, a pine forest edge and snowy mountain corners.
- **Castles:** up to 5 spaces, one castle each, in a centered grid of 3 per row with 24px gaps. Every castle is the same size, 256×192, and they use `town-castle`, `town-tower` and `town-forest` in turn.
  - Under each castle is a banner with the space name in bold Georgia 15 `#f0d888`. The active space's banner has a light gold border.
  - Under the banner is one 32px row per agent, 300px wide and styled like the tabs: portrait, status light, program icon and a name cut off with "…".
  - Rows that don't fit collapse into "+N more in the garrison".

Colors: wood `#2e1c0e`, leather `#3b2612` / `#5c3d1c` / `#22150a`, gold `#c8a050` / `#f0d888` / `#6a4a1c`, text `#f4f0e0` / `#c8c0a0` / `#8a8268`. Every label is in Georgia.

## How it behaves

- **Status lights:** working `#e8b030`, blocked `#e8402a` (pulsing between 45% and 100% opacity over 900ms), done `#68c040`, idle `#8a7a60`.
- **Hero slot bars:** the green bar on the left is 38px while the agent is working or done, 10px while it's idle, and red while it's blocked. The blue bar on the right is 38px when the agent's terminal has focus and 20px when it doesn't.
- **Labels:** working is "On the march", blocked "Awaits orders", done "Victorious", idle "Resting".
- **Hero slots and map rows:** clicking focuses that agent (`agent.focus`). On the map, clicking also switches to Heroes.
- **Banners and town slots:** clicking selects that space (`space.select`).
- **Tab buttons:** clicking selects the tab (`tab.select`).
- **Buttons:**

  | Button | Command |
  |---|---|
  | Underground | `space.next` |
  | Quest Log | `app.palette` |
  | Sleep | `tab.settle` |
  | Next Hero | `agent.next` |
  | Recruit | `tab.new` |
  | Cast Spell | `pane.split` right |
  | Adventure Options | `pane.zoom` |
  | System | `app.settings` |
  | Tavern | the `new-menu` popup |
  | End Turn | `tab.next` |

- **Minimap:** clicking switches between the two layouts (`layout.switch`); its tooltip says "Kingdom Overview" or "Back to the adventure".
- **Files and Changes:** each toggle shows its child of the `panel` stack, or hides the panel.
- **Hero window:** refreshes every 5 seconds from the focused agent's own session log.
- **Lists:** every list calls `setAgentOrder`, so `agent.next` follows what's on screen.

## Built from

- **Layouts:**
  - Each is a root `column` with `titlebar: "none"`, theme `heroes`, `ui_font: "Georgia"` and `resizable: false`.
  - Heroes' `realm` row is `resizable: true`, with a transparent 4px divider that turns `#f0d888` on hover or drag. The sidebar is pinned with `min` = `max` = 252.
  - The terminals are a `{ "tab": "active" }` block whose `pane.header` is the mod's `pane` role.
- **One mod, `heroes`,** with these roles through `props.role`: `tabs`, `pane`, `rollover`, `sidebar`, `resources`, `frame` (`props.side`: top/left/right/bottom), `map` and `map-bar`.
- **The mod's palette commands:** "Switch to Heroes layout" and "Kingdom Overview".
- **Shipped mods used:** `files`, `changes`, `new-menu`.
- **herdr API used:** `agents`, `spaces`, `panes`, `terminals`, `focused`, `layout`, `shared`, `window`, `run`, `openOverlay`, `setAgentOrder`, `exec`, `appHome`, `home`.
- **Programs:** `python3 mods/heroes/agent_stats.py '<json>'`, run with `exec` every 5 seconds for the agent shown in the hero window.
  - **Claude Code:** it reads the tail of `~/.claude/projects/<cwd with non-alphanumerics as ->/*.jsonl`. It picks the file whose latest `ai-title` matches the terminal title. From that file it takes the model, the last request's tokens (input + cache creation + cache read), output tokens, permission mode, git branch, last prompt and first timestamp.
  - **Codex:** it reads the newest `~/.codex/sessions/*/*/*/*.jsonl` from the last 7 days whose `session_meta.cwd` matches. From it it takes the `turn_context` model and approval policy, `token_count` usage, `model_context_window` and `rate_limits`.
- **Art** (`mods/heroes/img/`):
  - 25 hero portraits, `hero-0..24`; an agent's portrait is a hash of its address
  - 3 towns
  - 7 resources
  - 11 buttons
  - the wood texture
  - the map

## Watch out

- **Reads outside the mod folder:** the hero window runs `python3` and reads Claude Code and Codex session logs in your home folder. Without `python3`, those rows simply don't show.
- **Matching sessions:**
  - Claude Code sessions are matched by title. If a session hasn't written an `ai-title` yet, or the terminal title differs, it gets no details.
  - Two Codex agents in the same folder both show the newer session's numbers.
  - Claude Code's rate limits aren't in its logs, so only Codex shows a limit.
- **Map:** it shows only the first 5 spaces. A castle shows as many rows as fit its share of the height (at least 1).
- **Art scaling:** keep town art at whole multiples of 64×48 (the castles are 4×) so the pixels stay sharp.
- **Panel border:** the realm row has to stay resizable for the panel to drag. Without the sidebar's `min`/`max`, the boundary next to the sidebar would drag too.

## Done when

- `herdr-app check mods/heroes` passes.
- `layout.switch {name: "heroes"}` shows the framed terminals, sidebar and resources bar. Dragging the map/panel boundary resizes the Files/Changes panel between 280px and 900px, and the sidebar stays 252px.
- Focusing a Claude Code or Codex agent fills in Model and Context in the hero window within 5 seconds.
- Switching to `heroes-map` shows one same-size castle per space (up to 5), each listing exactly that space's agents with their status lights. Clicking a row focuses that agent and returns to Heroes.
- In the sidebar, the active space's heroes are framed in light gold, and no frame holds heroes from two spaces.
