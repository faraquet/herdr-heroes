# Heroes

Two Herdr layouts in the style of a classic fantasy strategy game, sharing one mod. **Heroes** (`heroes`) is the adventure screen: your terminals inside a gold-framed map window, with leather panels and brass trim. Each agent is a hero with a pixel-art portrait, and each space is a town. **Kingdom Map** (`heroes-map`) is the overview: a wooded adventure map where roads connect the spaces’ towns and mounted heroes represent live agents.

## What you see

### Heroes (`layouts/heroes.json`)

From top to bottom:

- **Title bar, 42px.** Brown leather texture (`img/leather.jpg`), and you can drag the window by it. The macOS window buttons sit at 14,14, so the bar starts 80px in on macOS (not in fullscreen) and 8px in elsewhere.
  - **One button per tab, sized to its title:** the agent's portrait (22px), a status light (an 8px dot), the program icon (16px), then the agent's name in Georgia 14. Titles shorten with "…" only when the row runs out of space. The strip scrolls horizontally once tabs reach their minimum widths. The name is `#f4f0e0` on the active tab, `#c8c0a0` on the others. A tab without an agent shows a town thumbnail and the tab's name instead.
  - The active tab has a close button for its focused pane. Split tabs also have an expand or restore button.
  - **A square `+` button** opens the New Agent picker.
  - **Files, Changes and Usage toggles,** on the right.
- **The realm row.** You can drag the boundary between the map and the side panel. Left to right:
  - **The map window:** a layered brass frame around the active tab's panes.
    - The pane border is `#8a6a30`, and `#eed699` on the focused pane.
    - There's a 6px gap between panes, and unfocused panes are dimmed by 25%.
  - **Side panel `panel`:** a stack for Agent Usage, Files and Changes. It starts hidden, 368px wide, and you can drag it between 280px and 900px.
  - **Sidebar, 252px, a fixed width:**
    - **Minimap (180px)** in a 240px gilt compass frame. It projects the same terrain, roads, towns, heroes and camera bounds as the adventure map.
    - **Hero list:** five visible slots in an 82px column, each displaying the game’s complete 48×32 roster portrait. Each castle's heroes sit inside one frame, light gold `#eed699` for the active space and `#705537` for the others, so different spaces never share a frame.
    - **A red command panel, 81px wide, with four paired rows and full-width Next Hero and End Turn rows. Both roster columns align with its top and bottom edges.**
    - **Town list:** five visible slots in a 59px column.
    - **Hero window** for the focused agent:
      - its portrait beside the agent name, program, status and four compact readouts for context, output, session duration and agents in the space
      - its full title on hover and a scrollable detail list
      - Model, Context, Output, Codex rate limits, Mode, Branch, Folder, Quarters (space / tab), Marching (how long it has been working) and Session (when it started)
      - "Last orders": its last prompt

### Kingdom Map (`layouts/heroes-map.json`)

- **Map bar, 42px:** a "Kingdom Overview" plate, then one chip per status ("Awaits reply", "On the march", "By the treasure", "In town") with a tooltip showing its count.
- **Same as Heroes:** the gold frame and sidebar. The map takes the place of the terminals inside the frame, and there is no Files/Changes panel. Click the compass frame to go back to Heroes.
- Each space has a town with a gate on the road network. Together the spaces determine the size of the world. Forests, ponds and ridges occupy clear tiles outside roads and settlements.
- Working riders follow the roads between their town, sawmill, ore pit, camp, treasure and well. They pause at landmarks. A rider stops in place when its agent waits for input and resumes from that spot when work continues. Each hero has its own pennant color, shared with its compass marker and right-hand portrait bar. All three turn red while Herdr reports `blocked` and return to the hero’s color when the wait ends. A waiting rider’s bubble shows its reported message or the question visible on its terminal screen. Hover for the full text or click to open the terminal. If the agent supplies no recognizable prompt, the bubble shows its waiting state. A rider that finishes while you are away shows a clickable “Ready for review” bubble until you view its terminal. Hover a rider for its name and orders, or click it to focus its terminal. Click a town to select its space.
- Drag or scroll to pan, use the map bar's zoom buttons to change scale, or click the compass map to center the camera. The compass frame and Kingdom Overview button return to terminals.

Colors: wood `#39291e`, leather `#302119` / `#594034` / `#211710`, gold `#bc9959` / `#eed699` / `#705537`, text `#f4f0e0` / `#c8c0a0` / `#8a8268`. Every label is in Georgia.

## How it behaves

- **Status lights:** working `#e8b030`, blocked `#e8402a` (pulsing between 45% and 100% opacity over 900ms), done `#68c040`, idle `#8a7a60`.
- **Hero slot bars:** the left strip is solid green while working, red while waiting for a reply, yellow when finished and awaiting review, and gray while idle. The right bar uses the hero’s pennant color and always fills the portrait height.
- **Labels:** working is "On the march", blocked "Awaits orders", done "Victorious", idle "Resting".
- **Hero slots and map riders:** clicking focuses that agent (`agent.focus`). On the map, clicking also switches to Heroes.
- **Map towns and town slots:** clicking selects that space (`space.select`).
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

