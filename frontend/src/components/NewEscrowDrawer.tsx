"use client";

import { useState } from "react";
import { formatUnits, isAddress } from "viem";
import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { safeParseUnits, type PendingIntent } from "@/types/escrow";

const AMOUNT_PRESETS = ["100", "250", "500", "1000"];

const WINDOW_PRESETS = [
  { label: "Demo (60s)", delivery: "60", review: "60", dispute: "120" },
  { label: "Standard (24h / 3d)", delivery: "86400", review: "259200", dispute: "604800" },
  { label: "Sprint (7d)", delivery: "604800", review: "259200", dispute: "604800" },
];

interface NewEscrowDrawerProps {
  open: boolean;
  clientAddress?: `0x${string}`;
  allowance: bigint;
  isBusy: boolean;
  pendingIntent: PendingIntent;
  errorMessage: string | null;
  onClearError: () => void;
  onClose: () => void;
  onApprove: (parsedAmount: bigint) => void;
  onCreate: (args: {
    freelancer: `0x${string}`;
    arbiter: `0x${string}`;
    parsedAmount: bigint;
    deliveryDuration: bigint;
    reviewPeriod: bigint;
    disputeTimeout: bigint;
  }) => void;
}

export function NewEscrowDrawer({
  open,
  clientAddress,
  allowance,
  isBusy,
  pendingIntent,
  errorMessage,
  onClearError,
  onClose,
  onApprove,
  onCreate,
}: NewEscrowDrawerProps) {
  const [freelancer, setFreelancer] = useState("");
  const [arbiter, setArbiter] = useState("");
  const [amount, setAmount] = useState("250");
  const [deliveryDuration, setDeliveryDuration] = useState("86400");
  const [reviewPeriod, setReviewPeriod] = useState("60");
  const [disputeTimeout, setDisputeTimeout] = useState("120");

  if (!open) return null;

  const parsedAmount = safeParseUnits(amount, 6);
  const deliverySec = Number(deliveryDuration);
  const reviewSec = Number(reviewPeriod);
  const disputeSec = Number(disputeTimeout);

  const freelancerTrim = freelancer.trim();
  const arbiterTrim = arbiter.trim();
  const validFreelancer = isAddress(freelancerTrim);
  const validArbiter = isAddress(arbiterTrim);

  let validationError: string | null = null;
  if (freelancerTrim && !validFreelancer) {
    validationError = "Freelancer address is not a valid EVM address.";
  } else if (arbiterTrim && !validArbiter) {
    validationError = "Arbiter address is not a valid EVM address.";
  } else if (validFreelancer && clientAddress && freelancerTrim.toLowerCase() === clientAddress.toLowerCase()) {
    validationError = "Freelancer cannot be the same address as the client.";
  } else if (validArbiter && clientAddress && arbiterTrim.toLowerCase() === clientAddress.toLowerCase()) {
    validationError = "Arbiter cannot be the same address as the client.";
  } else if (validFreelancer && validArbiter && freelancerTrim.toLowerCase() === arbiterTrim.toLowerCase()) {
    validationError = "Freelancer and arbiter must be different addresses.";
  } else if (!parsedAmount) {
    validationError = "Enter a deposit amount greater than 0.";
  } else if (
    !Number.isInteger(deliverySec) ||
    deliverySec <= 0 ||
    !Number.isInteger(reviewSec) ||
    reviewSec <= 0 ||
    !Number.isInteger(disputeSec) ||
    disputeSec <= 0
  ) {
    validationError = "Delivery, review, and dispute timeouts must be positive whole seconds.";
  }

  const formValid =
    validFreelancer && validArbiter && parsedAmount !== null && validationError === null;
  const hasSufficientAllowance = parsedAmount !== null && allowance >= parsedAmount;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#080807]/75 backdrop-blur-[2px]">
      <div className="flex h-full w-full max-w-md flex-col justify-between overflow-y-auto border-l border-[#35332D] bg-[#141412] p-7">
        <div>
          <div className="mb-6 flex items-start justify-between border-b border-[#2A2925] pb-4">
            <div>
              <h2 className="font-serif text-2xl font-normal text-[#EFECE6]">New escrow</h2>
              <p className="mt-1 text-xs text-[#8E8A80]">
                Approve mUSDC allowance on-chain, then lock funds in the contract.
              </p>
            </div>
            <button
              onClick={onClose}
              aria-label="Close drawer"
              className="border border-[#2A2925] p-1.5 text-[#8E8A80] transition-colors hover:border-[#3A3832] hover:text-[#EFECE6]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="mb-4 flex items-start justify-between gap-2 border border-[#D46A5E]/45 bg-[#D46A5E]/10 px-3 py-2.5 text-xs text-[#E5988E]"
            >
              <span className="inline-flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{errorMessage}</span>
              </span>
              <button
                type="button"
                onClick={onClearError}
                aria-label="Dismiss error"
                className="text-[#D46A5E] hover:text-[#EFECE6]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="space-y-4 text-xs">
            <div>
              <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.1em] text-[#8E8A80]">
                Freelancer Address
              </label>
              <input
                value={freelancer}
                onChange={(e) => setFreelancer(e.target.value)}
                placeholder="0x..."
                className="w-full border border-[#2E2D28] bg-[#0E0E0D] px-3 py-2.5 font-mono text-xs text-[#EFECE6] placeholder:text-[#55524B] focus:border-[#E8DFCE] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.1em] text-[#8E8A80]">
                Arbiter Address
              </label>
              <input
                value={arbiter}
                onChange={(e) => setArbiter(e.target.value)}
                placeholder="0x..."
                className="w-full border border-[#2E2D28] bg-[#0E0E0D] px-3 py-2.5 font-mono text-xs text-[#EFECE6] placeholder:text-[#55524B] focus:border-[#E8DFCE] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.1em] text-[#8E8A80]">
                Amount (mUSDC)
              </label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full border border-[#2E2D28] bg-[#0E0E0D] px-3 py-2.5 font-mono text-xs text-[#EFECE6] focus:border-[#E8DFCE] focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {AMOUNT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmount(preset)}
                    className={`border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                      amount === preset
                        ? "border-[#E8DFCE] bg-[#252420] text-[#EFECE6]"
                        : "border-[#2E2D28] bg-[#1B1B18] text-[#A6A298] hover:border-[#3A3832]"
                    }`}
                  >
                    {Number(preset).toLocaleString()}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-1">
              <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[#8E8A80]">
                Timeouts (Seconds)
              </div>
              <div className="mb-2.5 flex flex-wrap gap-1.5">
                {WINDOW_PRESETS.map((p) => {
                  const active =
                    deliveryDuration === p.delivery &&
                    reviewPeriod === p.review &&
                    disputeTimeout === p.dispute;
                  return (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => {
                        setDeliveryDuration(p.delivery);
                        setReviewPeriod(p.review);
                        setDisputeTimeout(p.dispute);
                      }}
                      className={`border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                        active
                          ? "border-[#E8DFCE] bg-[#252420] text-[#EFECE6]"
                          : "border-[#2E2D28] bg-[#1B1B18] text-[#A6A298] hover:border-[#3A3832]"
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block font-mono text-[9.5px] uppercase tracking-[0.08em] text-[#8E8A80]">
                    Delivery (sec)
                  </label>
                  <input
                    type="number"
                    value={deliveryDuration}
                    onChange={(e) => setDeliveryDuration(e.target.value)}
                    className="w-full border border-[#2E2D28] bg-[#0E0E0D] px-2.5 py-2 font-mono text-xs text-[#EFECE6] focus:border-[#E8DFCE] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[9.5px] uppercase tracking-[0.08em] text-[#8E8A80]">
                    Review (sec)
                  </label>
                  <input
                    type="number"
                    value={reviewPeriod}
                    onChange={(e) => setReviewPeriod(e.target.value)}
                    className="w-full border border-[#2E2D28] bg-[#0E0E0D] px-2.5 py-2 font-mono text-xs text-[#EFECE6] focus:border-[#E8DFCE] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-mono text-[9.5px] uppercase tracking-[0.08em] text-[#8E8A80]">
                    Dispute (sec)
                  </label>
                  <input
                    type="number"
                    value={disputeTimeout}
                    onChange={(e) => setDisputeTimeout(e.target.value)}
                    className="w-full border border-[#2E2D28] bg-[#0E0E0D] px-2.5 py-2 font-mono text-xs text-[#EFECE6] focus:border-[#E8DFCE] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {validationError ? (
              <div className="border border-[#D9A441]/35 bg-[#D9A441]/10 px-3 py-2 text-[11.5px] text-[#D9A441]">
                {validationError}
              </div>
            ) : (
              <div
                className={`border p-3 font-mono text-[11px] leading-relaxed ${
                  hasSufficientAllowance
                    ? "border-[#2B3B31] bg-[#121814] text-[#98CCA9]"
                    : "border-[#2A2925] bg-[#191916] text-[#A6A298]"
                }`}
              >
                <div className="flex items-center gap-1.5">
                  {hasSufficientAllowance && <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />}
                  <span>
                    {hasSufficientAllowance
                      ? `On-chain allowance confirmed: ${Number(formatUnits(allowance, 6)).toLocaleString()} mUSDC ready.`
                      : `Current allowance: ${Number(formatUnits(allowance, 6)).toLocaleString()} mUSDC. Approve before funding.`}
                  </span>
                </div>
                <div className="mt-1 text-[#8E8A80]">
                  The arbiter must opt in before the freelancer can start work.
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="mt-6 flex gap-2.5 border-t border-[#2A2925] pt-4">
          <button
            type="button"
            disabled={!parsedAmount || isBusy || hasSufficientAllowance}
            onClick={() => parsedAmount && onApprove(parsedAmount)}
            className="flex-1 border border-[#3A3832] bg-[#1B1B18] py-2.5 text-xs font-semibold text-[#EFECE6] transition-colors hover:bg-[#24231F] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isBusy && pendingIntent === "approve" ? "Approving..." : "1. Approve mUSDC"}
          </button>
          <button
            type="button"
            disabled={!formValid || !hasSufficientAllowance || isBusy}
            onClick={() => {
              if (!parsedAmount) return;
              onCreate({
                freelancer: freelancerTrim as `0x${string}`,
                arbiter: arbiterTrim as `0x${string}`,
                parsedAmount,
                deliveryDuration: BigInt(deliverySec),
                reviewPeriod: BigInt(reviewSec),
                disputeTimeout: BigInt(disputeSec),
              });
            }}
            className="flex-1 border border-[#E8DFCE] bg-[#E8DFCE] py-2.5 text-xs font-semibold text-[#0E0E0D] transition-colors hover:bg-[#F3ECE0] disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isBusy && pendingIntent === "create" ? "Funding..." : "2. Fund Escrow"}
          </button>
        </div>
      </div>
    </div>
  );
}
