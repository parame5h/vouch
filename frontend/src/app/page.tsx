"use client";

import { useEffect, useMemo, useState } from "react";
import {
  useAccount,
  useConnect,
  useDisconnect,
  useReadContract,
  useWriteContract,
  useWaitForTransactionReceipt,
} from "wagmi";
import { baseSepolia } from "wagmi/chains";
import { formatUnits } from "viem";
import { AlertTriangle, Check, Copy, ExternalLink, Plus, ShieldCheck, X } from "lucide-react";
import {
  ESCROW_ADDRESS,
  MOCK_USDC_ADDRESS,
  LOCKSTEP_ESCROW_ABI,
  MOCK_USDC_ABI,
} from "@/lib/abi";
import { Header } from "@/components/Header";
import { EscrowCard } from "@/components/EscrowCard";
import { NewEscrowDrawer } from "@/components/NewEscrowDrawer";
import {
  ROLE_COPY,
  formatContractError,
  shortAddr,
  type EscrowItem,
  type PendingIntent,
  type RoleTab,
} from "@/types/escrow";

export default function Dashboard() {
  const { address, isConnected, chain } = useAccount();
  const { connect, connectors, error: connectError } = useConnect();
  const { disconnect } = useDisconnect();

  const [mounted, setMounted] = useState(false);
  const [tab, setTab] = useState<RoleTab>("client");
  const [showModal, setShowModal] = useState(false);
  const [showUnverified, setShowUnverified] = useState(false);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const [pendingIntent, setPendingIntent] = useState<PendingIntent>(null);
  const [dismissedError, setDismissedError] = useState<string | null>(null);

  const [deliverableInputs, setDeliverableInputs] = useState<Record<string, string>>({});
  const [splitBps, setSplitBps] = useState<Record<string, number>>({});

  useEffect(() => {
    setMounted(true);
    const id = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000);
    return () => clearInterval(id);
  }, []);

  const connected = mounted && isConnected;
  const activeChainName = mounted && chain?.name ? chain.name : "Base Sepolia";

  const { data: balance, refetch: refetchBal } = useReadContract({
    address: MOCK_USDC_ADDRESS,
    abi: MOCK_USDC_ABI,
    functionName: "balanceOf",
    args: address ? [address] : undefined,
    query: { enabled: !!address },
  });

  const { data: allowance = 0n, refetch: refetchAllowance } = useReadContract({
    address: MOCK_USDC_ADDRESS,
    abi: MOCK_USDC_ABI,
    functionName: "allowance",
    args: address ? [address, ESCROW_ADDRESS] : undefined,
    query: { enabled: !!address },
  });

  const { data: rawEscrows = [], refetch: refetchEscrows } = useReadContract({
    address: ESCROW_ADDRESS,
    abi: LOCKSTEP_ESCROW_ABI,
    functionName: "getUserEscrows",
    args: address ? [address] : undefined,
    query: { enabled: !!address },
  });

  const {
    data: txHash,
    writeContract,
    isPending,
    error: writeError,
    reset: resetWrite,
  } = useWriteContract();

  const {
    isLoading: isConfirming,
    isSuccess: isConfirmed,
    error: receiptError,
  } = useWaitForTransactionReceipt({
    hash: txHash,
  });

  useEffect(() => {
    if (isConfirmed) {
      refetchBal();
      refetchEscrows();
      refetchAllowance();
      if (pendingIntent === "create") {
        setShowModal(false);
      }
      setPendingIntent(null);
    }
  }, [isConfirmed, pendingIntent, refetchBal, refetchEscrows, refetchAllowance]);

  useEffect(() => {
    if (writeError || receiptError) {
      setPendingIntent(null);
    }
  }, [writeError, receiptError]);

  const allEscrows = rawEscrows as readonly EscrowItem[];

  const { trustedEscrows, unverifiedEscrows } = useMemo(() => {
    const trusted: EscrowItem[] = [];
    const unverified: EscrowItem[] = [];
    const targetToken = MOCK_USDC_ADDRESS.toLowerCase();
    for (const e of allEscrows) {
      if (e.token.toLowerCase() === targetToken) {
        trusted.push(e);
      } else {
        unverified.push(e);
      }
    }
    return { trustedEscrows: trusted, unverifiedEscrows: unverified };
  }, [allEscrows]);

  const visibleRoleEscrows = useMemo(() => {
    if (!address) return [];
    const me = address.toLowerCase();
    const pool = showUnverified ? [...allEscrows] : [...trustedEscrows];
    return pool.reverse().filter((e) => {
      if (tab === "client") return e.client.toLowerCase() === me;
      if (tab === "freelancer") return e.freelancer.toLowerCase() === me;
      return e.arbiter.toLowerCase() === me;
    });
  }, [allEscrows, trustedEscrows, showUnverified, address, tab]);

  // Metrics only count escrows funded with the configured mUSDC token contract.
  const stats = useMemo(() => {
    let tvl = 0n;
    let active = 0;
    let completed = 0;
    for (const e of trustedEscrows) {
      if (e.status <= 3) {
        tvl += e.amount;
        active++;
      } else if (e.status === 4) {
        completed++;
      }
    }
    return { tvl: formatUnits(tvl, 6), active, completed };
  }, [trustedEscrows]);

  const rawErrorText = formatContractError(writeError || receiptError || connectError);
  const activeError = rawErrorText && rawErrorText !== dismissedError ? rawErrorText : null;
  const isBusy = isPending || isConfirming;

  const explorerTxUrl =
    txHash && chain?.id === baseSepolia.id
      ? `https://sepolia.basescan.org/tx/${txHash}`
      : null;

  const handleCopy = (val: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(val).catch(() => {});
      setCopiedValue(val);
      setTimeout(() => setCopiedValue((cur) => (cur === val ? null : cur)), 1400);
    }
  };

  const clearError = () => {
    setDismissedError(rawErrorText || null);
    resetWrite();
  };

  const startTx = (intent: PendingIntent) => {
    setDismissedError(null);
    setPendingIntent(intent);
  };

  const copy = ROLE_COPY[tab];

  return (
    <div className="ledger-grid min-h-screen bg-[#0E0E0D] text-[#EFECE6]">
      <Header
        connected={connected}
        address={address}
        chainName={activeChainName}
        balance={balance}
        isBusy={isBusy}
        onFaucet={() => {
          startTx("action");
          writeContract({
            address: MOCK_USDC_ADDRESS,
            abi: MOCK_USDC_ABI,
            functionName: "faucet",
          });
        }}
        onConnect={() => connect({ connector: connectors[0] })}
        onDisconnect={() => disconnect()}
      />

      <main className="mx-auto max-w-6xl px-6 py-9">
        <div className="mb-7">
          <h1 className="font-serif text-3xl font-normal tracking-tight text-[#EFECE6]">
            {copy.title}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-[#8E8A80]">{copy.subtitle}</p>
        </div>

        {/* Metrics Strip (configured mUSDC only) */}
        <div className="mb-6 grid grid-cols-1 divide-y divide-[#2A2925] border border-[#2A2925] bg-[#141412] sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="px-6 py-5">
            <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#8E8A80]">
              Locked in mUSDC
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-[#EFECE6] tabular-nums">
              {Number(stats.tvl).toLocaleString()}{" "}
              <span className="text-xs font-normal text-[#8E8A80]">mUSDC</span>
            </div>
          </div>
          <div className="px-6 py-5">
            <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#8E8A80]">
              Active Escrows
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-[#EFECE6] tabular-nums">
              {stats.active}
            </div>
          </div>
          <div className="px-6 py-5">
            <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#8E8A80]">
              Completed
            </div>
            <div className="mt-2 font-mono text-2xl font-semibold tracking-tight text-[#EFECE6] tabular-nums">
              {stats.completed}
            </div>
          </div>
        </div>

        {/* Global Error Banner (when drawer is closed) */}
        {activeError && !showModal && (
          <div
            role="alert"
            className="mb-6 flex items-center justify-between gap-3 border border-[#D46A5E]/45 bg-[#D46A5E]/10 px-4 py-2.5 text-xs text-[#E5988E]"
          >
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>{activeError}</span>
            </span>
            <button
              type="button"
              onClick={clearError}
              aria-label="Dismiss error"
              className="text-[#D46A5E] hover:text-[#EFECE6]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Transaction Status Banner */}
        {txHash && (
          <div className="mb-6 flex items-center justify-between border border-[#2B3B31] bg-[#121814] px-4 py-2.5 text-xs">
            <span className="inline-flex items-center gap-2 text-[#98CCA9]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isConfirming ? "animate-pulse bg-[#D9A441]" : "bg-[#6FA883]"
                }`}
              />
              {isConfirming ? "Confirming transaction..." : "Transaction confirmed"}
            </span>
            {explorerTxUrl ? (
              <a
                data-testid="tx-hash"
                data-tx-hash={txHash}
                href={explorerTxUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-mono text-[#A6A298] transition-colors hover:text-[#EFECE6]"
              >
                {shortAddr(txHash)} <ExternalLink className="h-3 w-3" />
              </a>
            ) : (
              <button
                type="button"
                data-testid="tx-hash"
                data-tx-hash={txHash}
                onClick={() => handleCopy(txHash)}
                title="Copy local transaction hash"
                className="inline-flex items-center gap-1.5 font-mono text-[#A6A298] transition-colors hover:text-[#EFECE6]"
              >
                Local tx {shortAddr(txHash)}
                {copiedValue === txHash ? (
                  <Check className="h-3 w-3 text-[#6FA883]" />
                ) : (
                  <Copy className="h-3 w-3 opacity-60" />
                )}
              </button>
            )}
          </div>
        )}

        {/* Unverified Token Warning Strip */}
        {connected && unverifiedEscrows.length > 0 && (
          <div className="mb-5 flex items-center justify-between border border-[#D9A441]/35 bg-[#D9A441]/10 px-4 py-2 text-xs text-[#D9A441]">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              {unverifiedEscrows.length} escrow{unverifiedEscrows.length === 1 ? "" : "s"} using an
              unrecognized token contract {unverifiedEscrows.length === 1 ? "is" : "are"} excluded
              from mUSDC totals.
            </span>
            <button
              type="button"
              onClick={() => setShowUnverified((v) => !v)}
              className="border border-[#D9A441]/40 px-2.5 py-1 font-mono text-[11px] hover:bg-[#D9A441]/15"
            >
              {showUnverified ? "Hide unverified" : "Show unverified"}
            </button>
          </div>
        )}

        {/* Role Switcher & Primary Action */}
        <div className="mb-6 flex items-center justify-between border-b border-[#2A2925] pb-3">
          <div className="flex gap-1.5">
            {(["client", "freelancer", "arbiter"] as RoleTab[]).map((r) => (
              <button
                key={r}
                onClick={() => setTab(r)}
                className={`border px-3.5 py-1.5 text-sm font-medium capitalize transition-colors ${
                  tab === r
                    ? "border-[#3A3832] bg-[#1B1B18] text-[#EFECE6]"
                    : "border-transparent text-[#8E8A80] hover:text-[#D8D3C8]"
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <button
            onClick={() => {
              setDismissedError(null);
              refetchAllowance();
              setShowModal(true);
            }}
            disabled={!connected}
            className="inline-flex items-center gap-1.5 border border-[#E8DFCE] bg-[#E8DFCE] px-4 py-1.5 text-xs font-semibold tracking-wide text-[#0E0E0D] transition-colors hover:bg-[#F3ECE0] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" /> New Escrow
          </button>
        </div>

        {/* Escrow List */}
        {!connected ? (
          <div className="border border-[#2A2925] bg-[#141412] px-8 py-16 text-center">
            <ShieldCheck className="mx-auto mb-3 h-6 w-6 text-[#8E8A80]" />
            <div className="font-serif text-xl text-[#EFECE6]">Connect an EVM wallet</div>
            <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-[#8E8A80]">
              Connect MetaMask to view escrows, mint test mUSDC, or create a new milestone escrow.
            </p>
          </div>
        ) : visibleRoleEscrows.length === 0 ? (
          <div className="border border-[#2A2925] bg-[#141412] px-8 py-14 text-center">
            <div className="font-serif text-lg text-[#EFECE6]">
              No escrows found under your <span className="capitalize">{tab}</span> role.
            </div>
            <p className="mt-1.5 text-xs text-[#8E8A80]">
              {tab === "client"
                ? "Mint 1,000 mUSDC from the header faucet and open a new escrow to get started."
                : "Switch wallet accounts or wait for a client to assign this address."}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {visibleRoleEscrows.map((e) => {
              const idStr = e.id.toString();
              return (
                <EscrowCard
                  key={idStr}
                  escrow={e}
                  tab={tab}
                  address={address}
                  now={now}
                  isBusy={isBusy}
                  copiedAddr={copiedValue}
                  deliverableInput={deliverableInputs[idStr] || ""}
                  splitBps={splitBps[idStr] ?? 5000}
                  onCopy={handleCopy}
                  onDeliverableChange={(val) =>
                    setDeliverableInputs({ ...deliverableInputs, [idStr]: val })
                  }
                  onSplitChange={(bps) => setSplitBps({ ...splitBps, [idStr]: bps })}
                  onAcceptArbiter={(id) => {
                    startTx("action");
                    writeContract({
                      address: ESCROW_ADDRESS,
                      abi: LOCKSTEP_ESCROW_ABI,
                      functionName: "acceptArbiter",
                      args: [id],
                    });
                  }}
                  onAcceptJob={(id) => {
                    startTx("action");
                    writeContract({
                      address: ESCROW_ADDRESS,
                      abi: LOCKSTEP_ESCROW_ABI,
                      functionName: "acceptJob",
                      args: [id],
                    });
                  }}
                  onCancel={(id) => {
                    startTx("action");
                    writeContract({
                      address: ESCROW_ADDRESS,
                      abi: LOCKSTEP_ESCROW_ABI,
                      functionName: "cancelEscrow",
                      args: [id],
                    });
                  }}
                  onSubmitWork={(id, url) => {
                    startTx("action");
                    writeContract({
                      address: ESCROW_ADDRESS,
                      abi: LOCKSTEP_ESCROW_ABI,
                      functionName: "submitWork",
                      args: [id, url],
                    });
                  }}
                  onApproveRelease={(id) => {
                    startTx("action");
                    writeContract({
                      address: ESCROW_ADDRESS,
                      abi: LOCKSTEP_ESCROW_ABI,
                      functionName: "approveAndRelease",
                      args: [id],
                    });
                  }}
                  onClaimAutoRelease={(id) => {
                    startTx("action");
                    writeContract({
                      address: ESCROW_ADDRESS,
                      abi: LOCKSTEP_ESCROW_ABI,
                      functionName: "claimAutoRelease",
                      args: [id],
                    });
                  }}
                  onRaiseDispute={(id) => {
                    startTx("action");
                    writeContract({
                      address: ESCROW_ADDRESS,
                      abi: LOCKSTEP_ESCROW_ABI,
                      functionName: "raiseDispute",
                      args: [id],
                    });
                  }}
                  onResolveDispute={(id, bps) => {
                    startTx("action");
                    writeContract({
                      address: ESCROW_ADDRESS,
                      abi: LOCKSTEP_ESCROW_ABI,
                      functionName: "resolveDispute",
                      args: [id, bps],
                    });
                  }}
                  onClaimTimeout={(id) => {
                    startTx("action");
                    writeContract({
                      address: ESCROW_ADDRESS,
                      abi: LOCKSTEP_ESCROW_ABI,
                      functionName: "claimDisputeTimeout",
                      args: [id],
                    });
                  }}
                />
              );
            })}
          </div>
        )}
      </main>

      <NewEscrowDrawer
        open={showModal}
        clientAddress={address}
        allowance={allowance}
        isBusy={isBusy}
        pendingIntent={pendingIntent}
        errorMessage={activeError}
        onClearError={clearError}
        onClose={() => setShowModal(false)}
        onApprove={(parsedAmount) => {
          startTx("approve");
          writeContract({
            address: MOCK_USDC_ADDRESS,
            abi: MOCK_USDC_ABI,
            functionName: "approve",
            args: [ESCROW_ADDRESS, parsedAmount],
          });
        }}
        onCreate={(args) => {
          startTx("create");
          writeContract({
            address: ESCROW_ADDRESS,
            abi: LOCKSTEP_ESCROW_ABI,
            functionName: "createEscrow",
            args: [
              args.freelancer,
              args.arbiter,
              args.parsedAmount,
              args.deliveryDuration,
              args.reviewPeriod,
              args.disputeTimeout,
            ],
          });
        }}
      />
    </div>
  );
}
