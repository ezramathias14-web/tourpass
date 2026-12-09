import { ethers } from "hardhat";
import * as dotenv from "dotenv";
dotenv.config();

async function main() {
  const [deployer] = await ethers.getSigners();
  const treasury = process.env.TREASURY_ADDRESS || deployer.address;
  if (!ethers.isAddress(treasury)) throw new Error("Set a valid TREASURY_ADDRESS");

  console.log("Network:", (await ethers.provider.getNetwork()).chainId.toString());
  console.log("Deployer:", deployer.address);
  console.log("Treasury:", treasury);

  const MockUSDC = await ethers.getContractFactory("MockUSDC");
  const mock = await MockUSDC.deploy();
  await mock.waitForDeployment();
  const mockAddress = await mock.getAddress();

  const TourPass = await ethers.getContractFactory("TourPassNFTV2");
  const tourpass = await TourPass.deploy(treasury);
  await tourpass.waitForDeployment();
  const tourpassAddress = await tourpass.getAddress();

  const acceptedTx = await tourpass.setAcceptedStablecoin(mockAddress, true);
  await acceptedTx.wait();

  console.log("\nDeployment complete:");
  console.log("MOCK_USDC_ADDRESS=" + mockAddress);
  console.log("TOURPASS_CONTRACT_ADDRESS=" + tourpassAddress);
  console.log("TREASURY_ADDRESS=" + treasury);
  console.log("\nSave these addresses. Do not commit private keys.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
