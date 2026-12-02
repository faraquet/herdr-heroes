// Heroes: an adventure-screen layout for Herdr, after classic fantasy
// strategy games: brown wood chrome with gold trim, leather panels. One mod,
// in roles:
//   tabs       top bar: the kingdom (space) and its tabs
//   pane       a pane's header: portrait, nameplate, orders, zoom/close
//   rollover   the strip under the map: what has focus
//   sidebar    minimap in a compass frame; hero list | buttons | town list;
//              the hero status window: title, model, usage, branch
//   resources  bottom bar: counts as resources, the date and clock
//   frame      one edge of the gold frame around the map (props.side)
// The leather behind the bars is the layout's node background
// (img/leather.jpg); the mod draws on top of it.

import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import {
  agents,
  appHome,
  exec,
  focused,
  home,
  layout,
  openOverlay,
  panes,
  props,
  run,
  setAgentOrder,
  shared,
  spaces,
  terminals,
  window,
} from "herdr";

const A = "mods/heroes/img";
const C = {
  slot: "#050302",
  wood: "#39291e",
  woodDark: "#160c05",
  teal: "#302119",
  tealLight: "#594034",
  tealDark: "#211710",
  gold: "#bc9959",
  goldLight: "#eed699",
  goldDark: "#705537",
  white: "#f4f0e0",
  muted: "#c8c0a0",
  dim: "#8a8268",
  mana: "#2f5fe0",
  move: "#38b030",
  working: "#e8b030",
  blocked: "#e8402a",
  done: "#68c040",
  idle: "#8a7a60",
  player: "#d83a2c",
  neutral: "#b8b4a8",
  viewport: "#e87870",
  medal: "#e8c870",
};
const SERIF = "Georgia";
const HEROES = 25;
const TOWNS = ["castle", "tower", "forest"];
const SIDEBAR_WIDTH = 240;
const ROSTER_ROWS = 5;
const TAB_MAX_W = 260;
const TILE = 40;
const MINI = 144;
const MINI_SCALE = 180 / MINI;
const FRAME = 10;
const MINI_TOWNS = [
  [32, 30], [108, 38], [70, 76], [28, 110], [112, 108],
  [72, 20], [20, 70], [124, 74], [74, 124],
];
const MINI_RING = [
  [-11, 0], [11, 0], [0, -10], [0, 10], [-11, 9], [11, 9], [-11, -9], [11, -9],
];
const ORDERS = {
  working: "On the march",
  blocked: "Awaits orders",
  done: "Victorious",
  idle: "Resting",
};

function heroIndex(address) {
  let h = 7;
  for (const ch of String(address ?? "")) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % HEROES;
}

function portrait(address, size) {
  return image(`${A}/hero-${heroIndex(address)}.png`)
    .w(size)
    .h(size)
    .flex_none();
}

function statusColor(s) {
  return C[s] ?? C.idle;
}

function pulse(el, status) {
  return status === "blocked"
    ? el.loop("opacity", { from: 0.45, to: 1, period: 900 })
    : el;
}

function bevel(el, hot) {
  return el.border_1().border_color(hot ? C.goldLight : C.gold);
}

function rivet() {
  return image(`${A}/boss.png`).size(12).flex_none();
}

function tokens(n) {
  return n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : `${(n / 1e3).toFixed(1)}k`;
}

function span(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 60) return `${m}m`;
  if (m < 1440) return `${Math.floor(m / 60)}h ${m % 60}m`;
  return `${Math.floor(m / 1440)}d ${Math.floor((m % 1440) / 60)}h`;
}

