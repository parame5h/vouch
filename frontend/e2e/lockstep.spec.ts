import { test, expect, type Page, type Locator } from "@playwright/test";

const RPC_URL = "http://127.0.0.1:8545";
const CHAIN_ID_HEX = "0x7a69"; // 31337

const shortAddr = (a: string) => `${a.slice(0, 6)}...${a.slice(-4)}`;
const addrRegex = (a: string) => new RegExp(shortAddr(a).replace(/\./g, "\\."), "i");

async function rpcCall<T = any>(method: string, params: unknown[] = []): Promise<T> {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
  });
  const json = await res.json();
  if (json.error) {
    throw new Error(`RPC ${method} failed: ${json.error.message || JSON.stringify(json.error)}`);
  }
  return json.result as T;
}

async function syncAndAdvanceTime(page: Page, seconds: number) {
  await rpcCall("evm_increaseTime", [seconds]);
  await rpcCall("evm_mine");

  const block = await rpcCall<{ timestamp: string }>("eth_getBlockByNumber", [
    "latest",
    false,
  ]);
  const targetMs = (Number(BigInt(block.timestamp)) + 1) * 1000;
  const browserNowMs = await page.evaluate(() => Date.now());

  if (targetMs > browserNowMs) {
    await page.clock.fastForward(targetMs - browserNowMs);
  }
}

async function setupWallet(page: Page, initialAccount: string) {
  await page.exposeFunction("__e2eRpc", (method: string, params: unknown[]) =>
    rpcCall(method, params)
  );

  await page.addInitScript(
    ({ account, chainIdHex }) => {
      let currentAccount = account;
      const listeners = new Map<string, Set<(...args: any[]) => void>>();

      const emit = (event: string, payload: unknown) => {
        const set = listeners.get(event);
        if (!set) return;
        for (const fn of Array.from(set)) fn(payload);
      };

      const provider = {
        isMetaMask: true,
        isConnected: () => true,
        selectedAddress: currentAccount,
        chainId: chainIdHex,
        networkVersion: "31337",
        on(event: string, fn: (...args: any[]) => void) {
          if (!listeners.has(event)) listeners.set(event, new Set());
          listeners.get(event)!.add(fn);
          return provider;
        },
        addListener(event: string, fn: (...args: any[]) => void) {
          return provider.on(event, fn);
        },
        removeListener(event: string, fn: (...args: any[]) => void) {
          listeners.get(event)?.delete(fn);
          return provider;
        },
        off(event: string, fn: (...args: any[]) => void) {
          return provider.removeListener(event, fn);
        },
        async request({ method, params = [] }: { method: string; params?: any[] }) {
          if (method === "eth_requestAccounts" || method === "eth_accounts") {
            return [currentAccount];
          }
          if (method === "eth_chainId") return chainIdHex;
          if (method === "net_version") return "31337";
          if (method === "wallet_switchEthereumChain") return null;
          if (method === "wallet_addEthereumChain") return null;
          if (method === "wallet_requestPermissions") {
            return [{ parentCapability: "eth_accounts" }];
          }
          if (method === "eth_sendTransaction") {
            const tx = { ...(params[0] || {}), from: currentAccount };
            return (window as any).__e2eRpc(method, [tx]);
          }
          return (window as any).__e2eRpc(method, params);
        },
      };

      (window as any).ethereum = provider;
      window.dispatchEvent(new Event("ethereum#initialized"));

      const info = {
        uuid: "00000000-0000-4000-8000-000000000001",
        name: "Lockstep E2E Wallet",
        icon: "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1 1'/>",
        rdns: "dev.lockstep.e2e",
      };
      const announce = () => {
        window.dispatchEvent(
          new CustomEvent("eip6963:announceProvider", {
            detail: Object.freeze({ info, provider }),
          })
        );
      };
      window.addEventListener("eip6963:requestProvider", announce);
      announce();

      (window as any).__e2eSwitchAccount = (nextAccount: string) => {
        currentAccount = nextAccount;
        provider.selectedAddress = nextAccount;
        emit("accountsChanged", [nextAccount]);
      };
    },
    { account: initialAccount, chainIdHex: CHAIN_ID_HEX }
  );
}

async function switchAccount(page: Page, nextAccount: string) {
  await page.evaluate((acc) => (window as any).__e2eSwitchAccount(acc), nextAccount);
  await expect(page.locator("header")).toContainText(addrRegex(nextAccount));
  await expect(page.locator("header span", { hasText: /mUSDC$/ })).toBeVisible();
}

async function readBalance(page: Page): Promise<number> {
  const span = page.locator("header span", { hasText: /mUSDC$/ });
  await expect(span).toBeVisible();
  const text = await span.innerText();
  return Number(text.replace(/mUSDC/i, "").replace(/,/g, "").trim());
}

