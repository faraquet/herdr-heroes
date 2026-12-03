import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, appHome, checking, exec, focused, home, layout, panes, readTextFile, run, setShared, shared, spaces, theme, window } from "herdr";

const interval = 15000;

function usagePanelVisible() {
  const realm = layout()?.children?.find(node => node.id === "realm");
  const panel = realm?.children?.find(node => node.id === "panel");
  return panel && !panel.hidden && panel.children?.some(node => node.id === "panel-body" && node.active === "usage");
}

function accountCard(p, report, t) {
  const name = p.groupLabel || p.label || p.family;
  const identity = p.identity?.replace(home() + "/", "~/") || p.profileLabel;
  const stale = p.status === "stale";
  const seen = p.fetchedAtMs && Math.max(0, Math.floor((Date.now() - p.fetchedAtMs) / 60000));
  const age = stale ? `Stale · ${p.staleMinutes}m ago` : p.fetchedAtMs ? (seen ? `Updated ${seen}m ago` : "Updated just now") : "";
  const word = report.limitPercent === "used" ? "used" : "left";
  return v_flex().id(`usage-account-${p.providerId}`).flex_none().px(9).py(8).gap(4)
    .border_b(1).border_color(t.border)
    .child(h_flex().w_full().items_center().gap(5)
      .child(div().font_bold().text_size(15).child(name))
      .when(Boolean(p.planType), el => el.child(div().text_color(t.muted).child(p.planType)))
      .child(div().flex_1())
      .when(Boolean(identity), el => el.child(div().min_w(0).truncate().text_size(11).text_color(t.muted).child(identity))))
    .children(p.windows.map(w => {
      const color = {high: t.done, mid: t.working, low: t.blocked}[w.band] || t.muted;
      return v_flex().gap(2)
        .child(h_flex().items_center().gap(6).h(20).when(stale, el => el.opacity(0.6))
          .child(div().w(25).child(w.tag))
          .child(div().flex_1().min_w(0).h(7).bg(t.canvas).border_1().border_color(t.border)
            .child(div().h_full().w(`${Math.max(0, Math.min(100, w.barFill * 100))}%`).bg(color)))
          .child(div().w(58).text_right().text_color(color).child(`${w.displayPercent}% ${word}`))
          .child(div().w(46).text_right().text_color(t.muted).child(w.resetIn || "")))
        .when(Boolean(w.runOut?.text), el => el.child(div().pl(31).text_size(11).text_color(t.blocked).child(`⚠ ${w.runOut.text}`)));
    }))
    .when(Boolean(p.note) && (!p.windows.length || !stale), el => el.child(div().text_color(t.muted).child(p.note)))
    .when(!p.windows.length && !p.note, el => el.child(div().text_color(t.muted).child("No recorded quota windows")))
    .child(div().text_size(11).text_color(stale ? t.ansi3 : t.dim)
      .child([age, p.source !== "none" && p.source].filter(Boolean).join(" · ")));
}

export class HeroUsage {
  init(_props, cx) {
    this.key = null;
    this.lastRead = 0;
    this.pending = false;
    if (checking()) return;
    cx.timer.every(interval, cx => { if (usagePanelVisible() && window()?.visible) cx.notify(); });
  }

  load(key, payload, all, cx) {
    if (this.key !== key) {
      this.key = key;
      this.report = null;
      this.error = null;
      this.lastRead = 0;
    }
    if (this.pending || Date.now() - this.lastRead < interval) return;
    this.pending = true;
    this.lastRead = Date.now();
    cx.spawn(async cx => {
      try {
        const config = JSON.parse((await readTextFile(`${appHome()}/mods/agent-usage/local.json`)) || "{}");
        const binary = config.binary || `${home()}/.local/bin/usagebar`;
        const dir = config.configDir || `${home()}/.config/agent-usage`;
        const args = ["USAGEBAR_DISABLE_BROWSER_COOKIES=1", `HERDR_PLUGIN_CONFIG_DIR=${dir}`, binary,
          "collect", "--quotas-only", "--format", "v1", "--panes", payload];
        if (all) args.push("--all");
        const r = await exec("/usr/bin/env", args);
        if (r.code === 127) throw new Error("Install Herdr Agent Usage to see quota windows.");
        if (r.code !== 0) throw new Error("Could not refresh usage.");
        const report = JSON.parse(r.stdout);
        if (report.version !== 1 || !Array.isArray(report.providers)) throw new Error("Unsupported usage report.");
        if (this.key === key) { this.report = report; this.error = null; }
      } catch (e) {
        if (this.key === key) this.error = e.message || "Could not read usage.";
      } finally {
        this.pending = false;
        cx.notify();
      }
    });
  }

  render(cx) {
    const t = theme();
    const all = shared("heroes.usage.all") !== false;
    const hero = agents().find(a => a.address === focused()?.agent);
    const local = hero && !spaces().find(s => s.id === hero.space)?.machine;
    const program = hero?.program?.key || hero?.app;
    const payload = !all && local && program ? [{
      paneId: hero.address, agent: ({ antigravity: "agy", "cursor-agent": "cursor" })[program] || program,
      cwd: panes().find(p => p.terminal === hero.address)?.cwd || null, label: hero.tab_name,
    }] : [];
    const available = all || payload.length > 0;
    if (available && !checking() && usagePanelVisible()) {
      const json = JSON.stringify(payload);
      this.load(all ? "all" : json, json, all, cx);
    }
    const accounts = available ? (this.report?.providers || []).filter(p => p.inUse !== false && !p.sameAccountAs) : [];
    const button = (id, text, on, action) => div().id(id).px(6).py(2).cursor_pointer()
      .border_1().border_color(on ? t.accent : t.border).bg(on ? t.selected : t.surface)
      .hover(s => s.bg(t.hover)).on_click(action).child(text);
    const empty = !available ? (hero && !local ? "Usage is available for local heroes." : "Select a hero to see usage.")
      : this.error || (this.report ? "No subscription quota recorded for this selection." : "Loading usage…");
    return v_flex().id("hero-usage").size_full().min_h(0).bg(t.surface).text_color(t.foreground).font_family("Georgia").text_size(12)
      .child(h_flex().h(36).px(7).items_center().gap(4).border_b(1).border_color(t.border)
        .child(div().flex_1().font_bold().text_size(15).text_color(t.accent).child("Agent Usage"))
        .child(button("usage-hero", "Hero", !all, () => setShared("heroes.usage.all", false)))
        .child(button("usage-all", "All", all, () => setShared("heroes.usage.all", true)))
        .child(button("usage-close", "×", false, () => run("layout.hide", {id:"panel"})).tooltip("Close usage")))
      .child(v_flex().id("usage-accounts").flex_1().min_h(0).overflow_y_scrollbar()
        .when(!accounts.length, el => el.child(div().p(9).text_color(t.muted).child(empty)))
        .when(accounts.length > 0 && Boolean(this.error), el => el.child(div().p(9).text_color(t.ansi3).child(this.error)))
        .children(accounts.map(p => accountCard(p, this.report, t))));
  }
}