function resetTime(ms) {
  const d = new Date(ms);
  const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  if (ms - Date.now() < 86400000) return time;
  return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()]} ${time}`;
}

function agentName(a) {
  const title = (a.title || "").replace(/^\[ [!.] \]\s*/, "").trim();
  return a.pane_name || title || a.program?.name || a.address;
}

function stop(_e, cx) {
  cx.stop_propagation();
}

function tile(id, icon, tip, action, wide) {
  return bevel(
    div()
      .id(id)
      .w(wide ? TILE * 2 + 1 : TILE)
      .h_full()
      .flex_none()
      .flex()
      .items_center()
      .justify_center()
      .bg("#631d16")
      .cursor_pointer()
      .tooltip(tip)
      .hover((s) => s.border_color(C.goldLight).bg(C.tealLight))
      .on_mouse_down("left", stop)
      .on_click(action)
      .child(image(`${A}/command-${icon}.png`).w_full().h_full()),
  );
}

function arrow(id, up, enabled, action) {
  return bevel(
    div()
      .id(id)
      .h(16)
      .w_full()
      .flex()
      .items_center()
      .justify_center()
      .bg(C.teal)
      .text_size(10)
      .text_color(enabled ? C.goldLight : C.goldDark)
      .when(enabled, (el) =>
        el
          .cursor_pointer()
          .hover((s) => s.bg(C.tealLight))
          .on_click(action),
      )
      .child(up ? "▲" : "▼"),
  );
}

function emptySlot() {
  return bevel(div().size_full().min_h(0).overflow_hidden().bg(C.woodDark))
    .border_color(C.goldDark)
    .child(image(`${A}/empty-slot.png`).size_full());
}

function hireHero() {
  openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 });
}

function townThumb(index, w, h) {
  return div()
    .w(w)
    .h(h)
    .flex_none()
    .overflow_hidden()
    .bg(C.slot)
    .child(
      image(`${A}/town-view-${TOWNS[index % TOWNS.length]}.png`)
        .w(w)
        .h((w * 3) / 4)
        .mt(-(((w * 3) / 4 - h) / 2)),
    );
}

function findNode(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

function panelButton(id, label, icon, panel, body) {
  const on = Boolean(panel && !panel.hidden && body?.active === id);
  return bevel(
    h_flex()
      .id(`panel-${id}`)
      .h(28)
      .px(8)
      .gap(6)
      .items_center()
      .flex_none()
      .cursor_pointer()
      .bg(on ? C.tealLight : C.teal)
      .hover((s) => s.border_color(C.goldLight).bg(C.tealLight))
      .tooltip(on ? `Close ${label}` : `Open ${label}`)
      .on_mouse_down("left", stop)
      .on_click(() => {
        if (on) run("layout.hide", { id: "panel" });
        else {
          run("layout.select", { stack: "panel-body", child: id });
          run("layout.show", { id: "panel" });
        }
      })
      .child(
        svg(icon)
          .size(14)
          .text_color(on ? C.goldLight : C.muted),
      )
      .child(
        div()
          .font_family(SERIF)
          .font_bold()
          .text_size(13)
          .text_color(on ? C.white : C.muted)
          .child(label),
      ),
    on,
  );
}

class Tabs {
  render() {
    const w = window();
    const root = layout();
    const panel = findNode(root, "panel");
    const body = findNode(root, "panel-body");
    const enabled = shared("workspace.panels") ?? ["files", "changes"];
    const all = spaces();
    const spaceIndex = Math.max(
      0,
      all.findIndex((s) => s.active),
    );
    const space = all[spaceIndex];
    const tabs = space?.tabs ?? [];
    const crew = agents();
    const rule = (light) =>
      div()
        .h(1)
        .w_full()
        .flex_none()
        .bg(light ? C.goldLight : C.goldDark);
    return v_flex()
      .size_full()
      .child(
        h_flex()
          .flex_1()
          .min_h(0)
          .items_center()
          .gap(6)
          .pr(8)
          .pl(w?.platform === "macos" && !w.fullscreen ? 80 : 8)
          .child(rivet())
          .child(
            bevel(
              h_flex()
                .id("kingdom")
                .h(28)
                .pr(12)
                .gap(8)
                .items_center()
                .flex_none()
                .bg(C.woodDark)
                .cursor_pointer()
                .tooltip("Next kingdom")
                .on_mouse_down("left", stop)
                .on_click(() => run("space.next", {}))
                .child(townThumb(spaceIndex, 36, 24))
                .child(
                  div()
                    .font_family(SERIF)
                    .font_bold()
                    .text_size(14)
                    .text_color(C.goldLight)
                    .child(space?.name ?? "Herdr"),
                ),
            ),
          )
          .child(div().w(2).h(24).flex_none().bg(C.goldDark))
          .children(
            tabs.map((t) => {
              const label = t.named ? t.name : `Tab ${t.index + 1}`;
              const lead = crew.find((a) => a.tab === t.id);
              const program = lead?.program;
              return bevel(
                h_flex()
                  .id(`tab-${t.id}`)
                  .h(30)
                  .max_w(TAB_MAX_W)
                  .px(4)
                  .gap(6)
                  .items_center()
                  .flex_none()
                  .cursor_pointer()
                  .bg(t.active ? C.tealLight : C.teal)
                  .hover((s) => s.border_color(C.goldLight).bg(C.tealLight))
                  .when(Boolean(lead), (el) =>
                    el.tooltip(
                      `${agentName(lead)} · ${label} · ${ORDERS[lead.status] ?? lead.status}`,
                    ),
                  )
                  .on_mouse_down("left", stop)
                  .on_click(() => run("tab.select", { id: t.id }))
                  .child(
                    div()
                      .size(22)
                      .flex_none()
                      .overflow_hidden()
                      .child(
                        lead
                          ? portrait(lead.address, 22)
                          : townThumb(spaceIndex, 28, 22).ml(-3),
                      ),
                  )
                  .when(Boolean(t.status), (el) =>
                    el.child(
                      pulse(
                        div()
                          .size(8)
                          .flex_none()
                          .rounded(8)
                          .border_1()
                          .border_color("#000")
                          .bg(statusColor(t.status)),
                        t.status,
                      ),
                    ),
                  )
                  .when(Boolean(program?.icon), (el) =>
                    el.child(
                      program.tint
                        ? svg(program.icon)
                            .size(16)
                            .flex_none()
                            .text_color(C.goldLight)
                        : image(program.icon).size(16).flex_none(),
                    ),
                  )
                  .child(
                    div()
                      .min_w(0)
                      .truncate()
                      .font_family(SERIF)
                      .text_size(14)
                      .text_color(t.active ? C.white : C.muted)
                      .child(lead ? agentName(lead) : label),
                  ),
                t.active,
              );
            }),
          )
          .child(
            bevel(
              h_flex()
                .id("tab-agent")
                .h(28)
                .pl(2)
                .pr(10)
                .gap(6)
                .items_center()
                .flex_none()
                .bg(C.teal)
                .cursor_pointer()
                .hover((s) => s.border_color(C.goldLight).bg(C.tealLight))
                .tooltip("Tavern: hire a new agent")
                .on_mouse_down("left", stop)
                .on_click(hireHero)
                .child(image(`${A}/command-tavern.png`).size(24))
                .child(
                  div()
                    .font_family(SERIF)
                    .font_bold()
                    .text_size(13)
                    .text_color(C.goldLight)
                    .child("New Agent"),
                ),
            ),
          )
          .child(div().flex_1())
          .when(Boolean(panel) && enabled.includes("files"), (el) =>
            el.child(
              panelButton("files", "Files", "mods/files/file.svg", panel, body),
            ),
          )
          .when(Boolean(panel) && enabled.includes("changes"), (el) =>
            el.child(
              panelButton(
                "changes",
                "Changes",
                "mods/changes/changes.svg",
                panel,
                body,
              ),
            ),
          )
          .child(rivet()),
      )
      .child(rule(false))
      .child(rule(true));
  }
}

function headerButton(id, glyph, tip, color, action) {
  return bevel(
    div()
      .id(id)
      .size(22)
      .flex_none()
      .flex()
      .items_center()
      .justify_center()
      .bg(C.teal)
      .text_size(12)
      .text_color(color)
      .cursor_pointer()
      .tooltip(tip)
      .hover((s) => s.border_color(C.goldLight).bg(C.tealLight))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => {
        cx.stop_propagation();
        action();
      })
      .child(glyph),
  );
}

function paneTitle(p) {
  if (!p) return "";
  if (p.name) return p.name;
  if (p.mod) return p.mod;
  if (p.program && !p.program.shell) return p.program.icon ? "" : p.program.name;
  return (p.cwd ?? "").replace(/^\/Users\/[^/]+/, "~");
}

class PaneHeader {
  render() {
    const id = props()?.pane;
    const p = panes().find((x) => x.pane === id);
    const isAgent = Boolean(p?.status);
    const on = Boolean(p?.focused);
    return v_flex()
      .id(`ph-${id}`)
      .size_full()
      .bg(on ? C.wood : C.woodDark)
      .on_click(() => run("pane.focus", { pane: id }))
      .child(
        div()
          .h(1)
          .w_full()
          .flex_none()
          .bg(on ? C.goldLight : C.gold),
      )
      .child(div().h(1).w_full().flex_none().bg(C.goldDark))
      .child(
        h_flex()
          .flex_1()
          .min_h(0)
          .items_center()
          .gap(6)
          .px(6)
          .child(rivet())
          .child(
            isAgent
              ? bevel(
                  div().size(24).flex_none().overflow_hidden().bg(C.slot),
                  on,
                ).child(portrait(p.terminal, 24))
              : div().w(24).flex_none(),
          )
          .child(
            isAgent
              ? pulse(
                  div()
                    .size(9)
                    .flex_none()
                    .rounded(9)
                    .border_1()
                    .border_color("#000")
                    .bg(statusColor(p.status)),
                  p.status,
                )
              : div().w(9).flex_none(),
          )
          .child(
            h_flex()
              .flex_1()
              .min_w(0)
              .justify_center()
              .child(
                bevel(
                  h_flex()
                    .h(22)
                    .min_w(0)
                    .px(16)
                    .gap(8)
                    .items_center()
                    .bg(on ? C.tealLight : C.teal),
                  on,
                )
                  .when(Boolean(p?.program?.icon && !p.program.shell), (el) =>
                    el.child(
                      div()
                        .id(`ph-icon-${id}`)
                        .flex_none()
                        .tooltip(p.program.name)
                        .child(
                          p.program.tint
                            ? svg(p.program.icon)
                                .size(16)
                                .text_color(C.goldLight)
                            : image(p.program.icon).size(16),
                        ),
                    ),
                  )
                  .when(Boolean(paneTitle(p)), (el) =>
                    el.child(
                      div()
                        .truncate()
                        .font_family(SERIF)
                        .font_bold()
                        .text_size(13)
                        .text_color(on ? C.white : C.muted)
                        .child(paneTitle(p)),
                    ),
                  )
                  .when(isAgent, (el) =>
                    el.child(
                      div()
                        .flex_none()
                        .font_family(SERIF)
                        .italic()
                        .text_size(11)
                        .text_color(statusColor(p.status))
                        .child(ORDERS[p.status] ?? p.status),
                    ),
                  ),
              ),
          )
          .child(div().w(9).flex_none())
          .child(
            headerButton(
              `ph-zoom-${id}`,
              p?.zoomed ? "❐" : "□",
              p?.zoomed ? "Restore" : "Expand",
              C.goldLight,
              () => run("pane.zoom", { pane: id }),
            ),
          )
          .child(
            headerButton(`ph-close-${id}`, "✕", "Dismiss", C.blocked, () =>
              run("pane.close", { pane: id }),
            ),
          )
          .child(rivet()),
      )
      .child(div().h(1).w_full().flex_none().bg(C.goldDark))
      .child(
        div()
          .h(1)
          .w_full()
          .flex_none()
          .bg(on ? C.goldLight : C.gold),
      );
  }
}

class Rollover {
  render() {
    const f = focused();
    const p = panes().find((x) => x.pane === f?.pane);
    const a = agents().find((x) => x.address === f?.terminal);
    const text = a
      ? `${agentName(a)} · ${ORDERS[a.status] ?? a.status}`
      : p
        ? [paneTitle(p) || p.program?.name, p.branch].filter(Boolean).join(" · ")
        : "";
    return h_flex()
      .size_full()
      .items_center()
      .justify_center()
      .px(12)
      .bg(C.woodDark)
      .border_y(1)
      .border_color(C.gold)
      .child(
        div()
          .truncate()
          .font_family(SERIF)
          .text_size(13)
          .text_color(C.white)
          .child(text),
      );
  }
}

class Sidebar {
  init(_props, cx) {
    this.height = 800;
    this.heroTop = 0;
    this.townTop = 0;
    this.details = {};
    cx.timer.every(5000, (cx) => this.refreshDetails(cx));
    this.refreshDetails(cx);
  }

  heroSlot(a, selected) {
    return bevel(
      h_flex()
        .id(`hero-${a.address}`)
        .size_full()
        .min_h(0)
        .items_center()
        .bg(C.slot)
        .overflow_hidden()
        .cursor_pointer()
        .tooltip(
          `${agentName(a)} · ${a.space_name} / ${a.tab_name} · ${ORDERS[a.status] ?? a.status}`,
        )
        .on_click(() => run("agent.focus", { terminal: a.address }))
        .child(
          v_flex()
            .w(4)
            .h_full()
            .justify_end()
            .bg("#000")
            .child(
              pulse(
                div()
                  .w_full()
                  .h(38)
                  .bg(a.status === "blocked" ? C.blocked : C.move)
                  .when(a.status === "working", (el) =>
                    el.loop("height", { from: 0, to: 38, period: 3200 }),
                  ),
                a.status,
              ),
            ),
        )
        .child(
          div()
            .flex_1()
            .min_w(0)
            .h_full()
            .relative()
            .overflow_hidden()
            .child(portrait(a.address, 74).mt(-13))
            .when(Boolean(a.program?.icon), (el) =>
              el.child(
                div()
                  .absolute()
                  .right(1)
                  .bottom(1)
                  .size(16)
                  .flex()
                  .items_center()
                  .justify_center()
                  .bg("#000000b0")
                  .rounded(3)
                  .child(
                    a.program.tint
                      ? svg(a.program.icon).size(12).text_color(C.goldLight)
                      : image(a.program.icon).size(12),
                  ),
              ),
            ),
        )
        .child(
          v_flex().w(4).h_full().justify_end().bg(C.slot)
            .child(div().w_full().h(selected ? 38 : 18).bg(C.mana)),
        ),
      selected,
    );
  }

  townSlot(s, i) {
    return bevel(
      div()
        .id(`town-${s.id}`)
        .size_full()
        .min_h(0)
        .bg(C.slot)
        .overflow_hidden()
        .relative()
        .cursor_pointer()
        .tooltip(
          `${s.name}${s.branch ? ` · ${s.branch}` : ""} · ${s.tabs.length} tabs`,
        )
        .on_click(() => run("space.select", { id: s.id }))
        .child(
          image(`${A}/town-view-${TOWNS[i % TOWNS.length]}.png`)
            .size_full(),
        )
        .when(Boolean(s.status), (el) =>
          el.child(
            pulse(
              div()
                .absolute()
                .top(2)
                .right(2)
                .size(8)
                .rounded(8)
                .border_1()
                .border_color("#000")
                .bg(statusColor(s.status)),
              s.status,
            ),
          ),
        ),
      s.active,
    );
  }

  rosterColumn(items, top, setTop, key, width, slot) {
    const last = Math.max(0, items.length - ROSTER_ROWS);
    const start = Math.min(top, last);
    const visible = items.slice(start, start + ROSTER_ROWS);
    const scroll = (step) => (_e, cx) => {
      setTop(start + step);
      cx.notify();
    };
    return v_flex()
      .w(width)
      .h_full()
      .flex_none()
      .child(arrow(`${key}-up`, true, start > 0, scroll(-1)))
      .children(
        Array.from({ length: ROSTER_ROWS }, (_, i) =>
          div().flex_1().min_h(0).overflow_hidden().child(
            visible[i] ? slot(visible[i], start + i, visible, i) : emptySlot(),
          ),
        ),
      )
      .child(arrow(`${key}-down`, false, start < last, scroll(1)));
  }

  minimap() {
    return div()
      .size(SIDEBAR_WIDTH)
      .flex_none()
      .relative()
      .child(image(`${A}/compass.png`).size_full())
      .child(this.worldMap().absolute().left(30).top(32));
  }

  worldMap() {
    const at = (el, x, y, w, h) => el.absolute().left(x * MINI_SCALE).top(y * MINI_SCALE).w(w * MINI_SCALE).h(h * MINI_SCALE);
    const all = spaces();
    const crew = agents();
    const active = all.find((s) => s.active);
    const towns = all.slice(0, MINI_TOWNS.length).map((s, i) => {
      const [x, y] = MINI_TOWNS[i];
      return { s, x, y };
    });
    const kingdom = shared("layout") === "heroes-map";
    return div()
      .id("minimap")
      .size(MINI * MINI_SCALE)
      .relative()
      .cursor_pointer()
      .tooltip(kingdom ? "Back to the adventure" : "Kingdom Overview")
      .on_click(() =>
        run("layout.switch", { name: kingdom ? "heroes" : "heroes-map" }),
      )
      .overflow_hidden()
      .children(
        towns.map(({ s, x, y }) =>
          at(
            div()
              .id(`mini-town-${s.id}`)
              .cursor_pointer()
              .bg(s.active ? C.player : C.neutral)
              .border_1()
              .border_color("#000")
              .tooltip(`${s.name} · ${s.tabs.length} tabs`)
              .on_mouse_down("left", stop)
              .on_click((_e, cx) => {
                cx.stop_propagation();
                run("space.select", { id: s.id });
              }),
            x - 5,
            y - 4,
            10,
            8,
          ),
        ),
      )
      .children(
        towns.flatMap(({ s, x, y }) =>
          crew
            .filter((a) => a.space === s.id)
            .slice(0, MINI_RING.length)
            .map((a, j) => {
              const [dx, dy] = MINI_RING[j];
              return at(
                pulse(
                  div()
                    .id(`mini-hero-${a.address}`)
                    .cursor_pointer()
                    .bg(statusColor(a.status))
                    .border_1()
                    .border_color("#000")
                    .tooltip(
                      `${agentName(a)} · ${ORDERS[a.status] ?? a.status}`,
                    )
                    .on_mouse_down("left", stop)
                    .on_click((_e, cx) => {
                      cx.stop_propagation();
                      run("agent.focus", { terminal: a.address });
                    }),
                  a.status,
                ),
                x + dx - 3,
                y + dy - 3,
                6,
                6,
              );
            }),
        ),
      )
      .children(
        towns
          .filter(({ s }) => s === active)
          .map(({ x, y }) =>
            at(
              div().border_1().border_color(C.viewport),
              Math.max(0, Math.min(MINI - 44, x - 22)),
              Math.max(0, Math.min(MINI - 34, y - 17)),
              44,
              34,
            ),
          ),
      );
  }

  statusWindow(hero) {
    if (!hero) {
      const space = spaces().find((s) => s.active);
      return bevel(
        v_flex()
          .size_full()
          .min_h(0)
          .p(10)
          .gap(4)
          .items_center()
          .justify_center()
          .bg(C.teal)
          .child(
            div()
              .font_family(SERIF)
              .font_bold()
              .text_size(14)
              .text_color(C.goldLight)
              .child(space?.name ?? ""),
          )
          .child(
            div()
              .font_family(SERIF)
              .italic()
              .text_size(12)
              .text_color(C.muted)
              .child("No heroes in your service"),
          ),
      );
    }
    const info = this.details[hero.address];
    const tab = spaces()
      .find((s) => s.id === hero.space)
      ?.tabs.find((t) => t.id === hero.tab);
    const cwd = panes().find((p) => p.terminal === hero.address)?.cwd;
    const facts = [
      ["Model", info?.model],
      [
        "Context",
        info?.context &&
          (info.window
            ? `${tokens(info.context)} / ${tokens(info.window)} (${Math.round((info.context / info.window) * 100)}%)`
            : tokens(info.context)),
      ],
      ["Output", info?.output && `${tokens(info.output)} tokens`],
      ...(info?.limits ?? []).map((l) => [
        `${l.label} limit`,
        l.used != null &&
          `${Math.round(l.used)}% used${l.resets ? ` · resets ${resetTime(l.resets * 1000)}` : ""}`,
      ]),
      ["Mode", info?.mode],
      ["Branch", info?.branch],
      ["Folder", cwd && cwd.replace(home(), "~")],
      ["Quarters", `${hero.space_name} / ${hero.tab_name}`],
      [
        "Marching",
        hero.status === "working" && tab?.working_since
          ? span(Date.now() - tab.working_since)
          : null,
      ],
      [
        "Session",
        info?.started && `started ${span(Date.now() - Date.parse(info.started))} ago`,
      ],
    ].filter(([, value]) => value);
    const title = info?.title || agentName(hero);
    const members = agents().filter((a) => a.space === hero.space).length;
    const stats = [
      ["context", "Context used", info?.context != null
        ? (info.window ? `${Math.round(info.context / info.window * 100)}%` : tokens(info.context))
        : "–"],
      ["output", "Output tokens", info?.output != null ? tokens(info.output) : "–"],
      ["session", "Session duration", info?.started ? span(Date.now() - Date.parse(info.started)) : "–"],
      ["garrison", "Agents in this space", String(members)],
    ];
    return v_flex()
      .size_full()
      .min_h(0)
      .child(
        h_flex().flex_none().gap(3).items_start()
          .child(
            bevel(div().size(68).flex_none().overflow_hidden(), true)
              .child(portrait(hero.address, 68)),
          )
          .child(
            v_flex().flex_1().min_w(0)
              .child(
                div().id("hero-name").h(20).px(3).truncate()
                  .font_family(SERIF).text_size(14).text_color(C.white)
                  .tooltip(title).child(title),
              )
              .child(
                h_flex().h(16).px(3).items_center().gap(4)
                  .when(Boolean(hero.program?.icon), (el) => el.child(
                    hero.program.tint
                      ? svg(hero.program.icon).size(12).text_color(C.goldLight)
                      : image(hero.program.icon).size(12),
                  ))
                  .child(div().size(6).rounded(6).bg(statusColor(hero.status)))
                  .child(div().font_family(SERIF).text_size(11).text_color(C.muted)
                    .child(ORDERS[hero.status] ?? hero.status)),
              )
              .child(
                h_flex().w_full().children(stats.map(([icon, label, value]) =>
                  v_flex().id(`hero-stat-${icon}`).flex_1().min_w(0).items_center()
                    .bg(C.woodDark).border_1().border_color(C.goldDark)
                    .tooltip(`${label}: ${value}`)
                    .child(image(`${A}/stat-${icon}.png`).w(22).h(22))
                    .child(div().truncate().font_family(SERIF).text_size(11)
                      .text_color(C.white).child(value)),
                )),
              ),
          ),
      )
      .child(
        v_flex().id("hero-details").flex_1().min_h(0).mt(3).overflow_y_scrollbar()
          .children(facts.map(([label, value]) =>
            h_flex().w_full().flex_none().items_start().px(4).py(2).gap(4)
              .border_b(1).border_color("#66513b")
              .child(div().w(56).flex_none().font_family(SERIF).text_size(11)
                .text_color(C.muted).child(label))
              .child(div().flex_1().min_w(0).font_family(SERIF).text_size(12)
                .text_color(C.white).child(String(value))),
          ))
          .when(Boolean(info?.prompt), (el) => el.child(
            v_flex().flex_none().p(4).gap(2)
              .child(div().font_family(SERIF).text_size(11).text_color(C.goldLight).child("Last orders"))
              .child(div().font_family(SERIF).text_size(12).text_color(C.muted).child(info.prompt)),
          )),
      );
  }

  refreshDetails(cx) {
    const selected = focused()?.agent;
    const list = agents();
    const hero = list.find((a) => a.address === selected) ?? list[0];
    if (!hero) return;
    const cwd = panes().find((p) => p.terminal === hero.address)?.cwd;
    if (!cwd) return;
    const query = JSON.stringify({
      app: hero.app,
      program: hero.program?.key,
      cwd,
      title: (hero.title || "").replace(/^\[ [!.] \]\s*/, "").trim(),
    });
    cx.spawn(async (cx) => {
      const r = await exec("python3", [
        `${appHome()}/mods/heroes/agent_stats.py`,
        query,
      ]);
      this.details[hero.address] = JSON.parse(r.stdout || "null");
      cx.notify();
    });
  }

  render() {
    const list = agents();
    setAgentOrder(list.map((a) => a.address));
    const selected = focused()?.agent;
    const hero = list.find((a) => a.address === selected) ?? list[0];
    const all = spaces();
    const activeSpace = all.find((s) => s.active)?.id;
    const toolbarHeight = Math.min(248, Math.max(184, this.height - 380));

    const icons = [
      ["underground", "Underground (next space)", () => run("space.next", {})],
      ["quest", "Quest Log (command palette)", () => run("app.palette", {})],
      ["sleep", "Sleep (put this tab away)", () => run("tab.settle", {})],
      ["tavern", "Tavern (new agent)", hireHero],
      ["recruit", "Recruit (new tab)", () => run("tab.new", {})],
      [
        "spellbook",
        "Cast Spell (split pane right)",
        () => run("pane.split", { direction: "right" }),
      ],
      [
        "adventure",
        "Adventure Options (zoom pane)",
        () => run("pane.zoom", {}),
      ],
      ["system", "System Options (settings)", () => run("app.settings", {})],
    ].map(([icon, tip, act]) => tile(`b-${icon}`, icon, tip, act));
    const commandRow = () => h_flex().w_full().flex_1().min_h(0).gap(1);
    const grid = v_flex()
      .w(TILE * 2 + 1)
      .h_full()
      .gap(1)
      .children([0, 2, 4, 6].map((i) =>
        commandRow().child(icons[i]).child(icons[i + 1]),
      ))
      .child(commandRow().child(
        tile("b-helmet", "helmet", "Next Hero (next agent)", () => run("agent.next", {}), true),
      ))
      .child(commandRow().child(
        tile("b-turn", "hourglass", "End Turn (next tab)", () => run("tab.next", {}), true),
      ));

    return v_flex()
      .id("sidebar-root")
      .size_full()
      .items_center()
      .on_size_change((size, cx) => {
        this.height = size.height;
        cx.notify();
      })
      .child(this.minimap())
      .child(
        div().w(SIDEBAR_WIDTH).h(toolbarHeight).flex_none().relative()
          .child(image(`${A}/roster-frame.png`).size_full())
          .child(
            h_flex().absolute().inset_0().p(4).justify_between()
              .child(this.rosterColumn(list, this.heroTop, (n) => { this.heroTop = n; },
                "heroes", 82, (agent, _index, visible, i) =>
                  div().size_full().border_x(2)
                    .when(visible[i - 1]?.space !== agent.space, (el) => el.border_t(1))
                    .when(visible[i + 1]?.space !== agent.space, (el) => el.border_b(1))
                    .border_color(agent.space === activeSpace ? C.goldLight : C.goldDark)
                    .child(this.heroSlot(agent, agent.address === hero?.address)),
              ))
              .child(grid)
              .child(this.rosterColumn(all, this.townTop, (n) => { this.townTop = n; },
                "towns", 59, (space, i) => this.townSlot(space, i),
              )),
          ),
      )
      .child(
        v_flex().w(SIDEBAR_WIDTH).flex_1().min_h(0)
          .child(image(`${A}/hero-frame-top.png`).w_full().h(12).flex_none())
          .child(
            div().w_full().flex_1().min_h(0).px(4)
              .border_x(3).border_color(C.gold).bg("#291c15dc")
              .child(this.statusWindow(hero)),
          )
          .child(image(`${A}/hero-frame-bottom.png`).w_full().h(11).flex_none()),
      );
  }
}

const RESOURCES = [
  ["wood", "Kingdoms (spaces)", () => spaces().length],
  [
    "mercury",
    "Heroes on the march (working)",
    () => agents().filter((a) => a.status === "working").length,
  ],
  ["ore", "Tabs", () => spaces().reduce((n, s) => n + s.tabs.length, 0)],
  [
    "sulfur",
    "Heroes resting (idle)",
    () => agents().filter((a) => a.status === "idle").length,
  ],
  [
    "crystal",
    "Heroes awaiting orders (blocked)",
    () => agents().filter((a) => a.status === "blocked").length,
  ],
  [
    "gems",
    "Victories (done)",
    () => agents().filter((a) => a.status === "done").length,
  ],
  [
    "gold",
    "Live terminals",
    () => terminals().filter((t) => t.state === "live").length,
  ],
];

class Resources {
  init(_p, cx) {
    this.now = new Date();
    cx.timer.every(20000, (cx) => {
      const now = new Date();
      if (now.getMinutes() !== this.now.getMinutes()) {
        this.now = now;
        cx.notify();
      }
    });
  }

  render() {
    const d = this.now;
    const day = ((d.getDay() + 6) % 7) + 1;
    const week = Math.floor((d.getDate() - 1) / 7) + 1;
    const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    return h_flex()
      .size_full()
      .items_center()
      .pl(6)
      .pr(9)
      .gap(1)
      .border_t(2)
      .border_color(C.gold)
      .children(
        RESOURCES.map(([key, tip, count]) =>
          h_flex()
            .id(`res-${key}`)
            .flex_1()
            .min_w(0)
            .justify_center()
            .h(24)
            .px(6)
            .items_center()
            .gap(10)
            .bg("#38271ccc")
            .border_1()
            .border_color(C.goldDark)
            .tooltip(tip)
            .child(image(`${A}/resource-${key}.png`).w(27).h(20).flex_none())
            .child(
              div()
                .font_family(SERIF)
                .text_size(13)
                .text_color(C.white)
                .child(String(count())),
            ),
        ),
      )
      .child(
        div()
          .h(24)
          .px(10)
          .flex()
          .items_center()
          .bg("#38271ccc")
          .border_1()
          .border_color(C.goldDark)
          .font_family(SERIF)
          .text_size(13)
          .text_color(C.muted)
          .child(time),
      )
      .child(
        div().w(SIDEBAR_WIDTH).h(28).flex_none().relative()
          .child(image(`${A}/calendar.png`).size_full())
          .child(
            div().absolute().inset_0().flex().items_center().justify_center()
              .font_family(SERIF).text_size(14).text_color(C.white)
              .child(`Month: ${d.getMonth() + 1}, Week: ${week}, Day: ${day}`),
          ),
      );
  }
}

const MAP_W = 3;
const MAP_H = 2;
const MAX_CASTLES = 5;
const CASTLES_PER_ROW = 3;
const CASTLE_W = 140;
const CASTLE_H = 95;
const CELL_W = 300;
const ROW = 36;
const BANNER = 32;
const MORE = 20;
const CELL_GAP = 24;
const PLACES = {
  idle: "In the castle",
  working: "At the mine",
  done: "By the treasure",
  blocked: "At the hut",
};

function openHero(a) {
  run("agent.focus", { terminal: a.address });
  run("layout.switch", { name: "heroes" });
}

function mapHero(a) {
  const program = a.program;
  return bevel(
    h_flex()
      .id(`mh-${a.address}`)
      .w_full()
      .h(ROW - 4)
      .flex_none()
      .px(4)
      .gap(6)
      .items_center()
      .bg(a.focused ? C.tealLight : C.teal)
      .cursor_pointer()
      .hover((s) => s.border_color(C.goldLight).bg(C.tealLight))
      .tooltip(
        `${agentName(a)} · ${a.space_name} / ${a.tab_name} · ${ORDERS[a.status] ?? a.status}`,
      )
      .on_click(() => openHero(a))
      .child(
        div()
          .size(22)
          .flex_none()
          .overflow_hidden()
          .child(portrait(a.address, 22)),
      )
      .child(
        pulse(
          div()
            .size(8)
            .flex_none()
            .rounded(8)
            .border_1()
            .border_color("#000")
            .bg(statusColor(a.status)),
          a.status,
        ),
      )
      .when(Boolean(program?.icon), (el) =>
        el.child(
          program.tint
            ? svg(program.icon).size(16).flex_none().text_color(C.goldLight)
            : image(program.icon).size(16).flex_none(),
        ),
      )
      .child(
        div()
          .min_w(0)
          .truncate()
          .font_family(SERIF)
          .text_size(14)
          .text_color(a.focused ? C.white : C.muted)
          .child(agentName(a)),
      ),
    a.focused,
  );
}

function castle(space, i, members, rows) {
  const shown = members.slice(0, rows);
  const rest = members.length - shown.length;
  return v_flex()
    .id(`castle-${space.id}`)
    .w(CELL_W)
    .flex_none()
    .items_center()
    .gap(4)
    .child(
      image(`${A}/town-view-${TOWNS[i % TOWNS.length]}.png`)
        .w(CASTLE_W)
        .h(CASTLE_H)
        .flex_none(),
    )
    .child(
      bevel(
        div()
          .id(`castle-banner-${space.id}`)
          .max_w(CELL_W)
          .h(BANNER - 4)
          .px(12)
          .flex()
          .items_center()
          .bg(C.woodDark)
          .cursor_pointer()
          .tooltip(
            `${space.name}${space.branch ? ` · ${space.branch}` : ""} · ${members.length} heroes`,
          )
          .on_click(() => run("space.select", { id: space.id }))
          .child(
            div()
              .min_w(0)
              .truncate()
              .font_family(SERIF)
              .font_bold()
              .text_size(15)
              .text_color(C.goldLight)
              .child(space.name),
          ),
        space.active,
      ),
    )
    .child(
      v_flex()
        .w_full()
        .gap(4)
        .children(shown.map((a) => mapHero(a))),
    )
    .when(rest > 0, (el) =>
      el.child(
        div()
          .h(MORE - 4)
          .font_family(SERIF)
          .italic()
          .text_size(12)
          .text_color(C.muted)
          .child(`+${rest} more in the garrison`),
      ),
    );
}

class KingdomMap {
  init() {
    this.size = { width: 1200, height: 700 };
  }

  render() {
    const list = agents();
    setAgentOrder(list.map((a) => a.address));
    const { width, height } = this.size;
    const s = Math.max(width / MAP_W, height / MAP_H);
    const ox = (width - MAP_W * s) / 2;
    const oy = (height - MAP_H * s) / 2;

    const shownSpaces = spaces().slice(0, MAX_CASTLES);
    const gridRows = [];
    for (let i = 0; i < shownSpaces.length; i += CASTLES_PER_ROW) {
      gridRows.push(shownSpaces.slice(i, i + CASTLES_PER_ROW));
    }
    const cellH =
      (height - CELL_GAP * (gridRows.length + 1)) /
      Math.max(1, gridRows.length);
    const rows = Math.max(
      1,
      Math.floor((cellH - CASTLE_H - BANNER - MORE - 8) / ROW),
    );

    return div()
      .id("kingdom-map")
      .size_full()
      .relative()
      .overflow_hidden()
      .bg(C.woodDark)
      .on_size_change((size, cx) => {
        this.size = size;
        cx.notify();
      })
      .child(
        image(`${A}/adventure-map.jpg`)
          .absolute()
          .left(ox)
          .top(oy)
          .w(MAP_W * s)
          .h(MAP_H * s),
      )
      .child(
        v_flex()
          .absolute()
          .inset_0()
          .p(CELL_GAP)
          .gap(CELL_GAP)
          .justify_center()
          .items_center()
          .children(
            gridRows.map((row, r) =>
              h_flex()
                .gap(CELL_GAP * 2)
                .items_start()
                .justify_center()
                .children(
                  row.map((space, c) => {
                    const i = r * CASTLES_PER_ROW + c;
                    return castle(
                      space,
                      i,
                      list.filter((a) => a.space === space.id),
                      rows,
                    );
                  }),
                ),
            ),
          ),
      )
      .when(list.length === 0, (el) =>
        el.child(
          bevel(
            div()
              .absolute()
              .left(20)
              .top(20)
              .px(14)
              .py(8)
              .bg(C.teal)
              .font_family(SERIF)
              .italic()
              .text_size(14)
              .text_color(C.muted)
              .child(
                "No heroes in your service. Visit the Tavern to hire one.",
              ),
          ),
        ),
      );
  }
}

class MapBar {
  render() {
    const w = window();
    const list = agents();
    const count = (st) => list.filter((a) => a.status === st).length;
    const chip = (st, label) =>
      bevel(
        h_flex()
          .id(`legend-${st}`)
          .h(28)
          .px(10)
          .gap(6)
          .items_center()
          .flex_none()
          .bg(C.teal)
          .tooltip(`${ORDERS[st]}: ${count(st)}`)
          .child(
            pulse(
              div()
                .size(9)
                .rounded(9)
                .border_1()
                .border_color("#000")
                .bg(statusColor(st)),
              st,
            ),
          )
          .child(
            div()
              .font_family(SERIF)
              .text_size(12)
              .text_color(C.white)
              .child(`${label} ${count(st)}`),
          ),
      );
    return v_flex()
      .size_full()
      .child(
        h_flex()
          .flex_1()
          .min_h(0)
          .items_center()
          .gap(6)
          .pr(8)
          .pl(w?.platform === "macos" && !w.fullscreen ? 80 : 8)
          .child(rivet())
          .child(
            bevel(
              h_flex()
                .h(28)
                .px(10)
                .gap(8)
                .items_center()
                .flex_none()
                .bg(C.woodDark)
                .child(image(`${A}/btn-kingdom.png`).size(24))
                .child(
                  div()
                    .font_family(SERIF)
                    .font_bold()
                    .text_size(14)
                    .text_color(C.goldLight)
                    .child("Kingdom Overview"),
                ),
            ),
          )
          .child(chip("blocked", PLACES.blocked))
          .child(chip("working", PLACES.working))
          .child(chip("done", PLACES.done))
          .child(chip("idle", PLACES.idle))
          .child(div().flex_1())
          .child(rivet()),
      )
      .child(div().h(1).w_full().flex_none().bg(C.goldDark))
      .child(div().h(1).w_full().flex_none().bg(C.goldLight));
  }
}

function medallion(size) {
  return div()
    .size(size)
    .flex_none()
    .flex()
    .items_center()
    .justify_center()
    .rounded(size)
    .bg(C.medal)
    .border_1()
    .border_color(C.goldDark)
    .child(div().size(2).rounded(2).bg(C.goldDark));
}

function goldBand(vertical, outerLast) {
  const line = (color, n) => {
    const el = div().flex_none().bg(color);
    return vertical ? el.w(n).h_full() : el.h(n).w_full();
  };
  return (vertical ? h_flex().h_full() : v_flex().w_full())
    .flex_1()
    .when(outerLast, (el) =>
      vertical ? el.flex_row_reverse() : el.flex_col_reverse(),
    )
    .child(line(C.goldDark, 1))
    .child(line(C.goldLight, 1))
    .child(line(C.gold, 1).flex_1())
    .child(line(C.goldDark, 1))
    .child(line(C.woodDark, 1).flex_1())
    .child(line(C.goldLight, 1));
}

class Frame {
  init(p) {
    this.side = p?.side ?? "top";
  }

  render() {
    const vertical = this.side === "left" || this.side === "right";
    const outerLast = this.side === "right" || this.side === "bottom";
    if (vertical) return h_flex().size_full().child(goldBand(true, outerLast));
    return h_flex()
      .size_full()
      .items_center()
      .child(medallion(FRAME))
      .child(goldBand(false, outerLast).h_full())
      .child(medallion(FRAME));
  }
}

const ROLES = {
  frame: Frame,
  map: KingdomMap,
  "map-bar": MapBar,
  tabs: Tabs,
  pane: PaneHeader,
  rollover: Rollover,
  sidebar: Sidebar,
  resources: Resources,
};

export default class Heroes extends View {
  init(p, cx) {
    const pr = props() ?? p ?? {};
    const R = ROLES[pr.role];
    this.role = R ? new R() : null;
    this.role?.init?.(pr, cx);
  }

  render(cx) {
    if (!this.role) return div().child(`heroes: no role "${props()?.role}"`);
    return this.role.render(cx);
  }
}