async function getCurrentTxHash(page: Page): Promise<string | null> {
  const el = page.getByTestId("tx-hash");
  if ((await el.count()) === 0) return null;
  return await el.getAttribute("data-tx-hash");
}

async function waitForConfirmedTx(page: Page, prevHash: string | null): Promise<string> {
  const el = page.getByTestId("tx-hash");
  await expect
    .poll(async () => ((await el.count()) === 0 ? null : await el.getAttribute("data-tx-hash")), {
      timeout: 15_000,
    })
    .not.toBe(prevHash);

  const txHash = (await el.getAttribute("data-tx-hash"))!;
  await expect(page.locator('a[href*="sepolia.basescan.org"]')).toHaveCount(0);

  await expect
    .poll(
      async () => {
        const receipt = await rpcCall<{ status?: string } | null>(
          "eth_getTransactionReceipt",
          [txHash]
        );
        return receipt?.status ?? null;
      },
      { timeout: 15_000 }
    )
    .toBe("0x1");

  return txHash;
}

async function clickRoleTab(page: Page, role: "client" | "freelancer" | "arbiter") {
  await page.getByRole("button", { name: new RegExp(`^${role}$`, "i") }).click();
}

function escrowCards(page: Page): Locator {
  return page.getByTestId("escrow-card");
}

function cardById(page: Page, idLabel: string): Locator {
  const escaped = idLabel.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return page
    .getByTestId("escrow-card")
    .filter({ has: page.locator("span", { hasText: new RegExp(`^${escaped}$`) }) });
}

async function ensureClientFunds(page: Page, minAmount: number) {
  const bal = await readBalance(page);
  if (bal < minAmount) {
    const prev = await getCurrentTxHash(page);
    await page.getByRole("button", { name: "Get 1,000 mUSDC" }).click();
    await waitForConfirmedTx(page, prev);
    await expect.poll(() => readBalance(page)).toBeGreaterThanOrEqual(minAmount);
  }
}

