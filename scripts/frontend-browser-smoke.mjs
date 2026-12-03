/**
 * Browser-level F1/F2 smoke test using a Chrome DevTools connection only.
 * No new npm dependencies and no application service credentials required.
 * Runs on GitHub's ephemeral Ubuntu runner; screenshots are test artifacts.
 */
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const devUrl = "http://localhost:3187";
const prodUrl = "http://localhost:3188";
const artifactDir = "verification-logs/frontend-browser";
mkdirSync(artifactDir, { recursive: true });

async function until(check, timeoutMs = 60000) {
  const start = Date.now();
  let lastError;
  while (Date.now() - start < timeoutMs) {
    try {
      if (await check()) return;
    } catch (error) {
      lastError = error;
    }
    await sleep(250);
  }
  throw new Error("Timed out waiting for browser/server: " + (lastError?.message ?? "condition false"));
}

function startServer(mode, port) {
  const proc = spawn("npm", ["run", mode, "--", "-p", String(port)], {
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
  });
  proc.stdout.on("data", bytes => process.stdout.write(bytes));
  proc.stderr.on("data", bytes => process.stderr.write(bytes));
  return proc;
}

function stop(proc) {
  if (!proc || !proc.pid) return;
  try { process.kill(-proc.pid, "SIGTERM"); } catch { /* already stopped */ }
}

function chromeExecutable() {
  const candidates = [process.env.CHROME_BIN, "google-chrome", "google-chrome-stable", "chromium", "chromium-browser"];
  for (const executable of candidates) {
    if (!executable) continue;
    if (spawnSync(executable, ["--version"], { stdio: "ignore" }).status === 0) return executable;
  }
  throw new Error("Chrome/Chromium is required for browser testing");
}

function connect(protocolUrl) {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(protocolUrl);
    const pending = new Map();
    let nextId = 0;
    socket.addEventListener("error", reject, { once: true });
    socket.addEventListener("open", () => {
      socket.addEventListener("message", event => {
        const message = JSON.parse(String(event.data));
        if (!message.id || !pending.has(message.id)) return;
        const waiter = pending.get(message.id);
        pending.delete(message.id);
        if (message.error) waiter.reject(new Error(message.error.message));
        else waiter.resolve(message.result);
      });
      resolve({
        socket,
        call(method, params = {}) {
          const id = ++nextId;
          return new Promise((ok, fail) => {
            pending.set(id, { resolve: ok, reject: fail });
            socket.send(JSON.stringify({ id, method, params }));
            const timeout = setTimeout(() => {
              if (!pending.has(id)) return;
              pending.delete(id);
              fail(new Error("CDP timeout: " + method));
            }, 20000);
            timeout.unref();
          });
        },
      });
    }, { once: true });
  });
}

