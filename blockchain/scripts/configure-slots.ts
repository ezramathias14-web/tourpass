/**
 * Buka slot kunjungan TourPass di TourPassNFTV2 (owner saja).
 *
 *   TOURPASS_CONTRACT_ADDRESS=0x... MOCK_USDC_ADDRESS=0x... npm run slots:amoy
 *
 * Opsional: SLOT_DESTINATIONS=bromo,ijen  SLOT_DATES="Besok, 8 Okt"
 * Slot yang sudah sama persis di kontrak dilewati, jadi aman dijalankan ulang.
 */
import { ethers } from "hardhat";
import * as dotenv from "dotenv";
import { buildSlotPlans } from "./slots";
dotenv.config();

const list = (raw?: string) => (raw ? raw.split(",").map((s) => s.trim()).filter(Boolean) : undefined);

async function main() {
  const passAddress = process.env.TOURPASS_CONTRACT_ADDRESS || "";
  const tokenAddress = process.env.MOCK_USDC_ADDRESS || "";
  if (!ethers.isAddress(passAddress) || !ethers.isAddress(tokenAddress)) {
    throw new Error("Set TOURPASS_CONTRACT_ADDRESS dan MOCK_USDC_ADDRESS (hasil deploy) di blockchain/.env");
  }
  const pass = await ethers.getContractAt("TourPassNFTV2", passAddress);
  const plans = buildSlotPlans({ destinations: list(process.env.SLOT_DESTINATIONS), dates: list(process.env.SLOT_DATES) });
  console.log(`Menyiapkan ${plans.length} slot kunjungan…`);

  let sent = 0;
  for (const p of plans) {
    const current = await pass.visitSlots(p.slotKey);
    const same =
      current.paymentToken.toLowerCase() === tokenAddress.toLowerCase() &&
      current.price === p.price &&
      current.capacity === BigInt(p.capacity) &&
      current.active === p.active;
    if (same) continue;
    const tx = await pass.configureVisitSlot(
      p.slotKey, p.destinationId, p.visitDate, p.slotTime, tokenAddress, p.price, p.capacity, p.active
    );
    await tx.wait();
    sent++;
    console.log(`✔ ${p.destinationId} · ${p.visitDate} · ${p.slotTime} → ${ethers.formatUnits(p.price, 6)} mUSDC (${p.active ? "aktif" : "nonaktif"})`);
  }
  console.log(`Selesai: ${sent} slot diperbarui, ${plans.length - sent} sudah sesuai.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