- Selecting a hero focuses its terminal and preserves your panel choice. The Hero filter follows the focused agent. All shows local accounts. The panel refreshes every 15 seconds while visible.
- **Files, Changes and Usage:** each toggle shows its child of the `panel` stack, or hides the panel.
- **Hero window:** refreshes every 5 seconds from the focused agent's own session log.
- **Lists:** every list calls `setAgentOrder`, so `agent.next` follows what's on screen.

## Built from

- **Layouts:**
  - Each is a root `column` with `titlebar: "none"`, theme `heroes`, `ui_font: "Georgia"` and `resizable: false`.
  - Heroes' `realm` row is `resizable: true`, with a transparent 4px divider that turns `#eed699` on hover or drag. The sidebar is pinned with `min` = `max` = 252.
  - The terminals are a `{ "tab": "active" }` block with the tab bar above the pane frames.
- **One mod, `heroes`,** with these roles through `props.role`: `tabs`, `rollover`, `sidebar`, `frame` (`props.side`: top/left/right/bottom), `map` and `map-bar`.
- **The mod's palette commands:** "Switch to Heroes layout" and "Kingdom Overview".
- **Shipped mods used:** `files`, `changes`, `new-menu`.
- **herdr API used:** `agents`, `spaces`, `panes`, `focused`, `layout`, `shared`, `window`, `run`, `openOverlay`, `setAgentOrder`, `exec`, `appHome`, `home`.
- **Programs:** `python3 mods/heroes/agent_stats.py '<json>'`, run with `exec` every 5 seconds for the agent shown in the hero window.
  - **Claude Code:** it reads the tail of `~/.claude/projects/<cwd with non-alphanumerics as ->/*.jsonl`. It picks the file whose latest `ai-title` matches the terminal title. From that file it takes the model, the last request's tokens (input + cache creation + cache read), output tokens, permission mode, git branch, last prompt and first timestamp.
  - **Codex:** it reads the newest `~/.codex/sessions/*/*/*/*.jsonl` from the last 7 days whose `session_meta.cwd` matches. From it it takes the `turn_context` model and approval policy, `token_count` usage, `model_context_window` and `rate_limits`.
- **Art** (`mods/heroes/img/`):
  - 25 original Heroes III portraits from the [hero portrait gallery](https://homm.fandom.com/wiki/Hero_portraits), distributed here from the [Heroes III wiki](https://heroes.thelazy.net/index.php/Hero_portraits). An agent’s address determines its portrait.
  - Six town factions share the same adventure-map sprites across the map, tabs and town roster
  - 11 buttons
  - leather texture, brass rivets and compass artwork
  - Terrain pieces, road junctions, [adventure-map towns](https://heroes.thelazy.net/index.php/Town), and [mounted hero sprites](https://heroes.thelazy.net/index.php/Adventure_map_hero_sprites) in `img/field/`.

  - Map scenery uses Heroes III adventure-map sprites for the [windmill](https://heroes.thelazy.net/index.php/Windmill), [campfire](https://heroes.thelazy.net/index.php/Campfire), [swan pond](https://heroes.thelazy.net/index.php/Swan_Pond), [obelisk](https://heroes.thelazy.net/index.php/Obelisk), [faerie ring](https://heroes.thelazy.net/index.php/Faerie_Ring), and [watering hole](https://heroes.thelazy.net/index.php/Watering_Hole).

## Watch out

- **Reads outside the mod folder:** the hero window runs `python3` and reads Claude Code and Codex session logs in your home folder. Without `python3`, those rows simply don't show.
- **Matching sessions:**
  - Claude Code sessions are matched by title. If a session hasn't written an `ai-title` yet, or the terminal title differs, it gets no details.
  - Two Codex agents in the same folder both show the newer session's numbers.
  - Claude Code's rate limits aren't in its logs, so only Codex shows a limit.
- **Panel border:** the realm row has to stay resizable for the panel to drag. Without the sidebar's `min`/`max`, the boundary next to the sidebar would drag too.

## Done when

- `herdr-app check mods/heroes` passes.
- `layout.switch {name: "heroes"}` shows the framed terminals and sidebar. Dragging the map/panel boundary resizes the Files/Changes panel between 280px and 900px, and the sidebar stays 252px.
- Focusing a Claude Code or Codex agent fills in Model and Context in the hero window within 5 seconds.
- Switching to `heroes-map` shows a settlement per space and a rider per agent. Clicking a rider focuses that agent and returns to Heroes.
- In the sidebar, the active space's heroes are framed in light gold, and no frame holds heroes from two spaces.
