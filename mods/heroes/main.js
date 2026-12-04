// Heroes: an adventure-screen layout for Herdr, after classic fantasy
// strategy games: brown wood chrome with gold trim, leather panels. One mod,
// in roles:
//   tabs       top bar: tabs and focused pane controls
//   rollover   the strip under the map: what has focus
//   sidebar    minimap in a compass frame; hero list | buttons | town list;
//              the hero status window: title, model, usage, branch
//   frame      one edge of the gold frame around the map (props.side)
// The leather behind the bars is the layout's node background
// (img/leather.jpg); the mod draws on top of it.

import { reportedQuestion, screenQuestion } from "./questions.js";
import { assignHeroColors } from "./colors.js";
import { HeroUsage } from "./usage.js";
import { camera, clamp, patrolPosition, townFactions, TRAVEL_STEP_MS, updatePatrolClocks, worldCache } from "./world.js";
import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import {
  agents,
  appHome,
  exec,
  focused,
  hc,
  home,
  layout,
  openOverlay,
  panes,
  props,
  run,
  setAgentOrder,
  setShared,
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
const PORTRAIT_STRIP = {
  working: C.move,
  blocked: C.blocked,
  done: "#ffda44",
  idle: "#909090",
};
const SERIF = "Georgia";
const HEROES = 25;
const SIDEBAR_WIDTH = 240;
const ROSTER_ROWS = 5;
const TILE = 40;
const MINI = 180;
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

function openAgent(address) {
  run("agent.focus", { terminal: address });
  if (shared("layout") === "heroes-map") {
    run("layout.switch", { name: "heroes" });
  }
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

function townImage(faction) {
  return image(`${FIELD}/town-${faction}.png`).size_full();
}

function townThumb(faction, w, h) {
  return div().w(w).h(h).flex_none().bg(C.slot).child(townImage(faction));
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
          if (id === "usage") setShared("heroes.usage.all", true);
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
    const space = all.find((s) => s.active) ?? all[0];
    const faction = townFactions(all).get(space?.id)?.[0] ?? "castle";
    const tabs = space?.tabs ?? [];
    const selected = panes().find((p) => p.focused);
    const crew = agents();
    const strip = h_flex().id("heroes-tab-strip").flex_initial().min_w(0)
      .items_center().gap(6).overflow_x_scroll();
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
          .child(strip.children(
            tabs.map((t) => {
              const label = t.named ? t.name : `Tab ${t.index + 1}`;
              const pane = t.active && selected?.tab === t.id ? selected : null;
              const lead = pane
                ? crew.find((a) => a.pane === pane.pane)
                : crew.find((a) => a.tab === t.id);
              const program = lead?.program;
              const controls = (t.status ? 14 : 0) + (program?.icon ? 22 : 0)
                + (pane ? 28 : 0) + (pane && t.panes > 1 ? 28 : 0);
              return bevel(
                h_flex()
                  .id(`tab-${t.id}`)
                  .h(30)
                  .min_w(52 + controls)
                  .px(4)
                  .gap(6)
                  .items_center()
                  .flex_initial()
                  .cursor_pointer()
                  .bg(t.active ? C.tealLight : C.teal)
                  .hover((s) => s.border_color(C.goldLight).bg(C.tealLight))
                  .tooltip(lead
                    ? `${agentName(lead)} · ${label} · ${ORDERS[lead.status] ?? lead.status}`
                    : (pane?.name || label))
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
                          : townThumb(faction, 28, 22).ml(-3),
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
                      .child(lead ? agentName(lead) : (pane?.name || label)),
                  )
                  .when(Boolean(pane) && t.panes > 1, (el) =>
                    el.child(headerButton(`zoom-${pane.pane}`, pane.zoomed ? "❐" : "□",
                      pane.zoomed ? "Restore pane" : "Expand pane", C.goldLight,
                      () => run("pane.zoom", { pane: pane.pane }))),
                  )
                  .when(Boolean(pane), (el) =>
                    el.child(headerButton(`close-${pane.pane}`, "✕", "Close focused pane", C.blocked,
                      () => run("pane.close", { pane: pane.pane }))),
                  ),
                t.active,
              );
            }),
          ))
          .child(
            bevel(
              h_flex()
                .id("tab-agent")
                .size(28)
                .items_center()
                .justify_center()
                .flex_none()
                .bg(C.teal)
                .text_size(20)
                .text_color(C.goldLight)
                .cursor_pointer()
                .hover((s) => s.border_color(C.goldLight).bg(C.tealLight))
                .tooltip("New Agent")
                .on_mouse_down("left", stop)
                .on_click(hireHero)
                .child("+"),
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
          .when(Boolean(findNode(body, "usage")), (el) =>
            el.child(panelButton("usage", "Usage", `${A}/usage.svg`, panel, body)),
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
    watchPatrol(cx);
    this.height = 800;
    this.world = worldCache();
    this.heroTop = 0;
    this.townTop = 0;
    this.details = {};
    cx.timer.every(5000, (cx) => this.refreshDetails(cx));
    this.refreshDetails(cx);
  }

  heroSlot(a, selected, color) {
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
        .on_click(() => openAgent(a.address))
        .child(
          div().w(4).h_full().flex_none()
            .bg(PORTRAIT_STRIP[a.status] ?? PORTRAIT_STRIP.idle),
        )
        .child(
          div()
            .flex_1()
            .min_w(0)
            .h_full()
            .relative()
            .overflow_hidden()
            .child(image(`${A}/small/hero-${heroIndex(a.address)}.png`).size_full())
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
          div().w(4).h_full().flex_none().bg(color),
        ),
      selected,
    );
  }

  townSlot(s, faction) {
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
        .child(townImage(faction))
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
    const kingdom = shared("layout") === "heroes-map";
    return div().id("map-compass").size(SIDEBAR_WIDTH).flex_none().relative()
      .cursor_pointer().tooltip(kingdom ? "Back to the adventure" : "Kingdom Overview")
      .on_click(() => run("layout.switch", { name: kingdom ? "heroes" : "heroes-map" }))
      .child(image(`${A}/compass.png`).size_full())
      .child(this.worldMap(kingdom).absolute().left(30).top(32));
  }

  worldMap(kingdom) {
    const all = spaces(), crew = agents();
    const active = all.find((s) => s.active)?.id;
    const world = this.world(all, crew);
    const view = mapView(world, active, shared("heroes.map.size") ?? DEFAULT_VIEW);
    const banners = heroBanners(crew);
    const position = mapPatrol(crew);
    const sx = MINI/world.w, sy = MINI/world.h;
    const terrain = [];
    const colors = ["#345729", "#193e20", "#295c70", "#706d54", "#a18a5b"];
    const colorAt = (i) => world.roads[i] ? 4 : world.cover[i];
    for (let y = 0; y < world.h; y++) {
      for (let x = 0; x < world.w;) {
        const color = colorAt(y*world.w+x);
        let end = x+1;
        while (end < world.w && colorAt(y*world.w+end) === color) end++;
        if (color) terrain.push(placed(div().bg(colors[color]), x*sx, y*sy, (end-x)*sx+.3, sy+.3));
        x = end;
      }
    }
    return div().id("minimap").size(MINI).relative().overflow_hidden()
      .bg(colors[0]).cursor_pointer()
      .tooltip(kingdom ? "Center the adventure map here" : "Open the adventure map here")
      .on_mouse_down("left", (e,cx) => {
        cx.stop_propagation();
        const point = e.local_position;
        if (point) setShared("heroes.map.center", { x: point.x/sx, y: point.y/sy, space: active });
      })
      .on_click((_e,cx) => {
        cx.stop_propagation();
        if (!kingdom) run("layout.switch", { name: "heroes-map" });
      })
      .children(terrain)
      .child(placed(div().border_1().border_color(C.viewport),
        view.x*sx,view.y*sy,view.w*sx,view.h*sy))
      .children(world.towns.map(t =>
        placed(div().id(`mini-town-${t.space}`).bg(t.space === active ? C.player : C.neutral)
          .border_1().border_color(C.slot)
          .tooltip(all.find(s => s.id === t.space).name)
          .on_mouse_down("left", stop)
          .on_click((_e,cx) => {
            cx.stop_propagation();
            setShared("heroes.map.center", { x:t.gateX, y:t.gateY, space:t.space });
            run("space.select", { id:t.space });
          }), t.gateX*sx-3,t.gateY*sy-3,7,6),
      ))
      .children(world.heroes.map(hero => {
        const a = position(hero);
        return travel(placed(div().id(`mini-agent-${a.agent}`).bg(banners[a.agent])
          .tooltip(agentName(crew.find(hero => hero.address === a.agent)))
          .on_mouse_down("left", stop)
          .on_click((_e,cx) => {
            cx.stop_propagation();
            openAgent(a.agent);
          }), a.x*sx-2,a.y*sy-2,4,4), a);
      }));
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
    const banners = heroBanners(list);
    setAgentOrder(list.map((a) => a.address));
    const selected = focused()?.agent;
    const hero = list.find((a) => a.address === selected) ?? list[0];
    const all = spaces();
    const factions = townFactions(all);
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
                    .child(this.heroSlot(agent, agent.address === hero?.address, banners[agent.address])),
              ))
              .child(grid)
              .child(this.rosterColumn(all, this.townTop, (n) => { this.townTop = n; },
                "towns", 59, (space) => this.townSlot(space, factions.get(space.id)[0]),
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

const FIELD = `${A}/field`;
const DEFAULT_VIEW = { width: 1200, height: 700 };
const PLACES = {
  idle: "In town", working: "On the march", done: "By the treasure", blocked: "Awaits reply",
};

function watchPatrol(cx) {
  const tick = (cx) => {
    if (window()?.visible !== false && agents().some((a) => a.status === "working")) cx.notify();
    cx.timer.after(TRAVEL_STEP_MS - Date.now() % TRAVEL_STEP_MS + 5, tick);
  };
  cx.timer.after(TRAVEL_STEP_MS - Date.now() % TRAVEL_STEP_MS + 5, tick);
}

function mapPatrol(crew) {
  const time = Date.now() / TRAVEL_STEP_MS;
  const previous = shared("heroes.patrol.clocks") ?? {};
  const clocks = updatePatrolClocks(crew, previous, time);
  if (clocks !== previous) setShared("heroes.patrol.clocks", clocks);
  return (hero) => patrolPosition(hero, time, clocks);
}

function heroBanners(crew) {
  const previous = shared("heroes.bannerColors") ?? {};
  const assigned = assignHeroColors(crew, previous);
  if (assigned !== previous) setShared("heroes.bannerColors", assigned);
  return Object.fromEntries(crew.map(a => [a.address, a.status === "blocked" ? C.blocked : assigned[a.address]]));
}

function riderPennant(direction, color, width, height) {
  const west = direction === "west";
  const pole = { ride: 37, west: 24, north: 25, south: 42 }[direction] ?? 37;
  const name = `${FIELD}/pennant-${west ? "right" : "left"}`;
  const clothWidth = width * 20 / 62;
  const cloth = div().absolute().top(height * 3 / 61).w(clothWidth).h(height * 14 / 61)
    .child(svg(`${name}.svg`).size_full().text_color(color))
    .child(image(`${name}-folds.svg`).absolute().inset_0().size_full());
  if (direction) cloth.loop("width", { from: clothWidth * 0.93, to: clothWidth, period: 800 });
  return west ? cloth.left(width * (pole + 1) / 62) : cloth.right(width * (62 - pole) / 62);
}

function travel(el, hero) {
  if (!hero.travelMs) return el;
  const leg = { duration: hero.travelMs, easing: "linear" };
  return el.transition("left", leg).transition("top", leg);
}

function mapView(world, active, size, center) {
  const saved = center ?? shared("heroes.map.center");
  const town = world.towns.find((t) => t.space === active);
  const home = { x: town?.gateX ?? world.w / 2, y: (town?.gateY ?? world.h / 2) + 1 };
  return camera(world, size, saved?.space === active ? saved : home, shared("heroes.map.zoom") ?? 1.1);
}

function placed(el, x, y, w, h) {
  return el.absolute().left(x).top(y).w(w).h(h);
}

function heroBubble(agent, text, center, head, feet, viewport) {
  const width = Math.min(viewport.width - 4, Math.min(252, Math.max(112, text.length * 7 + 16)));
  const height = text.length * 7 + 16 > width ? 54 : 24;
  const preview = text.length > 90 ? text.slice(0, 89).trimEnd() + "…" : text;
  const left = clamp(center - width / 2, 2, Math.max(2, viewport.width - width - 2));
  const below = head < height + 8;
  const top = below ? Math.min(feet + 6, viewport.height - height - 2) : head - height - 6;
  const tail = div().absolute().left(clamp(center - left - 5, 3, width - 13))
    .font_family(SERIF).text_size(12).text_color(C.goldLight).child(below ? "▲" : "▼");
  return placed(div().id(`map-bubble-${agent.address}`).cursor_pointer()
    .on_mouse_down("left", stop).on_click(() => openAgent(agent.address))
    .tooltip(`${agentName(agent)} · ${text}`)
    .child(below ? tail.top(-10) : tail.bottom(-8))
    .child(h_flex().size_full().px(5).items_center().justify_center().overflow_hidden().rounded(5)
      .bg(C.goldLight).border_1().border_color(C.goldDark)
      .font_family(SERIF).font_bold().text_size(12).text_color(C.woodDark)
      .child(div().min_w(0).whitespace_normal().child(preview))), left, top, width, height);
}

class KingdomMap {
  init(_props, cx) {
    watchPatrol(cx);
    this.world = worldCache();
    this.questions = new Map();
    this.size = DEFAULT_VIEW;
    this.drag = null;
  }

  waitingMessage(agent, report, cx) {
    const address = agent.address;
    const message = reportedQuestion(report);
    if (message) {
      this.questions.delete(address);
      return message;
    }
    let entry = this.questions.get(address);
    if (!entry || entry.kind !== report?.kind) {
      entry = { kind: report?.kind, text: "", reading: false, next: 0 };
      this.questions.set(address, entry);
    }
    if (!entry.reading && Date.now() >= entry.next && window()?.visible !== false && shared("layout") === "heroes-map") {
      entry.reading = true;
      cx.spawn(async cx => {
        let text = "";
        try {
          const result = await hc(["read", address, "--lines", "0"]);
          if (result.code === 0) text = screenQuestion(result.stdout);
        } catch { text = ""; }
        if (this.questions.get(address) !== entry) return;
        entry.text = text;
        entry.reading = false;
        entry.next = Date.now() + 5000;
        cx.notify();
        cx.timer.after(5000, cx => {
          if (this.questions.get(address) === entry && window()?.visible !== false) cx.notify();
        });
      });
    }
    return entry.text || ({ permission: "Approval requested", auth: "Sign-in required" })[report?.kind] || "";
  }

  render(cx) {
    const all = spaces(), crew = agents();
    setAgentOrder(crew.map((a) => a.address));
    const world = this.world(all, crew);
    const active = all.find((s) => s.active)?.id;
    const view = mapView(world, active, this.size, this.drag?.center);
    const { x, y, w, h, tile } = view;
    const pan = (dx, dy) => ({
      x: clamp(x + dx / tile, 0, Math.max(0, world.w - w)) + w / 2,
      y: clamp(y + dy / tile, 0, Math.max(0, world.h - h)) + h / 2,
      space: active,
    });
    const layers = [];
    const stamp = (el, left, top, width, height) =>
      placed(el, (left-x)*tile, (top-y)*tile, width*tile, height*tile);
    for (let yy = Math.floor(y/4)*4; yy < y+h; yy += 4) {
      for (let xx = Math.floor(x/4)*4; xx < x+w; xx += 4) {
        layers.push(stamp(image(`${FIELD}/grass.jpg`), xx, yy, 4.01, 4.01));
      }
    }
    for (let yy = Math.floor(y); yy < Math.min(world.h, y+h); yy++) {
      for (let xx = Math.floor(x); xx < Math.min(world.w, x+w); xx++) {
        const mask = world.roads[yy * world.w + xx];
        if (mask) layers.push(stamp(image(`${FIELD}/road-${mask}.png`), xx, yy, 1.01, 1.01));
      }
    }
    const bySpace = new Map(all.map((s) => [s.id, s]));
    const byAddress = new Map(crew.map((a) => [a.address, a]));
    for (const address of this.questions.keys()) {
      if (byAddress.get(address)?.status !== "blocked") this.questions.delete(address);
    }
    const reports = new Map(terminals().map(t => [t.address, t.report]));
    const bubbles = [];
    const banners = heroBanners(crew);
    const position = mapPatrol(crew);
    const objects = world.objects.map(position).sort((a, b) => a.y - b.y);
    for (const o of objects) {
      const left = o.x - o.width/2, top = o.y - o.height;
      if (left > x+w || left+o.width < x || top > y+h || o.y+1 < y) continue;
      let el;
      if (o.space) {
        const space = bySpace.get(o.space);
        el = div().id(`map-town-${space.id}`).cursor_pointer()
          .tooltip(`${space.name} · ${space.tabs.length} tabs`)
          .on_mouse_down("left", stop)
          .on_click(() => run("space.select", { id: space.id }))
          .child(image(`${FIELD}/${o.art}.png`).size_full())
          .child(
            div().absolute().bottom(-10).left(0).w_full().flex().justify_center()
              .child(div().max_w(o.width*tile).truncate().px(5).bg("#24190fd9")
                .border_b(1).border_color(space.active ? C.goldLight : C.goldDark)
                .font_family(SERIF).text_size(12).text_color(C.white).child(space.name)),
          );
      } else if (o.agent) {
        const a = byAddress.get(o.agent);
        if (a.status === "blocked" || a.status === "done") {
          const message = a.status === "done"
            ? "Ready for review"
            : this.waitingMessage(a, reports.get(a.address), cx) || "Waiting for reply";
          bubbles.push(heroBubble(a, message, (o.x - x) * tile, (top - y) * tile, (o.y - y) * tile, this.size));
        }
        const rider = ["knight", "ranger", "wizard"][heroIndex(a.address) % 3];
        const file = o.direction
          ? `${rider}-${o.direction}.gif`
          : `${rider}${a.status === "blocked" ? "-waiting" : ""}.png`;
        el = div().id(`map-agent-${a.address}`).cursor_pointer()
          .tooltip(`${agentName(a)} · ${a.space_name} · ${ORDERS[a.status] ?? a.status}`)
          .on_mouse_down("left", stop)
          .on_click(() => openAgent(a.address))
          .child(image(`${FIELD}/${file}`).size_full())
          .when(a.status !== "blocked", el => el.child(
            riderPennant(o.direction, banners[a.address], o.width * tile, o.height * tile),
          ));
      } else {
        el = image(`${FIELD}/${o.art}.${o.animated ? "gif" : "png"}`);
      }
      layers.push(travel(stamp(el, left, top, o.width, o.height), o));
    }
    return div().id("kingdom-map").size_full().relative().overflow_hidden().bg("#30452a")
      .when(this.drag, (el) => el.cursor_grabbing()).when(!this.drag, (el) => el.cursor_grab())
      .on_size_change((size, cx) => {
        if (size.width <= 0 || size.height <= 0) return;
        this.size = size;
        const saved = shared("heroes.map.size");
        if (saved?.width !== size.width || saved?.height !== size.height) {
          setShared("heroes.map.size", size);
        }
        cx.notify();
      })
      .on_mouse_down("left", (e) => {
        this.drag = { start: e.position, x, y, center: pan(0, 0) };
      })
      .on_mouse_move((e, cx) => {
        if (!this.drag) return;
        if (e.pressed_button !== "left") { this.drag = null; cx.notify(); return; }
        this.drag.center = {
          x: clamp(this.drag.x + (this.drag.start.x - e.position.x)/tile, 0, world.w-w) + w/2,
          y: clamp(this.drag.y + (this.drag.start.y - e.position.y)/tile, 0, world.h-h) + h/2,
          space: active,
        };
        cx.notify();
      })
      .on_window_mouse_up("left", (_e, cx) => {
        if (!this.drag) return;
        setShared("heroes.map.center", this.drag.center);
        this.drag = null;
        cx.notify();
      })
      .on_scroll_wheel((e) => setShared("heroes.map.center", pan(-e.delta.x, -e.delta.y)))
      .children(layers)
      .children(bubbles);
  }
}

class MapBar {
  render() {
    const w = window();
    const list = agents();
    const count = (st) => list.filter((a) => a.status === st).length;
    const zoom = shared("heroes.map.zoom") ?? 1.1;
    const zoomButton = (label, factor) => bevel(
      div().id(`map-zoom-${label}`).size(26).flex().items_center().justify_center()
        .bg(C.teal).cursor_pointer().text_color(C.goldLight)
        .tooltip(factor > 1 ? "Zoom in" : "Zoom out")
        .on_mouse_down("left", stop)
        .on_click(() => setShared("heroes.map.zoom", clamp(zoom * factor, .6, 2.5)))
        .child(label),
    );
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
                .id("map-return").cursor_pointer().tooltip("Back to the adventure")
                .on_mouse_down("left", stop)
                .on_click(() => run("layout.switch", { name: "heroes" }))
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
          .child(zoomButton("−", 1/1.25))
          .child(zoomButton("+", 1.25))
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
  usage: HeroUsage,
  frame: Frame,
  map: KingdomMap,
  "map-bar": MapBar,
  tabs: Tabs,
  rollover: Rollover,
  sidebar: Sidebar,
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
