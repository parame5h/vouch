import { parseUnits } from "viem";

export type RoleTab = "client" | "freelancer" | "arbiter";

export type PendingIntent = "approve" | "create" | "action" | null;

export interface EscrowItem {
  id: bigint;
  client: `0x${string}`;
  freelancer: `0x${string}`;
  arbiter: `0x${string}`;
  token: `0x${string}`;
  amount: bigint;
  deliveryDeadline: bigint;
  reviewPeriod: bigint;
  disputeTimeout: bigint;
  submittedAt: bigint;
  disputedAt: bigint;
  status: number;
  arbiterAccepted: boolean;
  deliverableUrl: string;
}

export const STATUS_META: Record<
  number,
  { label: string; badgeCls: string; dotCls: string; stepIndex: number }
> = {
  0: {
    label: "Funded",
    badgeCls: "border-[#8BA8C7]/35 bg-[#8BA8C7]/10 text-[#8BA8C7]",
    dotCls: "bg-[#8BA8C7]",
    stepIndex: 0,
  },
  1: {
    label: "In Progress",
    badgeCls: "border-[#B8A3D1]/35 bg-[#B8A3D1]/10 text-[#B8A3D1]",
    dotCls: "bg-[#B8A3D1]",
    stepIndex: 1,
  },
  2: {
    label: "Submitted",
    badgeCls: "border-[#D9A441]/40 bg-[#D9A441]/10 text-[#D9A441]",
    dotCls: "bg-[#D9A441]",
    stepIndex: 2,
  },
  3: {
    label: "Disputed",
    badgeCls: "border-[#D46A5E]/40 bg-[#D46A5E]/10 text-[#D46A5E]",
    dotCls: "bg-[#D46A5E]",
    stepIndex: 3,
  },
  4: {
    label: "Completed",
    badgeCls: "border-[#6FA883]/40 bg-[#6FA883]/10 text-[#6FA883]",
    dotCls: "bg-[#6FA883]",
    stepIndex: 3,
  },
  5: {
    label: "Refunded",
    badgeCls: "border-[#8E8A80]/40 bg-[#8E8A80]/10 text-[#A6A298]",
    dotCls: "bg-[#8E8A80]",
    stepIndex: 3,
  },
};

export const ROLE_COPY: Record<RoleTab, { title: string; subtitle: string }> = {
  client: {
    title: "Client escrows",
    subtitle:
      "Fund an escrow in mUSDC, review submitted work, or cancel if the delivery deadline passes.",
  },
  freelancer: {
    title: "Freelancer jobs",
    subtitle:
      "Start work once the arbiter confirms, submit a deliverable link, or claim auto-release after review.",
  },
  arbiter: {
    title: "Arbiter queue",
    subtitle:
      "Confirm new escrows before work starts and resolve disputes before the 50/50 fallback unlocks.",
  },
};

export const shortAddr = (a: string) => `${a.slice(0, 6)}...${a.slice(-4)}`;

export function safeParseUnits(value: string, decimals: number): bigint | null {
  const trimmed = value.trim();
  if (!trimmed || Number(trimmed) <= 0 || Number.isNaN(Number(trimmed))) {
    return null;
  }
  try {
    return parseUnits(trimmed, decimals);
  } catch {
    return null;
  }
}

export function formatContractError(err: unknown): string {
  if (!err) return "";
  if (typeof err === "object" && err !== null) {
    const maybeShort = (err as { shortMessage?: unknown }).shortMessage;
    if (typeof maybeShort === "string" && maybeShort.trim().length > 0) {
      return maybeShort;
    }
    const maybeMsg = (err as { message?: unknown }).message;
    if (typeof maybeMsg === "string" && maybeMsg.trim().length > 0) {
      return maybeMsg.split("\n")[0];
    }
  }
  return String(err);
}
