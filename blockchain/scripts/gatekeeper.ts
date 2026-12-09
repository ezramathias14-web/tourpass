/**
 * Izinkan (atau cabut) dompet petugas loket untuk redeemTicket per slot kunjungan. Owner saja.
 *
 *   GATEKEEPER_ADDRESS=0xPetugas SLOT_DESTINATIONS=bromo npm run gatekeeper:amoy
 *
 * Opsional: SLOT_DATES="Besok, 8 Okt"  GATEKEEPER_REVOKE=1 (mencabut izin)
 * Slot yang sudah sesuai dilewati, jadi aman dijalankan ulang.
 */
import { ethers } from "hardhat";
import * as dotenv from "dotenv";
import { buildSlotPlans } from "./slots";
dotenv.config();

const list = (raw?: string) => (raw ? raw.split(",").map((s) => s.trim()).filter(Boolean) : undefined);

async function main() {
  const passAddress = process.env.TOURPASS_CONTRACT_ADDRESS || "";
  const gatekeeper = process.env.GATEKEEPER_ADDRESS || "";
  const authorize = process.env.GATEKEEPER_REVOKE !== "1";
  if (!ethers.isAddress(passAddress)) throw new Error("Set TOURPASS_CONTRACT_ADDRESS di blockchain/.env");
  if (!ethers.isAddress(gatekeeper)) throw new Error("Set GATEKEEPER_ADDRESS ke alamat dompet petugas loket");
  const pass = await ethers.getContractAt("TourPassNFTV2", passAddress);
  const plans = buildSlotPlans({ destinations: list(process.env.SLOT_DESTINATIONS), dates: list(process.env.SLOT_DATES) });

  let sent = 0;
  for (const p of plans) {
    if ((await pass.slotGatekeepers(p.slotKey, gatekeeper)) === authorize) continue;
    const tx = await pass.setSlotGatekeeper(p.slotKey, gatekeeper, authorize);
    await tx.wait();
    sent++;
  }
  console.log(`✔ ${gatekeeper} ${authorize ? "diizinkan" : "dicabut"} di ${sent} slot (${plans.length - sent} sudah sesuai).`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
