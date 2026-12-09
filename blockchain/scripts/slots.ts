/**
 * Daftar slot kunjungan yang dibuka di smart contract, dibaca dari slots.json
 * (dibuat oleh `npm run onchain:slots` di root aplikasi dari src/data).
 * slotKey harus sama dengan makeSlotKey() di src/utils/tourPassOnchain.ts.
 */
import { readFileSync } from "fs";
import path from "path";
import { ethers } from "ethers";

export const MOCK_USDC_DECIMALS = 6;

export function makeSlotKey(destinationId: string, visitDate: string, slotTime: string): string {
  return ethers.keccak256(ethers.solidityPacked(["string", "string", "string"], [destinationId, visitDate, slotTime]));
}

export interface SlotPlan {
  slotKey: string;
  destinationId: string;
  visitDate: string;
  slotTime: string;
  price: bigint;
  capacity: number;
  active: boolean;
}

interface SlotJson {
  destinationId: string;
  visitDate: string;
  slotTime: string;
  priceCents: number;
  capacity: number;
  active: boolean;
}

export function buildSlotPlans(filter: { destinations?: string[]; dates?: string[] } = {}): SlotPlan[] {
  const file = path.resolve(__dirname, "..", "slots.json");
  const { slots } = JSON.parse(readFileSync(file, "utf8")) as { slots: SlotJson[] };
  return slots
    .filter((s) => !filter.destinations?.length || filter.destinations.includes(s.destinationId))
    .filter((s) => !filter.dates?.length || filter.dates.includes(s.visitDate))
    .map((s) => ({
      slotKey: makeSlotKey(s.destinationId, s.visitDate, s.slotTime),
      destinationId: s.destinationId,
      visitDate: s.visitDate,
      slotTime: s.slotTime,
      price: BigInt(s.priceCents) * 10n ** BigInt(MOCK_USDC_DECIMALS - 2),
      capacity: s.capacity,
      active: s.active
    }));
}
