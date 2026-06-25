import { ethers, network } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log(`Deploying Lockstep contracts on ${network.name} with ${deployer.address}`);

  const MockUSDC = await ethers.getContractFactory("MockUSDC");
  const usdc = await MockUSDC.deploy();
  await usdc.waitForDeployment();
  const usdcAddress = await usdc.getAddress();

  const LockstepEscrow = await ethers.getContractFactory("LockstepEscrow");
  const escrow = await LockstepEscrow.deploy(usdcAddress);
  await escrow.waitForDeployment();
  const escrowAddress = await escrow.getAddress();

  console.log("MockUSDC deployed to:       ", usdcAddress);
  console.log("LockstepEscrow deployed to: ", escrowAddress);

  if (network.name === "localhost" || network.name === "hardhat") {
    const envPath = path.join(__dirname, "..", "frontend", ".env.local");
    const content = [
      `NEXT_PUBLIC_MOCK_USDC_ADDRESS=${usdcAddress}`,
      `NEXT_PUBLIC_ESCROW_ADDRESS=${escrowAddress}`,
      "",
    ].join("\n");
    fs.writeFileSync(envPath, content, "utf-8");
    console.log("Updated frontend/.env.local with local contract addresses.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
