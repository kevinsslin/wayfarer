// Regression against real Obsidian: "Follow geo link on map" with trusted mouse clicks.
// Usage: node scripts/geo-follow-smoke.mjs [vault-name], Obsidian CDP on port 9222.
// Writes a temporary note, restores the setting and removes the note afterwards.
const targets = await (await fetch("http://localhost:9222/json")).json();
let rpc;
for (const target of targets.filter((t) => t.type === "page")) {
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { socket.onopen = r; socket.onerror = j; });
  let id = 0;
  const pending = new Map();
  socket.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  };
  const send = (method, params = {}) => new Promise((r, j) => {
    const i = ++id;
    const timeout = setTimeout(() => { pending.delete(i); j(new Error(`CDP timeout: ${method}`)); }, 15000);
    pending.set(i, (m) => { clearTimeout(timeout); m.error ? j(new Error(JSON.stringify(m.error))) : r(m.result); });
    socket.send(JSON.stringify({ id: i, method, params }));
  });
  const result = await send("Runtime.evaluate", { expression: 'typeof app !== "undefined" && app.vault?.getName()', returnByValue: true });
  if (result.result?.value === (process.argv[2] ?? "test-vault")) { rpc = send; break; }
  socket.close();
}
if (!rpc) throw new Error("Open test-vault in Obsidian with CDP enabled first");
const evaluate = async (expression) => {
  const r = await rpc("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? "Renderer exception");
  return r.result?.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const check = (ok, msg) => { if (!ok) throw new Error(msg); console.log("  ok", msg); };

const NOTE = "Geo follow check.md";
const TEXT = [
  "## 2027-01-01",
  "- [**Hotel**](geo:35.0116,135.7681)",
  "    [Onsen](geo:35.02,135.77)",
  "- `[Cafe](geo:35.0,135.7)` then [Cafe](geo:35.005,135.765)",
  "## 2027-01-02",
  "- [**Hotel**](geo:35.0116,135.7681)",
  "",
].join("\n");
const CAFE = TEXT.split("\n")[3].lastIndexOf("[Cafe]");

// A trusted click at the centre of the nth element matching a selector inside the note.
async function click(selector, nth = 0) {
  const box = await evaluate(`(() => {
    const el = window.__wf.note.view.contentEl.querySelectorAll(${JSON.stringify(selector)})[${nth}];
    if (!el) return { missing: [window.__wf.note.view.getMode(), Math.round(window.__wf.note.view.contentEl.getBoundingClientRect().width), [...window.__wf.note.view.contentEl.querySelectorAll("a")].map((a) => a.className + " " + a.getAttribute("href")), window.__wf.note.view.contentEl.querySelector(".markdown-preview-sizer")?.textContent.slice(0, 200)] };
    el.scrollIntoView({ block: "center" });
    const r = el.getBoundingClientRect();
    const x = r.left + Math.min(r.width / 2, 12), y = r.top + r.height / 2;
    // The point must hit the link itself, not a pane drawn over it.
    return el.contains(document.elementFromPoint(x, y)) ? { x, y } : { covered: document.elementFromPoint(x, y)?.className ?? "nothing" };
  })()`);
  if (!box || box.missing) throw new Error(`No element ${selector} #${nth}: ${JSON.stringify(box?.missing)}`);
  if (box.covered) throw new Error(`${selector} #${nth} is covered by ${box.covered}`);
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
    await rpc("Input.dispatchMouseEvent", { type, x: box.x, y: box.y, button: "left", clickCount: type === "mouseMoved" ? 0 : 1 });
  }
  await sleep(400);
}
const focus = () => evaluate("(() => { const f = window.__wf.map().focused; return f ? { line: f.line, from: f.from } : null; })()");
const resetFocus = () => evaluate("window.__wf.map().focused = null; window.__wf.opened.length = 0; window.__wf.calls = 0; true");
// Cursor following can also select a stop after a caret move, so "not followed" counts geo-follow calls.
const followed = () => evaluate("window.__wf.calls");
const opened = () => evaluate("window.__wf.opened.slice()");
const mode = (state, cursor = { line: 0, ch: 0 }) => evaluate(`(async () => {
  const v = window.__wf.note.view;
  await window.__wf.note.setViewState({ type: "markdown", state: { file: ${JSON.stringify(NOTE)}, ...${JSON.stringify(state)} } });
  if (v.getMode() === "source") { v.editor.focus(); v.editor.setCursor(${JSON.stringify(cursor)}); }
  await new Promise((r) => setTimeout(r, 600));
  // Reading view renders sections lazily; wait for its links before clicking.
  for (let i = 0; v.getMode() === "preview" && !v.contentEl.querySelector("a.wf-geo-link") && i < 20; i++) {
    if (i === 5) v.previewMode.rerender(true);
    await new Promise((r) => setTimeout(r, 250));
  }
  return v.getMode();
})()`);

// A window behind others gets no animation frames, and Reading view renders on them.
await rpc("Page.bringToFront");
await rpc("Emulation.setFocusEmulationEnabled", { enabled: true });
// Room for the note beside a wide map sidebar.
await rpc("Emulation.setDeviceMetricsOverride", { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });
await sleep(500);
await evaluate(`(async () => {
  const plugin = app.plugins.plugins.wayfarer;
  if (!plugin?.isMappedGeoLink) throw new Error("Load a Wayfarer build with geo-link following");
  const file = app.vault.getAbstractFileByPath(${JSON.stringify(NOTE)}) ?? await app.vault.create(${JSON.stringify(NOTE)}, ${JSON.stringify(TEXT)});
  await app.vault.modify(file, ${JSON.stringify(TEXT)});
  const note = app.workspace.getLeaf(false);
  await note.openFile(file, { state: { mode: "source", source: false } });
  await plugin.openMap();
  app.workspace.setActiveLeaf(note, { focus: true });
  const open = window.open;
  window.__wf = { plugin, note, follow: plugin.settings.followGeoLinks, open, opened: [], calls: 0,
    map: () => app.workspace.getLeavesOfType("wayfarer")[0].view };
  const follow = plugin.followGeoLink;
  plugin.followGeoLink = (target) => { window.__wf.calls++; return follow.call(plugin, target); };
  // Record external opens instead of launching a maps app.
  window.open = (url) => { window.__wf.opened.push(String(url)); return null; };
  plugin.settings.followGeoLinks = true;
  await new Promise((r) => setTimeout(r, 800));
})()`);

try {
  console.log("Live Preview");
  await mode({ mode: "source", source: false });
  await resetFocus(); await click(".cm-line:nth-child(2) .cm-link");
  check(JSON.stringify(await focus()) === JSON.stringify({ line: 1, from: 2 }), "a formatted label follows its stop");
  await resetFocus(); await click(".cm-line:nth-child(6) .cm-link");
  check((await focus())?.line === 5, "a repeated visit selects the clicked occurrence");
  await resetFocus(); await click(".cm-line:nth-child(4) .cm-link");
  check(JSON.stringify(await focus()) === JSON.stringify({ line: 3, from: CAFE }), "a link after a code example follows its own stop");
  await resetFocus(); await click(".cm-line:nth-child(3) .cm-link");
  check((await followed()) === 0 && (await opened()).length === 1, "an indented geo note opens externally");
  await mode({ mode: "source", source: false }, { line: 1, ch: 0 });
  await resetFocus(); await click(".cm-line:nth-child(2) .cm-link");
  check((await focus())?.line === 1, "a rendered link on the caret's line still follows");
  await mode({ mode: "source", source: false }, { line: 1, ch: 6 });
  await resetFocus(); await click(".cm-line:nth-child(2) .cm-link");
  check((await followed()) === 0 && (await opened()).length === 0, "a link the focused caret is inside keeps the caret for editing");

  console.log("Source mode");
  await mode({ mode: "source", source: true });
  await resetFocus(); await click(".cm-line:nth-child(2) .cm-link");
  check((await followed()) === 0 && (await opened()).length === 0, "Source mode leaves the link editable");

  console.log("Reading view");
  await mode({ mode: "preview" });
  await resetFocus(); await click("a.wf-geo-link", 0);
  check(JSON.stringify(await focus()) === JSON.stringify({ line: 1, from: 2 }), "a formatted label follows its stop");
  await resetFocus(); await click("a.wf-geo-link", 3);
  check((await focus())?.line === 5, "a repeated visit selects the clicked occurrence");
  await resetFocus(); await click("a.wf-geo-link", 2);
  check(JSON.stringify(await focus()) === JSON.stringify({ line: 3, from: CAFE }), "a link after a code example follows its own stop");
  await resetFocus(); await click("a.wf-geo-link", 1);
  check((await followed()) === 0 && (await opened()).length === 1, "an indented geo note opens externally");

  console.log("Setting off");
  await evaluate("window.__wf.plugin.settings.followGeoLinks = false");
  await resetFocus(); await click("a.wf-geo-link", 0);
  check((await followed()) === 0 && (await opened()).length === 1, "geo links open externally when the option is off");
  console.log("geo-follow smoke: OK");
} finally {
  await rpc("Emulation.clearDeviceMetricsOverride");
  await rpc("Emulation.setFocusEmulationEnabled", { enabled: false });
  await evaluate(`(async () => {
    const w = window.__wf;
    if (!w) return;
    window.open = w.open;
    delete w.plugin.followGeoLink;
    w.plugin.settings.followGeoLinks = w.follow;
    w.note.detach();
    const file = app.vault.getAbstractFileByPath(${JSON.stringify(NOTE)});
    if (file) await app.vault.delete(file);
    delete window.__wf;
  })()`);
}
// The CDP socket keeps the process alive.
process.exit(0);