async function main() {
  let dev;
  let prod;
  let chrome;
  let connection;
  const profileDir = mkdtempSync(join(tmpdir(), "real-love-chrome-"));
  try {
    dev = startServer("dev", 3187);
    await until(async () => (await fetch(devUrl + "/onboarding/basics")).status === 200);
    chrome = spawn(chromeExecutable(), [
      "--headless=new",
      "--no-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--remote-debugging-port=0",
      "--user-data-dir=" + profileDir,
      "about:blank",
    ], { stdio: "ignore" });
    await until(() => existsSync(join(profileDir, "DevToolsActivePort")), 20000);
    const port = Number(readFileSync(join(profileDir, "DevToolsActivePort"), "utf8").split(/\r?\n/)[0]);
    const created = await fetch("http://127.0.0.1:" + port + "/json/new?about:blank", { method: "PUT" });
    assert.equal(created.ok, true, "DevTools browser tab was not created");
    const target = await created.json();
    connection = await connect(target.webSocketDebuggerUrl);
    const call = connection.call;
    const evalExpr = async expression => {
      const response = await call("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
      if (response.exceptionDetails) throw new Error("Browser JS exception: " + expression);
      return response.result?.value;
    };

    await call("Page.enable");
    await call("Runtime.enable");
    await call("Accessibility.enable");
    await call("Emulation.setDeviceMetricsOverride", { width: 375, height: 900, deviceScaleFactor: 1, mobile: true });
    await call("Page.navigate", { url: devUrl + "/onboarding/basics" });
    await until(async () => await evalExpr("document.readyState === 'complete' && !!document.querySelector('#basics-display-name')"));
    await sleep(700);

    for (const width of [320, 375, 768, 1280]) {
      await call("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 768 });
      await sleep(200);
      const dimensions = await evalExpr("({ width: window.innerWidth, scrollWidth: document.documentElement.scrollWidth, step: document.querySelector('[aria-current=step]')?.textContent })");
      assert.ok(dimensions.scrollWidth <= dimensions.width + 1,
        "Horizontal overflow at " + width + "px: " + JSON.stringify(dimensions));
      assert.match(dimensions.step ?? "", /Basics/);
      const screenshot = await call("Page.captureScreenshot", { format: "png", fromSurface: true });
      writeFileSync(join(artifactDir, "basics-" + width + ".png"), Buffer.from(screenshot.data, "base64"));
      console.log("PASS: responsive viewport " + width + "px, no horizontal overflow");
    }

    const fields = await evalExpr("(function(){return ['basics-display-name','basics-date-of-birth','basics-locality','basics-country'].map(function(id){const el=document.getElementById(id);return {id:id,label:!!(el&&el.labels&&el.labels.length),description:!!el?.getAttribute('aria-describedby'),required:!!el?.required};})})()");
    for (const field of fields) {
      assert.ok(field.label && field.description && field.required, "Missing accessible field contract: " + field.id);
    }
    const axTree = await call("Accessibility.getFullAXTree");
    for (const expected of ["Display name", "Date of birth", "City or general area", "Country", "Continue"]) {
      assert.ok(axTree.nodes.some(node => String(node.name?.value ?? "").includes(expected)), "Missing accessibility tree name: " + expected);
    }
    console.log("PASS: accessible field labels, help, and accessibility tree");

    await evalExpr("document.querySelector('button[type=submit]').click()");
    await until(async () => await evalExpr("!!document.querySelector('.rl-basics__summary')"));
    assert.equal(await evalExpr("document.activeElement.id"), "basics-display-name", "Invalid form must focus the first error");
    console.log("PASS: empty submission identifies errors and shifts focus");

    async function fill(id, value) {
      const script = "(function(){const el=document.getElementById(" + JSON.stringify(id) + ");" +
        "const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;" +
        "setter.call(el," + JSON.stringify(value) + ");" +
        "el.dispatchEvent(new Event('input',{bubbles:true}));" +
        "el.dispatchEvent(new Event('change',{bubbles:true}));return el.value;})()";
      assert.equal(await evalExpr(script), value);
      await sleep(90);
    }

    await fill("basics-display-name", "Sample Member");
    await fill("basics-date-of-birth", "2014-01-01");
    await fill("basics-locality", "Austin");
    await fill("basics-country", "United States");
    await evalExpr("document.querySelector('button[type=submit]').click()");
    await until(async () => await evalExpr("!!document.getElementById('basics-date-of-birth-error')"));
    assert.match(await evalExpr("document.getElementById('basics-date-of-birth-error').textContent"), /at least 18/);
    console.log("PASS: minor is blocked with age-related error");

    await fill("basics-date-of-birth", "2000-08-25");
    await evalExpr("document.querySelector('button[type=submit]').click()");
    await until(async () => await evalExpr("document.body.innerText.includes('Basics validated')"));
    console.log("PASS: valid draft advances to local-only completion");

    stop(dev);
    dev = null;
    prod = startServer("start", 3188);
    await until(async () => (await fetch(prodUrl + "/")).status === 200);
    assert.equal((await fetch(prodUrl + "/onboarding/basics")).status, 404);
    assert.equal((await fetch(prodUrl + "/ui-kit")).status, 404);
    console.log("PASS: development-only routes return 404 in production");
  } finally {
    connection?.socket?.close();
    chrome?.kill("SIGTERM");
    stop(dev);
    stop(prod);
    try {
      rmSync(profileDir, { recursive: true, force: true, maxRetries: 12, retryDelay: 200 });
    } catch {
      // The runner is ephemeral; Chrome can still flush profile files after SIGTERM.
      console.warn("Temporary Chrome profile cleanup deferred to CI runner shutdown.");
    }
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
