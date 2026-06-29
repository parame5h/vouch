"use client";

import { formatUnits } from "viem";
import { shortAddr } from "@/types/escrow";

interface HeaderProps {
  connected: boolean;
  address?: `0x${string}`;
  chainName: string;
  balance?: bigint;
  isBusy: boolean;
  onFaucet: () => void;
  onConnect: () => void;
  onDisconnect: () => void;
}

export function Header({
  connected,
  address,
  chainName,
  balance,
  isBusy,
  onFaucet,
  onConnect,
  onDisconnect,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#2A2925] bg-[#0E0E0D]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <div className="flex items-center gap-3.5">
          <div className="flex h-7 w-7 items-center justify-center border border-[#3A3832] bg-[#171714]">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#E8DFCE"
              strokeWidth="2"
              aria-hidden="true"
            >
              <rect x="3" y="3" width="11" height="11" />
              <rect x="10" y="10" width="11" height="11" />
            </svg>
          </div>
          <span className="font-serif text-xl font-medium tracking-tight text-[#EFECE6]">
            Lockstep
          </span>
          <span className="inline-flex items-center gap-2 border border-[#2A2925] bg-[#151513] px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.06em] text-[#A6A298]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#6FA883]" />
            {chainName}
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          {connected && address ? (
            <>
              <span className="border border-[#2A2925] bg-[#151513] px-3 py-1.5 font-mono text-xs text-[#D8D3C8] tabular-nums">
                {balance !== undefined
                  ? `${Number(formatUnits(balance, 6)).toLocaleString()} mUSDC`
                  : "..."}
              </span>
              <button
                onClick={onFaucet}
                disabled={isBusy}
                className="border border-[#2E2D28] bg-[#151513] px-3 py-1.5 text-xs font-medium text-[#D8D3C8] transition-colors hover:border-[#3A3832] hover:bg-[#1E1E1B] disabled:opacity-40"
              >
                Get 1,000 mUSDC
              </button>
              <button
                onClick={onDisconnect}
                title="Click to disconnect"
                className="border border-[#3A3832] bg-[#1A1A17] px-3 py-1.5 font-mono text-xs text-[#EFECE6] transition-colors hover:bg-[#23221E]"
              >
                {shortAddr(address)}
              </button>
            </>
          ) : (
            <button
              onClick={onConnect}
              className="border border-[#E8DFCE] bg-[#E8DFCE] px-4 py-1.5 text-xs font-semibold tracking-wide text-[#0E0E0D] transition-colors hover:bg-[#F3ECE0]"
            >
              Connect Wallet
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
