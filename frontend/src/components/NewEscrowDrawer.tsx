"use client";

import { useState } from "react";
import { X } from "lucide-react";

interface NewEscrowDrawerProps {
  open: boolean;
  onClose: () => void;
  onApprove: (amount: string) => void;
  onCreate: (args: {
    freelancer: string;
    arbiter: string;
    amount: string;
    deliveryDuration: string;
    reviewPeriod: string;
    disputeTimeout: string;
  }) => void;
}

export function NewEscrowDrawer({ open, onClose, onApprove, onCreate }: NewEscrowDrawerProps) {
  const [freelancer, setFreelancer] = useState("");
  const [arbiter, setArbiter] = useState("");
  const [amount, setAmount] = useState("250");
  const [deliveryDuration, setDeliveryDuration] = useState("86400");
  const [reviewPeriod, setReviewPeriod] = useState("60");
  const [disputeTimeout, setDisputeTimeout] = useState("120");
  const [approved, setApproved] = useState(false);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#080807]/75 backdrop-blur-[2px]">
      <div className="flex h-full w-full max-w-md flex-col justify-between overflow-y-auto border-l border-[#35332D] bg-[#141412] p-7">
        <div>
          <div className="mb-6 flex items-start justify-between border-b border-[#2A2925] pb-4">
            <h2 className="font-serif text-2xl font-normal text-[#EFECE6]">New escrow</h2>
            <button onClick={onClose} aria-label="Close drawer" className="border border-[#2A2925] p-1.5 text-[#8E8A80]">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="space-y-4 text-xs">
            <input value={freelancer} onChange={(e) => setFreelancer(e.target.value)} placeholder="0x..." className="w-full border border-[#2E2D28] bg-[#0E0E0D] px-3 py-2.5 font-mono" />
            <input value={arbiter} onChange={(e) => setArbiter(e.target.value)} placeholder="0x..." className="w-full border border-[#2E2D28] bg-[#0E0E0D] px-3 py-2.5 font-mono" />
            <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full border border-[#2E2D28] bg-[#0E0E0D] px-3 py-2.5 font-mono" />
            <div className="grid grid-cols-3 gap-2">
              <input type="number" value={deliveryDuration} onChange={(e) => setDeliveryDuration(e.target.value)} className="w-full border border-[#2E2D28] bg-[#0E0E0D] px-2.5 py-2 font-mono" />
              <input type="number" value={reviewPeriod} onChange={(e) => setReviewPeriod(e.target.value)} className="w-full border border-[#2E2D28] bg-[#0E0E0D] px-2.5 py-2 font-mono" />
              <input type="number" value={disputeTimeout} onChange={(e) => setDisputeTimeout(e.target.value)} className="w-full border border-[#2E2D28] bg-[#0E0E0D] px-2.5 py-2 font-mono" />
            </div>
          </div>
        </div>
        <div className="mt-6 flex gap-2.5 border-t border-[#2A2925] pt-4">
          <button
            onClick={() => {
              onApprove(amount);
              setApproved(true);
            }}
            className="flex-1 border border-[#3A3832] bg-[#1B1B18] py-2.5 text-xs font-semibold"
          >
            1. Approve mUSDC
          </button>
          <button
            disabled={!approved}
            onClick={() => {
              onCreate({ freelancer, arbiter, amount, deliveryDuration, reviewPeriod, disputeTimeout });
              onClose();
            }}
            className="flex-1 border border-[#E8DFCE] bg-[#E8DFCE] py-2.5 text-xs font-semibold text-[#0E0E0D] disabled:opacity-40"
          >
            2. Fund Escrow
          </button>
        </div>
      </div>
    </div>
  );
}
