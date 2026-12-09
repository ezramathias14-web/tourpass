/**
 * Kirim MockUSDC (token uji tanpa nilai uang) ke dompet penguji. Hanya owner MockUSDC.
 *
 *   FAUCET_TO=0xDompetPenguji FAUCET_AMOUNT=100 npm run faucet:amoy
 */
import { ethers } from "hardhat";
import * as dotenv from "dotenv";
dotenv.config();

async function main() {
  const tokenAddress = process.env.MOCK_USDC_ADDRESS || "";
  const to = process.env.FAUCET_TO || "";
  const amount = process.env.FAUCET_AMOUNT || "100";
  if (!ethers.isAddress(tokenAddress)) throw new Error("Set MOCK_USDC_ADDRESS di blockchain/.env");
  if (!ethers.isAddress(to)) throw new Error("Set FAUCET_TO ke alamat dompet penerima");
  const token = await ethers.getContractAt("MockUSDC", tokenAddress);
  const tx = await token.faucet(to, ethers.parseUnits(amount, 6));
  await tx.wait();
  console.log(`✔ ${amount} mUSDC dikirim ke ${to} (tx ${tx.hash})`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
