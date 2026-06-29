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
import { formatUnits, parseUnits } from "viem";
import { Plus, ExternalLink, ShieldCheck } from "lucide-react";
import {
  ESCROW_ADDRESS,
  MOCK_USDC_ADDRESS,
  LOCKSTEP_ESCROW_ABI,
  MOCK_USDC_ABI,
} from "@/lib/abi";
import { Header } from "@/components/Header";
import { EscrowCard } from "@/components/EscrowCard";
import { NewEscrowDrawer } from "@/components/NewEscrowDrawer";
import { ROLE_COPY, shortAddr, type EscrowItem, type RoleTab } from "@/types/escrow";

export default function Dashboard() {
  const { address, isConnected, chain } = useAccount();
  const { connect, connectors } = useConnect();
  const { disconnect } = useDisconnect();

  const [mounted, setMounted] = useState(false);
  const [tab, setTab] = useState<RoleTab>("client");
  const [showModal, setShowModal] = useState(false);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  const [copiedAddr, setCopiedAddr] = useState<string | null>(null);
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

  const { data: escrows = [], refetch: refetchEscrows } = useReadContract({
    address: ESCROW_ADDRESS,
    abi: LOCKSTEP_ESCROW_ABI,
    functionName: "getUserEscrows",
    args: address ? [address] : undefined,
    query: { enabled: !!address },
  });

  const { data: txHash, writeContract, isPending } = useWriteContract();
  const { isLoading: isConfirming, isSuccess: isConfirmed } = useWaitForTransactionReceipt({
    hash: txHash,
  });

  useEffect(() => {
    if (isConfirmed) {
      refetchBal();
      refetchEscrows();
    }
  }, [isConfirmed, refetchBal, refetchEscrows]);

  const filtered = useMemo(() => {
    if (!address) return [];
    const me = address.toLowerCase();
    return [...(escrows as readonly EscrowItem[])]
      .reverse()
      .filter((e) => {
        if (tab === "client") return e.client.toLowerCase() === me;
        if (tab === "freelancer") return e.freelancer.toLowerCase() === me;
        return e.arbiter.toLowerCase() === me;
      });
  }, [escrows, address, tab]);

  const isBusy = isPending || isConfirming;
  const copy = ROLE_COPY[tab];

  return (
    <div className="ledger-grid min-h-screen bg-[#0E0E0D] text-[#EFECE6]">
      <Header
        connected={connected}
        address={address}
        chainName={activeChainName}
        balance={balance}
        isBusy={isBusy}
        onFaucet={() =>
          writeContract({ address: MOCK_USDC_ADDRESS, abi: MOCK_USDC_ABI, functionName: "faucet" })
        }
        onConnect={() => connect({ connector: connectors[0] })}
        onDisconnect={() => disconnect()}
      />
      <main className="mx-auto max-w-6xl px-6 py-9">
        <div className="mb-7">
          <h1 className="font-serif text-3xl font-normal tracking-tight text-[#EFECE6]">{copy.title}</h1>
          <p className="mt-1.5 text-sm text-[#8E8A80]">{copy.subtitle}</p>
        </div>

        {txHash && (
          <div className="mb-6 flex items-center justify-between border border-[#2B3B31] bg-[#121814] px-4 py-2.5 text-xs">
            <span className="text-[#98CCA9]">{isConfirming ? "Confirming..." : "Transaction confirmed"}</span>
            <a href={`https://sepolia.basescan.org/tx/${txHash}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-mono text-[#A6A298]">
              {shortAddr(txHash)} <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}

        <div className="mb-6 flex items-center justify-between border-b border-[#2A2925] pb-3">
          <div className="flex gap-1.5">
            {(["client", "freelancer", "arbiter"] as RoleTab[]).map((r) => (
              <button key={r} onClick={() => setTab(r)} className="border px-3.5 py-1.5 text-sm capitalize">
                {r}
              </button>
            ))}
          </div>
          <button onClick={() => setShowModal(true)} disabled={!connected} className="inline-flex items-center gap-1.5 bg-[#E8DFCE] px-4 py-1.5 text-xs font-semibold text-[#0E0E0D]">
            <Plus className="h-3.5 w-3.5" /> New Escrow
          </button>
        </div>

        {!connected ? (
          <div className="border border-[#2A2925] bg-[#141412] px-8 py-16 text-center">
            <ShieldCheck className="mx-auto mb-3 h-6 w-6 text-[#8E8A80]" />
            <div className="font-serif text-xl">Connect a wallet</div>
          </div>
        ) : (
          <div className="space-y-4">
            {filtered.map((e) => {
              const idStr = e.id.toString();
              return (
                <EscrowCard
                  key={idStr}
                  escrow={e}
                  tab={tab}
                  address={address}
                  now={now}
                  isBusy={isBusy}
                  copiedAddr={copiedAddr}
                  deliverableInput={deliverableInputs[idStr] || ""}
                  splitBps={splitBps[idStr] ?? 5000}
                  onCopy={(val) => setCopiedAddr(val)}
                  onDeliverableChange={(val) => setDeliverableInputs({ ...deliverableInputs, [idStr]: val })}
                  onSplitChange={(bps) => setSplitBps({ ...splitBps, [idStr]: bps })}
                  onAcceptArbiter={(id) => writeContract({ address: ESCROW_ADDRESS, abi: LOCKSTEP_ESCROW_ABI, functionName: "acceptArbiter", args: [id] })}
                  onAcceptJob={(id) => writeContract({ address: ESCROW_ADDRESS, abi: LOCKSTEP_ESCROW_ABI, functionName: "acceptJob", args: [id] })}
                  onCancel={(id) => writeContract({ address: ESCROW_ADDRESS, abi: LOCKSTEP_ESCROW_ABI, functionName: "cancelEscrow", args: [id] })}
                  onSubmitWork={(id, url) => writeContract({ address: ESCROW_ADDRESS, abi: LOCKSTEP_ESCROW_ABI, functionName: "submitWork", args: [id, url] })}
                  onApproveRelease={(id) => writeContract({ address: ESCROW_ADDRESS, abi: LOCKSTEP_ESCROW_ABI, functionName: "approveAndRelease", args: [id] })}
                  onClaimAutoRelease={(id) => writeContract({ address: ESCROW_ADDRESS, abi: LOCKSTEP_ESCROW_ABI, functionName: "claimAutoRelease", args: [id] })}
                  onRaiseDispute={(id) => writeContract({ address: ESCROW_ADDRESS, abi: LOCKSTEP_ESCROW_ABI, functionName: "raiseDispute", args: [id] })}
                  onResolveDispute={(id, bps) => writeContract({ address: ESCROW_ADDRESS, abi: LOCKSTEP_ESCROW_ABI, functionName: "resolveDispute", args: [id, bps] })}
                  onClaimTimeout={(id) => writeContract({ address: ESCROW_ADDRESS, abi: LOCKSTEP_ESCROW_ABI, functionName: "claimDisputeTimeout", args: [id] })}
                />
              );
            })}
          </div>
        )}
      </main>

      <NewEscrowDrawer
        open={showModal}
        onClose={() => setShowModal(false)}
        onApprove={(amt) =>
          writeContract({
            address: MOCK_USDC_ADDRESS,
            abi: MOCK_USDC_ABI,
            functionName: "approve",
            args: [ESCROW_ADDRESS, parseUnits(amt || "0", 6)],
          })
        }
        onCreate={(args) =>
          writeContract({
            address: ESCROW_ADDRESS,
            abi: LOCKSTEP_ESCROW_ABI,
            functionName: "createEscrow",
            args: [
              args.freelancer as `0x${string}`,
              args.arbiter as `0x${string}`,
              parseUnits(args.amount || "0", 6),
              BigInt(args.deliveryDuration),
              BigInt(args.reviewPeriod),
              BigInt(args.disputeTimeout),
            ],
          })
        }
      />
    </div>
  );
}
