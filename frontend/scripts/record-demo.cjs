/* Records the walkthrough video shown on the Demo page.
 *
 * It drives the built site (vite preview) in Sandbox mode with Playwright, overlays captions and a cursor,
 * and writes the raw recording plus the chapter timestamps. scripts/encode-demo.sh turns that into the
 * seekable MP4/WebM files in public/demo.
 *
 *   npm run build && npx vite preview --port 4173 &
 *   node scripts/record-demo.cjs            # full recording
 *   DRY=1 node scripts/record-demo.cjs      # fast logic check, no video
 */
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const BASE = process.env.BASE || "http://127.0.0.1:4173/";
const OUT = process.env.OUT || path.join(__dirname, "..", ".demo-raw");
const DRY = !!process.env.DRY;
const F = DRY ? 0.08 : 1; // time scale for pauses and typing
const W = 1280, H = 720;

const OVERLAY = `
(() => {
  if (window.__demoOverlay) return; window.__demoOverlay = true;
  const boot = () => {
  const css = document.createElement('style');
  css.textContent = \`
    #demo-cap{position:fixed;left:50%;bottom:26px;transform:translateX(-50%) translateY(14px);z-index:2147483000;max-width:min(860px,86vw);
      background:rgba(20,27,48,.94);color:#f6f1e6;padding:12px 22px 13px;border-radius:6px;border-left:5px solid #c79a45;
      box-shadow:0 10px 34px rgba(10,14,28,.35);font:500 18px/1.38 'IBM Plex Sans',system-ui,sans-serif;opacity:0;transition:opacity .35s,transform .35s;pointer-events:none}
    #demo-cap.on{opacity:1;transform:translateX(-50%) translateY(0)}
    #demo-cap small{display:block;font:600 11px 'IBM Plex Sans',sans-serif;letter-spacing:.2em;text-transform:uppercase;color:#e3c27a;margin-bottom:3px}
    #demo-cur{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483600;pointer-events:none;transform:translate(-100px,-100px);transition:none;filter:drop-shadow(0 2px 3px rgba(0,0,0,.35))}
    .demo-rip{position:fixed;z-index:2147483500;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;border:3px solid #7a1f2b;pointer-events:none;animation:demorip .55s ease-out forwards}
    @keyframes demorip{to{transform:scale(4.2);opacity:0}}
  \`;
  document.documentElement.appendChild(css);
  const cap = document.createElement('div'); cap.id = 'demo-cap'; document.documentElement.appendChild(cap);
  const cur = document.createElement('div'); cur.id = 'demo-cur';
  cur.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l15 9.5-6.6 1.4 3.9 7.1-3 1.7-3.9-7.1L4.5 19z" fill="#fff" stroke="#111a33" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  document.documentElement.appendChild(cur);
  addEventListener('mousemove', (e) => { cur.style.transform = 'translate(' + (e.clientX - 4) + 'px,' + (e.clientY - 2) + 'px)'; }, true);
  addEventListener('mousedown', (e) => { const r = document.createElement('div'); r.className = 'demo-rip'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.documentElement.appendChild(r); setTimeout(() => r.remove(), 700); }, true);
  window.__cap = (title, text) => { if (!text && !title) { cap.classList.remove('on'); return; } cap.innerHTML = (title ? '<small>' + title + '</small>' : '') + (text || ''); cap.classList.add('on'); };
  };
  if (document.documentElement) boot(); else document.addEventListener('readystatechange', () => { if (document.documentElement && !window.__demoBooted) { window.__demoBooted = true; boot(); } });
})();`;

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: 1,
    ...(DRY ? {} : { recordVideo: { dir: OUT, size: { width: W, height: H } } }),
  });
  await ctx.addInitScript(() => { try { localStorage.setItem("casebook.sandbox", "1"); localStorage.removeItem("casebook.wallet.rdns"); } catch {} });
  await ctx.addInitScript(OVERLAY);
  const p = await ctx.newPage();
  const t0 = Date.now();
  const errors = [];
  p.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  const chapters = [];
  const now = () => (Date.now() - t0) / 1000;

  const pause = (ms) => p.waitForTimeout(Math.max(30, ms * F));
  const cap = (title, text) => p.evaluate(([a, b]) => window.__cap && window.__cap(a, b), [title, text]);
  const chapter = async (title, blurb) => { chapters.push({ t: Math.max(0, +(now() - 0.2).toFixed(1)), title, blurb }); console.log(`[${now().toFixed(1)}s] ${title}`); await cap(title, blurb); };
  let mx = W / 2, my = H / 2;
  const moveTo = async (x, y) => { const steps = DRY ? 2 : Math.max(14, Math.min(46, Math.round(Math.hypot(x - mx, y - my) / 22))); await p.mouse.move(x, y, { steps }); mx = x; my = y; };
  const target = async (loc) => {
    await loc.first().waitFor({ state: "visible", timeout: 30000 });
    await loc.first().scrollIntoViewIfNeeded();
    await pause(250);
    const b = await loc.first().boundingBox();
    return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  };
  const click = async (loc) => { const t = await target(loc); await moveTo(t.x, t.y); await pause(260); await p.mouse.click(t.x, t.y); await pause(350); };
  const type = async (loc, text, delay = 14) => { await click(loc); await p.keyboard.type(text, { delay: DRY ? 0 : delay }); await pause(350); };
  const scrollTo = async (y) => { await p.evaluate(([yy, d]) => window.scrollTo({ top: yy, behavior: d ? "auto" : "smooth" }), [y, DRY]); await pause(1000); };
  const scrollToId = async (id, off = 130) => { await p.evaluate(([i, o, d]) => { const el = document.querySelector('[data-testid="' + i + '"]'); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - o, behavior: d ? 'auto' : 'smooth' }); }, [id, off, DRY]); await pause(1100); };
  const link = (name) => p.getByRole("link", { name, exact: true }).first();

  // ---- wallet approval + progress dialog helpers
  const approve = async (note) => {
    await p.getByTestId("wallet-sheet").waitFor({ timeout: 30000 });
    if (note) await cap(null, note);
    await pause(1700);
    await click(p.getByTestId("wallet-confirm"));
  };
  const finishTx = async ({ follow = false } = {}) => {
    const next = p.locator(".tx-foot .btn:not(.secondary)");
    await next.waitFor({ timeout: 120000 });
    await pause(1700);
    if (follow) await click(p.locator(".notice.good a").first()); else await click(next);
    await pause(500);
  };
  const persona = async (i, label) => {
    await cap(null, label);
    await click(p.getByTestId("persona"));
    await p.getByTestId("persona").selectOption({ index: i });
    await pause(1400);
  };

  try {
    // ======================================================= 1. welcome
    await p.goto(BASE + "#/");
    await p.waitForSelector(".hero h1");
    await pause(500);
    await chapter("Welcome", "Casebook is a common-law court on GenLayer: AI validators rule, and the next bench must answer to every earlier ruling.");
    await pause(4500);
    await scrollTo(560); await cap("Welcome", "Live numbers come straight from the contract. Everything you see here can be read without a wallet.");
    await pause(3800);
    await scrollTo(1250); await pause(3000);
    await scrollTo(0); await pause(600);

    // ======================================================= 2. wallet
    await chapter("Connect a wallet", "Wallets are discovered with EIP-6963: every installed wallet announces itself, so you pick one by name.");
    await click(p.getByTestId("connect"));
    await pause(3200);
    await click(p.locator(".wallet-opt"));
    await approve("The wallet asks you to approve the connection.");
    await p.getByTestId("network-banner").waitFor({ timeout: 20000 });
    await cap("Switch network", "The wallet is on the wrong chain, so Casebook says so and offers a one-click switch to GenLayer Studionet.");
    await pause(3600);
    await click(p.getByTestId("switch-network"));
    await approve("Approve adding and switching to GenLayer Studionet (chain 61999).");
    await p.getByTestId("network-banner").waitFor({ state: "detached", timeout: 20000 });
    await cap("Connected", "Connected on Studionet. The button shows your account.");
    await pause(2600);
    await chapter("Disconnect works too", "Open the account menu and press Disconnect. The site forgets the wallet and stays disconnected after a reload.");
    await click(p.getByTestId("wallet-button"));
    await pause(1800);
    await click(p.getByTestId("disconnect"));
    await pause(2200);
    await cap("Disconnect works too", "Disconnected. Connect again to continue.");
    await click(p.getByTestId("connect"));
    await click(p.locator(".wallet-opt"));
    await approve("Reconnect as Alice, the founder.");
    await pause(1800);

    // ======================================================= 3. browse
    await chapter("Browse the charters", "A charter is a short book of rules. Each one sets its own stake and time windows.");
    await click(link("Charters"));
    await p.waitForSelector(".volume");
    await pause(3600);
    await click(p.locator(".volume").first());
    await p.getByTestId("founder-panel").or(p.locator(".articles")).first().waitFor();
    await cap("Browse the charters", "Articles are the rules the bench may rely on. Cases and case law live in the tabs below.");
    await scrollTo(380);
    await pause(3600);
    await scrollTo(0);

    // ======================================================= 4. found
    await chapter("Found a charter", "Anyone can found a charter. Pick a title, a stake per side and the time windows.");
    await click(link("Charters"));
    await click(p.getByRole("link", { name: "Found a charter" }).first());
    await type(p.getByTestId("charter-title"), "Reading Circle Lending Charter", 30);
    await pause(400);
    const stake = p.getByTestId("charter-stake");
    await click(stake); await p.keyboard.press("Control+A"); await p.keyboard.type("0.1", { delay: DRY ? 0 : 90 });
    await cap("Found a charter", "The preview shows the cover of the new book as you type.");
    await pause(2800);
    await click(p.getByTestId("charter-submit"));
    await approve("Every action is a transaction you confirm in your wallet.");
    await finishTx();
    await p.waitForURL(/charters\/3/, { timeout: 20000 });

    await chapter("Write the articles", "The founder adds articles while the charter is a draft. Each article is one plain sentence.");
    const articles = [
      "A member must return a borrowed book within thirty days of borrowing it.",
      "A member who damages a borrowed book must pay for a replacement copy.",
      "The condition of a book is judged on the photograph taken at check-out.",
    ];
    for (const a of articles) {
      await type(p.getByTestId("article-text"), a, 12);
      await click(p.getByTestId("add-article"));
      await approve();
      await finishTx();
    }
    await chapter("Ratify", "Ratifying asks the validators to check that no two articles contradict each other. After that the charter is in force and can never change.");
    await click(p.getByTestId("ratify"));
    await approve("An AI call: the validators deliberate. Watch the progress steps.");
    await finishTx();
    await pause(1200);
    await cap("Ratify", "In force. Cases can now be filed under it.");
    await pause(2600);

    // ======================================================= 5. file a case
    await chapter("File a case", "Switch to Bram, who lent a novel and wants it paid for. He pleads articles 1 and 2 and stakes 0.1 GEN.");
    await persona(1, "Switching the account to Bram, the claimant.");
    await click(p.getByTestId("file-case-cta"));
    await type(p.getByTestId("file-claim"), "Cleo kept my novel far too long and must pay for it.", 16);
    await type(p.getByTestId("file-facts"), "I lent Cleo my novel. She kept the borrowed book for ninety days, far beyond thirty days of borrowing it, and returned it with a damaged spine. A member must return a borrowed book within thirty days, and a member who damages a borrowed book must pay for a replacement copy.", 7);
    await click(p.getByTestId("file-art-1"));
    await click(p.getByTestId("file-art-2"));
    await cap("File a case", "The right-hand panel shows which earlier rulings would bind the bench on the articles you plead.");
    await pause(2400);
    await click(p.getByTestId("file-submit"));
    await approve("The stake travels with the transaction. If the court refuses the filing, the stake comes back as a credit.");
    await finishTx({ follow: true });
    await p.waitForURL(/cases\/4/, { timeout: 20000 });
    await pause(1600);

    // ======================================================= 6. answer
    await chapter("Answer the case", "Cleo takes the other side. She stakes the same amount and pleads article 3.");
    await persona(2, "Switching the account to Cleo, the respondent.");
    await type(p.getByTestId("answer-statement"), "The spine was already damaged at check-out, as the photograph taken at check-out shows. The condition of a book is judged on that photograph.", 10);
    await click(p.getByTestId("answer-art-3"));
    await pause(1200);
    await click(p.getByTestId("answer-submit"));
    await approve();
    await finishTx();
    await pause(1200);

    // ======================================================= 7. the bench
    await chapter("Call the bench", "Anyone can call the bench once a case is answered. The validators read both sides and the binding case law, then rule.");
    await persona(3, "Switching the account to Dara, a bystander. Anyone may call the bench.");
    await click(p.getByTestId("hear"));
    await approve("This is an AI call, so the validators take a while to deliberate.");
    await finishTx();
    await pause(900);
    await scrollTo(0);
    await cap("Call the bench", "Upheld: the claimant wins. Scrolling down to the ruling.");
    await pause(2600);
    await scrollToId("ruling-0");
    await cap("Call the bench", "The ruling states its holding, the articles it relied on and the verdict stamp.");
    await pause(5200);

    // ======================================================= 8. appeal
    await chapter("Appeal", "The loser may appeal within the appeal window by posting a bond of twice the stake and saying what the first bench got wrong.");
    await persona(2, "Back to Cleo, who lost and appeals.");
    await scrollTo(300);
    await type(p.getByTestId("appeal-grounds"), "The first bench ignored article 3. The condition of a book is judged on the photograph taken at check-out, and that photograph shows a damaged spine, so the borrower owes nothing for damage.", 8);
    await pause(700);
    await click(p.getByTestId("appeal-submit"));
    await approve();
    await finishTx();
    await persona(3, "Dara calls the appeal bench.");
    await click(p.getByTestId("hear_appeal"));
    await approve();
    await finishTx();
    await scrollToId("ruling-1");
    await cap("Appeal", "Denied on appeal: the verdict was reversed. The winner is paid the stakes less the founder's fee.");
    await pause(5600);

    // ======================================================= 9. case law
    await chapter("Case law", "A ruling that survives becomes a binding precedent. The next bench must say whether it follows, distinguishes or overrules it.");
    await click(link("Case law"));
    await p.waitForSelector(".precedent, .empty", { timeout: 15000 });
    await pause(1500);
    await cap("Case law", "Pick a charter to read its reporter. Ours, the Reading Circle charter, now has its first precedent.");
    await p.getByTestId("law-charter").selectOption({ label: /Reading Circle/ }).catch(async () => {
      const v = await p.getByTestId("law-charter").locator("option", { hasText: "Reading Circle" }).first().getAttribute("value");
      await p.getByTestId("law-charter").selectOption(v);
    });
    await pause(2200);
    await scrollTo(300);
    await cap("Case law", "A ruling that survives becomes a binding precedent. The next bench must say whether it follows, distinguishes or overrules it.");
    await pause(5200);
    await scrollTo(0);

    // ======================================================= 10. finalize
    await chapter("Finalize after the window", "A ruling nobody appeals is finalized once the appeal window has passed. The sandbox has time-travel buttons for this.");
    await click(p.getByRole("button", { name: /\+3d/ }));
    await pause(1200);
    await p.goto(BASE + "#/cases/2");
    await p.getByTestId("finalize").waitFor({ timeout: 15000 });
    await cap("Finalize after the window", "Three days later case 2 can be finalized by anyone.");
    await pause(2600);
    await click(p.getByTestId("finalize"));
    await approve();
    await finishTx();
    await pause(1500);

    // ======================================================= 11. withdraw
    await chapter("Withdraw your winnings", "Payouts are credits, never pushed. The winner pulls them with Withdraw.");
    await persona(2, "Cleo won on appeal, so she has a credit waiting.");
    await click(link("My cases"));
    await p.getByTestId("credit").waitFor();
    await pause(3200);
    await click(p.getByTestId("withdraw"));
    await approve();
    await finishTx();
    await pause(2800);

    // ======================================================= 12. ledger + docs
    await chapter("The books always balance", "The Ledger page proves solvency: deposited equals paid plus owed plus locked.");
    await click(link("Ledger"));
    await p.getByTestId("balanced").waitFor({ timeout: 15000 }).catch(() => {});
    await pause(4200);
    await scrollTo(420); await pause(2600); await scrollTo(0);

    await chapter("Read the docs", "Fourteen documentation pages cover concepts, money, the full contract reference, wallets and integration code.");
    await click(link("Docs"));
    await p.waitForSelector(".docs-body");
    await pause(2600);
    await click(p.locator(".docs-nav a").nth(6));
    await pause(1500);
    await scrollTo(500);
    await pause(3600);
    await scrollTo(0);

    await chapter("Your turn", "Connect a wallet on GenLayer Studionet and file the first case. Source: github.com/reza9133/casebook");
    await click(link("Charters"));
    await pause(1200);
    await click(p.locator("header a").first());
    await pause(6500);
    await cap(null, null);
    await pause(600);
  } catch (e) {
    console.error("RECORDING FAILED at", now().toFixed(1), "s:", e.message.split("\n")[0]);
    await p.screenshot({ path: path.join(OUT, "failure.png") }).catch(() => {});
    errors.push("fatal: " + e.message);
  }

  const duration = +now().toFixed(1);
  fs.writeFileSync(path.join(OUT, "chapters.raw.json"), JSON.stringify({ duration, chapters, errors }, null, 2));
  const vid = DRY ? null : p.video();
  await ctx.close();
  if (vid) console.log("video:", await vid.path());
  await browser.close();
  console.log(errors.length ? "ERRORS: " + JSON.stringify(errors) : "no page errors", "| duration", duration, "s | chapters", chapters.length);
  process.exit(errors.length ? 1 : 0);
})();
