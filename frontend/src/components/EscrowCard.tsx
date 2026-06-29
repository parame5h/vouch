"use client";

import { formatUnits } from "viem";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
} from "lucide-react";
import { MOCK_USDC_ADDRESS } from "@/lib/abi";
import { STATUS_META, shortAddr, type EscrowItem, type RoleTab } from "@/types/escrow";

interface EscrowCardProps {
  escrow: EscrowItem;
  tab: RoleTab;
  address?: `0x${string}`;
  now: number;
  isBusy: boolean;
  copiedAddr: string | null;
  deliverableInput: string;
  splitBps: number;
  onCopy: (addr: string) => void;
  onDeliverableChange: (val: string) => void;
  onSplitChange: (bps: number) => void;
  onAcceptArbiter: (id: bigint) => void;
  onAcceptJob: (id: bigint) => void;
  onCancel: (id: bigint) => void;
  onSubmitWork: (id: bigint, url: string) => void;
  onApproveRelease: (id: bigint) => void;
  onClaimAutoRelease: (id: bigint) => void;
  onRaiseDispute: (id: bigint) => void;
  onResolveDispute: (id: bigint, bps: number) => void;
  onClaimTimeout: (id: bigint) => void;
}

function LifecycleRail({ status }: { status: number }) {
  const finalLabel =
    status === 3 ? "04 Disputed" : status === 5 ? "04 Refunded" : "04 Settled";
  const steps = ["01 Funded", "02 In Progress", "03 Submitted", finalLabel];
  const current = STATUS_META[status]?.stepIndex ?? 0;

  return (
    <div className="mt-4 grid grid-cols-4 gap-2">
      {steps.map((label, idx) => {
        const isReached = idx <= current;
        let barColor = "bg-[#252420]";
        let textColor = "text-[#6F6C63]";

        if (isReached) {
          barColor = "bg-[#E8DFCE]";
          textColor = "text-[#C5C0B5]";
          if (idx === 2 && status === 2) {
            barColor = "bg-[#D9A441]";
            textColor = "text-[#D9A441]";
          } else if (idx === 3 && status === 3) {
            barColor = "bg-[#D46A5E]";
            textColor = "text-[#D46A5E]";
          } else if (idx === 3 && status === 4) {
            barColor = "bg-[#6FA883]";
            textColor = "text-[#6FA883]";
          } else if (idx === 3 && status === 5) {
            barColor = "bg-[#8E8A80]";
            textColor = "text-[#A6A298]";
          }
        }

        return (
          <div key={label}>
            <div className={`h-[3px] w-full transition-colors ${barColor}`} />
            <div
              className={`mt-1.5 font-mono text-[10px] uppercase tracking-[0.08em] ${textColor}`}
            >
              {label}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function EscrowCard({
  escrow: e,
  tab,
  address,
  now,
  isBusy,
  copiedAddr,
  deliverableInput,
  splitBps,
  onCopy,
  onDeliverableChange,
  onSplitChange,
  onAcceptArbiter,
  onAcceptJob,
  onCancel,
  onSubmitWork,
  onApproveRelease,
  onClaimAutoRelease,
  onRaiseDispute,
  onResolveDispute,
  onClaimTimeout,
}: EscrowCardProps) {
  const idStr = e.id.toString();
  const meta = STATUS_META[e.status] ?? STATUS_META[0];
  const isTrustedToken = e.token.toLowerCase() === MOCK_USDC_ADDRESS.toLowerCase();

  const reviewUnlockAt = Number(e.submittedAt) + Number(e.reviewPeriod);
  const reviewRemaining = Math.max(0, reviewUnlockAt - now);
  const disputeUnlockAt = Number(e.disputedAt) + Number(e.disputeTimeout);
  const disputeRemaining = Math.max(0, disputeUnlockAt - now);
  const deliveryExpired = now > Number(e.deliveryDeadline);
  const amountNum = Number(formatUnits(e.amount, 6));

  const partyList = [
    { role: "Client", addr: e.client },
    { role: "Freelancer", addr: e.freelancer },
    { role: "Arbiter", addr: e.arbiter },
  ];

  return (
    <div
      data-testid="escrow-card"
      className={`border bg-[#151513] p-5 transition-colors ${
        !isTrustedToken
          ? "border-[#D9A441]/50"
          : e.status === 3
            ? "border-[#D46A5E]/45"
            : "border-[#2A2925]"
      }`}
    >
      {/* Top Row: ID, Amount, Status, Arbiter Consent & Counterparties */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="border border-[#2A2925] bg-[#0F0F0E] px-2 py-0.5 font-mono text-xs text-[#8E8A80]">
            #{idStr}
          </span>

          {isTrustedToken ? (
            <span className="font-mono text-lg font-semibold text-[#EFECE6] tabular-nums">
              {amountNum.toLocaleString()} mUSDC
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-[#D9A441] tabular-nums">
              <AlertTriangle className="h-3.5 w-3.5" />
              {e.amount.toString()} units (Unverified {shortAddr(e.token)})
            </span>
          )}

          <span
            className={`inline-flex items-center gap-1.5 border px-2.5 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.05em] ${meta.badgeCls}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${meta.dotCls}`} />
            {meta.label}
          </span>

          {e.status <= 2 && (
            <span
              className={`border px-2 py-0.5 font-mono text-[10.5px] uppercase tracking-[0.05em] ${
                e.arbiterAccepted
                  ? "border-[#2E2D28] bg-[#1B1B18] text-[#A6A298]"
                  : "border-[#D9A441]/35 bg-[#D9A441]/10 text-[#D9A441]"
              }`}
            >
              {e.arbiterAccepted ? "Arbiter confirmed" : "Arbiter pending"}
            </span>
          )}
        </div>

        <div className="flex flex-wrap gap-2 font-mono text-[11px]">
          {partyList.map((p) => {
            const isMe = address?.toLowerCase() === p.addr.toLowerCase();
            const isCopied = copiedAddr === p.addr;
            return (
              <button
                key={p.role}
                type="button"
                onClick={() => onCopy(p.addr)}
                title={`Copy ${p.role} address (${p.addr})`}
                className={`inline-flex items-center gap-1.5 border px-2 py-1 transition-colors ${
                  isMe
                    ? "border-[#4A473E] bg-[#1F1E1A] text-[#EFECE6]"
                    : "border-[#282723] bg-[#1B1B18] text-[#A6A298] hover:border-[#3A3832]"
                }`}
              >
                <span className="text-[#6F6C63]">{p.role}:</span>
                <span>{shortAddr(p.addr)}</span>
                {isCopied ? (
                  <Check className="h-3 w-3 text-[#6FA883]" />
                ) : (
                  <Copy className="h-3 w-3 opacity-50" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {!isTrustedToken && (
        <div className="mt-3 border border-[#D9A441]/35 bg-[#D9A441]/10 px-3 py-2 text-xs text-[#D9A441]">
          This escrow uses token contract <span className="font-mono">{e.token}</span> instead of
          configured mUSDC. Verify the token before accepting or delivering work.
        </div>
      )}

      <LifecycleRail status={e.status} />

      {/* Deliverable & Live Timers */}
      {e.deliverableUrl && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#23221F] pt-3 text-xs">
          <a
            href={e.deliverableUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-mono text-[#D8D3C8] underline decoration-[#55524B] underline-offset-4 transition-colors hover:text-[#EFECE6]"
          >
            Deliverable: {e.deliverableUrl} <ExternalLink className="h-3 w-3" />
          </a>

          {e.status === 2 && (
            <span className="inline-flex items-center gap-1.5 font-mono text-[#D9A441] tabular-nums">
              <Clock className="h-3.5 w-3.5" />
              {reviewRemaining > 0
                ? `Auto-release in ${reviewRemaining}s`
                : "Auto-release unlocked"}
            </span>
          )}

          {e.status === 3 && (
            <span className="inline-flex items-center gap-1.5 font-mono text-[#D46A5E] tabular-nums">
              <Clock className="h-3.5 w-3.5" />
              {disputeRemaining > 0
                ? `Fallback 50/50 in ${disputeRemaining}s`
                : "Dispute timeout reached (50/50 unlocked)"}
            </span>
          )}

          {e.status === 4 && (
            <span className="inline-flex items-center gap-1.5 font-mono text-[#6FA883]">
              <CheckCircle2 className="h-3.5 w-3.5" /> Settled on-chain
            </span>
          )}
        </div>
      )}

      {/* Role Actions */}
      <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-[#23221F] pt-3.5">
        {/* CLIENT ACTIONS */}
        {tab === "client" && e.status === 0 && (
          <button
            disabled={isBusy}
            onClick={() => onCancel(e.id)}
            className="border border-[#3A3832] bg-[#1B1B18] px-3.5 py-1.5 text-xs font-medium text-[#D8D3C8] transition-colors hover:bg-[#24231F] disabled:opacity-40"
          >
            Cancel Escrow
          </button>
        )}

        {tab === "client" && e.status === 1 && (
          <>
            <button
              disabled={isBusy}
              onClick={() => onApproveRelease(e.id)}
              className="border border-[#E8DFCE] bg-[#E8DFCE] px-3.5 py-1.5 text-xs font-semibold text-[#0E0E0D] transition-colors hover:bg-[#F3ECE0] disabled:opacity-40"
            >
              Approve & Release
            </button>
            <button
              disabled={!deliveryExpired || isBusy}
              onClick={() => onCancel(e.id)}
              className="border border-[#3A3832] bg-[#1B1B18] px-3.5 py-1.5 text-xs font-medium text-[#D8D3C8] transition-colors hover:bg-[#24231F] disabled:cursor-not-allowed disabled:border-[#262521] disabled:text-[#5E5B54]"
            >
              {deliveryExpired ? "Cancel (Deadline Missed)" : "Locked Until Deadline"}
            </button>
          </>
        )}

        {tab === "client" && e.status === 2 && (
          <>
            <button
              disabled={isBusy}
              onClick={() => onApproveRelease(e.id)}
              className="inline-flex items-center gap-1.5 border border-[#6FA883] bg-[#6FA883] px-3.5 py-1.5 text-xs font-semibold text-[#0E0E0D] transition-colors hover:bg-[#7FB792] disabled:opacity-40"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Release
            </button>
            <button
              disabled={reviewRemaining === 0 || isBusy}
              onClick={() => onRaiseDispute(e.id)}
              className="inline-flex items-center gap-1.5 border border-[#D46A5E]/40 bg-[#D46A5E]/10 px-3.5 py-1.5 text-xs font-medium text-[#D46A5E] transition-colors hover:bg-[#D46A5E]/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <AlertTriangle className="h-3.5 w-3.5" /> Raise Dispute
            </button>
          </>
        )}

        {/* FREELANCER ACTIONS */}
        {tab === "freelancer" && e.status === 0 && (
          <>
            <button
              disabled={!e.arbiterAccepted || isBusy}
              onClick={() => onAcceptJob(e.id)}
              className="border border-[#E8DFCE] bg-[#E8DFCE] px-4 py-1.5 text-xs font-semibold text-[#0E0E0D] transition-colors hover:bg-[#F3ECE0] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Accept Job
            </button>
            {!e.arbiterAccepted && (
              <span className="text-xs text-[#8E8A80]">
                Waiting for arbiter to opt in before work can start.
              </span>
            )}
          </>
        )}

        {tab === "freelancer" && e.status === 1 && (
          <div className="flex w-full gap-2">
            <input
              type="url"
              placeholder="https://github.com/org/repo/pull/12"
              value={deliverableInput}
              onChange={(ev) => onDeliverableChange(ev.target.value)}
              className="flex-1 border border-[#2E2D28] bg-[#0E0E0D] px-3 py-1.5 font-mono text-xs text-[#EFECE6] placeholder:text-[#5E5B54] focus:border-[#E8DFCE] focus:outline-none"
            />
            <button
              disabled={!deliverableInput.trim() || isBusy}
              onClick={() => onSubmitWork(e.id, deliverableInput.trim())}
              className="border border-[#E8DFCE] bg-[#E8DFCE] px-4 py-1.5 text-xs font-semibold text-[#0E0E0D] transition-colors hover:bg-[#F3ECE0] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Submit Work
            </button>
          </div>
        )}

        {tab === "freelancer" && e.status === 2 && (
          <>
            <button
              disabled={reviewRemaining > 0 || isBusy}
              onClick={() => onClaimAutoRelease(e.id)}
              className="border border-[#E8DFCE] bg-[#E8DFCE] px-3.5 py-1.5 text-xs font-semibold text-[#0E0E0D] transition-colors hover:bg-[#F3ECE0] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Claim Auto-Release
            </button>
            <button
              disabled={reviewRemaining === 0 || isBusy}
              onClick={() => onRaiseDispute(e.id)}
              className="border border-[#D46A5E]/40 bg-[#D46A5E]/10 px-3.5 py-1.5 text-xs font-medium text-[#D46A5E] transition-colors hover:bg-[#D46A5E]/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Raise Dispute
            </button>
          </>
        )}

        {/* DISPUTE TIMEOUT FALLBACK (Client or Freelancer) */}
        {(tab === "client" || tab === "freelancer") && e.status === 3 && (
          <button
            disabled={disputeRemaining > 0 || isBusy}
            onClick={() => onClaimTimeout(e.id)}
            className="border border-[#3A3832] bg-[#1B1B18] px-3.5 py-1.5 text-xs font-medium text-[#EFECE6] transition-colors hover:bg-[#24231F] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Claim 50/50 Fallback Split
          </button>
        )}

        {/* ARBITER ACTIONS */}
        {tab === "arbiter" && e.status === 0 && !e.arbiterAccepted && (
          <button
            disabled={isBusy}
            onClick={() => onAcceptArbiter(e.id)}
            className="border border-[#E8DFCE] bg-[#E8DFCE] px-4 py-1.5 text-xs font-semibold text-[#0E0E0D] transition-colors hover:bg-[#F3ECE0] disabled:opacity-40"
          >
            Accept Arbiter Role
          </button>
        )}

        {tab === "arbiter" && e.status === 0 && e.arbiterAccepted && (
          <span className="font-mono text-[11px] uppercase tracking-[0.06em] text-[#8E8A80]">
            Confirmed · Waiting for freelancer to accept job
          </span>
        )}

        {tab === "arbiter" && e.status === 3 && (
          <div className="flex w-full flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex-1">
              <div className="mb-2 flex justify-between font-mono text-xs tabular-nums">
                <span className="text-[#EFECE6]">
                  Freelancer:{" "}
                  <strong>
                    {isTrustedToken
                      ? `${((amountNum * splitBps) / 10000).toFixed(2)} mUSDC`
                      : `${((e.amount * BigInt(splitBps)) / 10000n).toString()} units`}
                  </strong>{" "}
                  ({splitBps / 100}%)
                </span>
                <span className="text-[#A6A298]">
                  Client:{" "}
                  <strong>
                    {isTrustedToken
                      ? `${((amountNum * (10000 - splitBps)) / 10000).toFixed(2)} mUSDC`
                      : `${(e.amount - (e.amount * BigInt(splitBps)) / 10000n).toString()} units`}
                  </strong>{" "}
                  ({(10000 - splitBps) / 100}%)
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={10000}
                step={500}
                value={splitBps}
                onChange={(ev) => onSplitChange(Number(ev.target.value))}
                className="split-slider w-full"
              />
            </div>
            <button
              disabled={isBusy}
              onClick={() => onResolveDispute(e.id, splitBps)}
              className="border border-[#E8DFCE] bg-[#E8DFCE] px-4 py-2 text-xs font-semibold text-[#0E0E0D] transition-colors hover:bg-[#F3ECE0] disabled:opacity-40"
            >
              Execute Ruling
            </button>
          </div>
        )}

        {(e.status === 4 || e.status === 5) && (
          <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6F6C63]">
            Finalized · No further actions
          </span>
        )}
      </div>
    </div>
  );
}