async function createEscrow(
  page: Page,
  opts: {
    freelancer: string;
    arbiter: string;
    amount: string;
    delivery: string;
    review: string;
    dispute: string;
  }
): Promise<string> {
  await clickRoleTab(page, "client");
  const prevTopId =
    (await escrowCards(page).count()) > 0
      ? (await escrowCards(page).first().locator("span", { hasText: /^#\d+$/ }).innerText()).trim()
      : null;

  await page.getByRole("button", { name: /New Escrow/i }).click();
  const modal = page.locator("div.fixed.inset-0");
  await expect(modal).toBeVisible();

  await modal.locator('input[placeholder="0x..."]').nth(0).fill(opts.freelancer);
  await modal.locator('input[placeholder="0x..."]').nth(1).fill(opts.arbiter);
  await modal.locator('input[type="number"]').nth(0).fill(opts.amount);
  await modal.locator('input[type="number"]').nth(1).fill(opts.delivery);
  await modal.locator('input[type="number"]').nth(2).fill(opts.review);
  await modal.locator('input[type="number"]').nth(3).fill(opts.dispute);

  const fundBtn = modal.getByRole("button", { name: "2. Fund Escrow" });
  await expect(fundBtn).toBeDisabled();

  const beforeApprove = await getCurrentTxHash(page);
  await modal.getByRole("button", { name: "1. Approve mUSDC" }).click();
  const afterApprove = await waitForConfirmedTx(page, beforeApprove);

  await expect(fundBtn).toBeEnabled({ timeout: 10_000 });
  await fundBtn.click();
  await waitForConfirmedTx(page, afterApprove);
  await expect(modal).toBeHidden({ timeout: 10_000 });

  await expect
    .poll(async () => {
      if ((await escrowCards(page).count()) === 0) return null;
      return (
        await escrowCards(page).first().locator("span", { hasText: /^#\d+$/ }).innerText()
      ).trim();
    })
    .not.toBe(prevTopId);

  return (
    await escrowCards(page).first().locator("span", { hasText: /^#\d+$/ }).innerText()
  ).trim();
}

async function confirmArbiterAndAcceptJob(
  page: Page,
  escrowId: string,
  arbiter: string,
  freelancer: string
) {
  // Freelancer cannot accept before arbiter opts in
  await switchAccount(page, freelancer);
  await clickRoleTab(page, "freelancer");
  const fCard = cardById(page, escrowId);
  await expect(fCard).toContainText("Funded");
  await expect(fCard.getByRole("button", { name: "Accept Job" })).toBeDisabled();

  // Arbiter opts in
  await switchAccount(page, arbiter);
  await clickRoleTab(page, "arbiter");
  const aCard = cardById(page, escrowId);
  const prevArbiter = await getCurrentTxHash(page);
  await aCard.getByRole("button", { name: "Accept Arbiter Role" }).click();
  await waitForConfirmedTx(page, prevArbiter);
  await expect(aCard).toContainText("Arbiter confirmed");

  // Freelancer accepts now
  await switchAccount(page, freelancer);
  await clickRoleTab(page, "freelancer");
  const acceptBtn = fCard.getByRole("button", { name: "Accept Job" });
  await expect(acceptBtn).toBeEnabled();
  const prevAccept = await getCurrentTxHash(page);
  await acceptBtn.click();
  await waitForConfirmedTx(page, prevAccept);
  await expect(fCard).toContainText("In Progress");
}

async function acceptAndSubmit(
  page: Page,
  escrowId: string,
  arbiter: string,
  freelancer: string,
  deliverableUrl = "https://github.com/parame5h/vouch"
) {
  await confirmArbiterAndAcceptJob(page, escrowId, arbiter, freelancer);
  const card = cardById(page, escrowId);
  const prev = await getCurrentTxHash(page);
  await card.getByPlaceholder("https://github.com/org/repo/pull/12").fill(deliverableUrl);
  await card.getByRole("button", { name: "Submit Work" }).click();
  await waitForConfirmedTx(page, prev);
  await expect(card).toContainText("Submitted");
}

test.describe("Lockstep E2E user flows", () => {
  let client = "";
  let freelancer = "";
  let arbiter = "";
  let runtimeErrors: string[] = [];

  test.beforeAll(async () => {
    const accounts = await rpcCall<string[]>("eth_accounts");
    if (accounts.length < 3) {
      throw new Error("Expected at least 3 unlocked accounts on http://127.0.0.1:8545");
    }
    [client, freelancer, arbiter] = accounts;
  });

  test.beforeEach(async ({ page }) => {
    runtimeErrors = [];
    page.on("pageerror", (err) => {
      console.log("[PAGEERROR]", err.message);
      runtimeErrors.push(err.message);
    });
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        console.log("[CONSOLE ERROR]", msg.text());
        if (/hydration/i.test(msg.text())) runtimeErrors.push(msg.text());
      }
    });

    await page.clock.install();
    await setupWallet(page, client);
    await page.goto("/");

    const header = page.locator("header");
    const connectBtn = page.getByRole("button", { name: "Connect Wallet" });
    const addrText = header.getByText(addrRegex(client));

    await expect(connectBtn.or(addrText)).toBeVisible({ timeout: 10_000 });
    if (await connectBtn.isVisible()) {
      await connectBtn.click();
    }

    await expect(header).toContainText(addrRegex(client), { timeout: 10_000 });
    await expect(header).toContainText("Hardhat", { timeout: 10_000 });
    await ensureClientFunds(page, 300);
  });

  test.afterEach(() => {
    expect(runtimeErrors, `Runtime/hydration errors: ${runtimeErrors.join("\n")}`).toEqual([]);
  });

  test("1. Happy path: create -> arbiter opt-in -> accept -> submit -> approve & release", async ({ page }) => {
    await switchAccount(page, freelancer);
    const freelancerBefore = await readBalance(page);

    await switchAccount(page, client);
    const escrowId = await createEscrow(page, {
      freelancer,
      arbiter,
      amount: "250",
      delivery: "86400",
      review: "60",
      dispute: "120",
    });

    await acceptAndSubmit(page, escrowId, arbiter, freelancer);

    await switchAccount(page, client);
    await clickRoleTab(page, "client");
    const card = cardById(page, escrowId);
    const prev = await getCurrentTxHash(page);
    await card.getByRole("button", { name: /Approve & Release/i }).click();
    await waitForConfirmedTx(page, prev);
    await expect(card).toContainText("Completed");

    await switchAccount(page, freelancer);
    await expect.poll(() => readBalance(page)).toBeCloseTo(freelancerBefore + 250, 2);
  });

  test("2. Cancel-rug protection: locked after accept until delivery deadline", async ({ page }) => {
    const clientBefore = await readBalance(page);
    const escrowId = await createEscrow(page, {
      freelancer,
      arbiter,
      amount: "100",
      delivery: "5",
      review: "60",
      dispute: "120",
    });

    await confirmArbiterAndAcceptJob(page, escrowId, arbiter, freelancer);

    await switchAccount(page, client);
    await clickRoleTab(page, "client");
    const cCard = cardById(page, escrowId);
    await expect(cCard.getByRole("button", { name: /Locked Until Deadline/i })).toBeDisabled();

    await syncAndAdvanceTime(page, 6);
    const cancelBtn = cCard.getByRole("button", { name: /Cancel \(Deadline Missed\)/i });
    await expect(cancelBtn).toBeEnabled();

    const prevCancel = await getCurrentTxHash(page);
    await cancelBtn.click();
    await waitForConfirmedTx(page, prevCancel);
    await expect(cCard).toContainText("Refunded");
    await expect.poll(() => readBalance(page)).toBeCloseTo(clientBefore, 2);
  });

  test("3. Auto-release & anti-frontrun: blocks late dispute after review window", async ({ page }) => {
    await switchAccount(page, freelancer);
    const freelancerBefore = await readBalance(page);

    await switchAccount(page, client);
    const escrowId = await createEscrow(page, {
      freelancer,
      arbiter,
      amount: "100",
      delivery: "60",
      review: "5",
      dispute: "60",
    });

    await acceptAndSubmit(page, escrowId, arbiter, freelancer);

    const fCard = cardById(page, escrowId);
    await expect(fCard).toContainText(/Auto-release in \d+s/);
    await syncAndAdvanceTime(page, 6);
    await expect(fCard).toContainText("Auto-release unlocked");

    await switchAccount(page, client);
    await clickRoleTab(page, "client");
    const cCard = cardById(page, escrowId);
    await expect(cCard.getByRole("button", { name: /Raise Dispute/i })).toBeDisabled();

    await switchAccount(page, freelancer);
    await clickRoleTab(page, "freelancer");
    const prev = await getCurrentTxHash(page);
    await fCard.getByRole("button", { name: "Claim Auto-Release" }).click();
    await waitForConfirmedTx(page, prev);
    await expect(fCard).toContainText("Completed");

    await expect.poll(() => readBalance(page)).toBeCloseTo(freelancerBefore + 100, 2);
  });

  test("4a. Dispute ruling: arbiter executes 70/30 split", async ({ page }) => {
    await switchAccount(page, freelancer);
    const freelancerBefore = await readBalance(page);

    await switchAccount(page, client);
    const clientBefore = await readBalance(page);
    const escrowId = await createEscrow(page, {
      freelancer,
      arbiter,
      amount: "100",
      delivery: "60",
      review: "120",
      dispute: "120",
    });

    await acceptAndSubmit(page, escrowId, arbiter, freelancer);

    await switchAccount(page, client);
    await clickRoleTab(page, "client");
    const cCard = cardById(page, escrowId);
    const prevDispute = await getCurrentTxHash(page);
    await cCard.getByRole("button", { name: /Raise Dispute/i }).click();
    await waitForConfirmedTx(page, prevDispute);
    await expect(cCard).toContainText("Disputed");

    await switchAccount(page, arbiter);
    await clickRoleTab(page, "arbiter");
    const aCard = cardById(page, escrowId);
    await aCard.locator('input[type="range"]').fill("7000");

    const prevRule = await getCurrentTxHash(page);
    await aCard.getByRole("button", { name: "Execute Ruling" }).click();
    await waitForConfirmedTx(page, prevRule);
    await expect(aCard).toContainText("Completed");

    await switchAccount(page, freelancer);
    await expect.poll(() => readBalance(page)).toBeCloseTo(freelancerBefore + 70, 2);

    await switchAccount(page, client);
    await expect.poll(() => readBalance(page)).toBeCloseTo(clientBefore - 70, 2);
  });

  test("4b. Dispute timeout fallback: 50/50 split when accepted arbiter disappears", async ({ page }) => {
    await switchAccount(page, freelancer);
    const freelancerBefore = await readBalance(page);

    await switchAccount(page, client);
    const clientBefore = await readBalance(page);
    const escrowId = await createEscrow(page, {
      freelancer,
      arbiter,
      amount: "100",
      delivery: "60",
      review: "120",
      dispute: "5",
    });

    await acceptAndSubmit(page, escrowId, arbiter, freelancer);

    await switchAccount(page, client);
    await clickRoleTab(page, "client");
    const cCard = cardById(page, escrowId);
    const prevDispute = await getCurrentTxHash(page);
    await cCard.getByRole("button", { name: /Raise Dispute/i }).click();
    await waitForConfirmedTx(page, prevDispute);
    await expect(cCard).toContainText("Disputed");

    const fallbackBtn = cCard.getByRole("button", { name: /Claim 50\/50 Fallback Split/i });
    await expect(fallbackBtn).toBeDisabled();
    await syncAndAdvanceTime(page, 6);
    await expect(fallbackBtn).toBeEnabled();

    const prevFallback = await getCurrentTxHash(page);
    await fallbackBtn.click();
    await waitForConfirmedTx(page, prevFallback);
    await expect(cCard).toContainText("Completed");

    await expect.poll(() => readBalance(page)).toBeCloseTo(clientBefore - 50, 2);
    await switchAccount(page, freelancer);
    await expect.poll(() => readBalance(page)).toBeCloseTo(freelancerBefore + 50, 2);
  });
});
