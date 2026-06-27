import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";

describe("LockstepEscrow", function () {
  const AMOUNT = ethers.parseUnits("250", 6);

  async function deployFixture() {
    const [client, freelancer, arbiter, stranger] = await ethers.getSigners();
    const MockUSDC = await ethers.getContractFactory("MockUSDC");
    const usdc = await MockUSDC.deploy();
    const LockstepEscrow = await ethers.getContractFactory("LockstepEscrow");
    const escrow = await LockstepEscrow.deploy(await usdc.getAddress());

    await usdc.connect(client).faucet();
    await usdc.connect(client).approve(await escrow.getAddress(), ethers.MaxUint256);

    return { usdc, escrow, client, freelancer, arbiter, stranger };
  }

  it("locks a single non-zero paymentToken in the constructor", async function () {
    const LockstepEscrow = await ethers.getContractFactory("LockstepEscrow");
    await expect(LockstepEscrow.deploy(ethers.ZeroAddress)).to.be.revertedWithCustomError(
      LockstepEscrow,
      "InvalidAddress"
    );

    const { usdc, escrow, client, freelancer, arbiter } = await deployFixture();
    expect(await escrow.paymentToken()).to.equal(await usdc.getAddress());

    await escrow.connect(client).createEscrow(freelancer.address, arbiter.address, AMOUNT, 86400, 60, 120);
    const data = await escrow.escrows(1);
    expect(data.token).to.equal(await usdc.getAddress());
  });

  it("blocks job acceptance until the arbiter opts in", async function () {
    const { escrow, client, freelancer, arbiter, stranger } = await deployFixture();
    await escrow.connect(client).createEscrow(freelancer.address, arbiter.address, AMOUNT, 86400, 60, 120);

    await expect(escrow.connect(freelancer).acceptJob(1)).to.be.revertedWithCustomError(
      escrow,
      "ArbiterNotAccepted"
    );
    await expect(escrow.connect(stranger).acceptArbiter(1)).to.be.revertedWithCustomError(
      escrow,
      "Unauthorized"
    );

    await escrow.connect(arbiter).acceptArbiter(1);
    const data = await escrow.escrows(1);
    expect(data.arbiterAccepted).to.equal(true);

    await expect(escrow.connect(arbiter).acceptArbiter(1)).to.be.revertedWithCustomError(
      escrow,
      "ArbiterAlreadyAccepted"
    );
    await escrow.connect(freelancer).acceptJob(1);
  });

  it("completes the happy path (create -> arbiter accept -> job accept -> submit -> approve)", async function () {
    const { usdc, escrow, client, freelancer, arbiter } = await deployFixture();
    await escrow.connect(client).createEscrow(freelancer.address, arbiter.address, AMOUNT, 86400, 60, 120);

    await escrow.connect(arbiter).acceptArbiter(1);
    await escrow.connect(freelancer).acceptJob(1);
    await escrow.connect(freelancer).submitWork(1, "https://github.com/parame5h/vouch/pull/1");
    await escrow.connect(client).approveAndRelease(1);

    expect(await usdc.balanceOf(freelancer.address)).to.equal(AMOUNT);
    const data = await escrow.escrows(1);
    expect(data.status).to.equal(4); // Completed
  });

  it("prevents cancel-rug after acceptance until delivery deadline passes", async function () {
    const { usdc, escrow, client, freelancer, arbiter } = await deployFixture();
    const before = await usdc.balanceOf(client.address);

    await escrow.connect(client).createEscrow(freelancer.address, arbiter.address, AMOUNT, 60, 60, 120);
    await escrow.connect(arbiter).acceptArbiter(1);
    await escrow.connect(freelancer).acceptJob(1);

    await expect(escrow.connect(client).cancelEscrow(1)).to.be.revertedWithCustomError(
      escrow,
      "DeadlineNotPassed"
    );

    await time.increase(61);
    await escrow.connect(client).cancelEscrow(1);
    expect(await usdc.balanceOf(client.address)).to.equal(before);
  });

  it("unlocks auto-release and blocks late disputes after review window", async function () {
    const { usdc, escrow, client, freelancer, arbiter } = await deployFixture();
    await escrow.connect(client).createEscrow(freelancer.address, arbiter.address, AMOUNT, 86400, 60, 120);
    await escrow.connect(arbiter).acceptArbiter(1);
    await escrow.connect(freelancer).acceptJob(1);
    await escrow.connect(freelancer).submitWork(1, "https://github.com/parame5h/vouch/pull/2");

    await expect(escrow.connect(freelancer).claimAutoRelease(1)).to.be.revertedWithCustomError(
      escrow,
      "ReviewWindowActive"
    );

    await time.increase(60);
    await expect(escrow.connect(client).raiseDispute(1)).to.be.revertedWithCustomError(
      escrow,
      "ReviewWindowExpired"
    );

    await escrow.connect(freelancer).claimAutoRelease(1);
    expect(await usdc.balanceOf(freelancer.address)).to.equal(AMOUNT);
  });

  it("executes arbiter pro-rata split with zero dust", async function () {
    const { usdc, escrow, client, freelancer, arbiter } = await deployFixture();
    const oddAmount = 101n;
    const beforeClient = await usdc.balanceOf(client.address);

    await escrow.connect(client).createEscrow(freelancer.address, arbiter.address, oddAmount, 86400, 120, 120);
    await escrow.connect(arbiter).acceptArbiter(1);
    await escrow.connect(freelancer).acceptJob(1);
    await escrow.connect(freelancer).submitWork(1, "https://github.com/parame5h/vouch/pull/3");
    await escrow.connect(client).raiseDispute(1);

    await escrow.connect(arbiter).resolveDispute(1, 7000);
    const freelancerGot = await usdc.balanceOf(freelancer.address);
    const clientAfter = await usdc.balanceOf(client.address);

    expect(freelancerGot).to.equal(70n);
    expect(clientAfter).to.equal(beforeClient - 70n);
    expect(await usdc.balanceOf(await escrow.getAddress())).to.equal(0n);
  });

  it("unlocks 50/50 fallback when an accepted arbiter disappears past disputeTimeout", async function () {
    const { usdc, escrow, client, freelancer, arbiter } = await deployFixture();
    const beforeClient = await usdc.balanceOf(client.address);

    await escrow.connect(client).createEscrow(freelancer.address, arbiter.address, AMOUNT, 86400, 120, 60);
    await escrow.connect(arbiter).acceptArbiter(1);
    await escrow.connect(freelancer).acceptJob(1);
    await escrow.connect(freelancer).submitWork(1, "https://github.com/parame5h/vouch/pull/4");
    await escrow.connect(client).raiseDispute(1);

    await expect(escrow.connect(client).claimDisputeTimeout(1)).to.be.revertedWithCustomError(
      escrow,
      "DisputeTimeoutActive"
    );

    await time.increase(60);
    await escrow.connect(client).claimDisputeTimeout(1);

    expect(await usdc.balanceOf(freelancer.address)).to.equal(AMOUNT / 2n);
    expect(await usdc.balanceOf(client.address)).to.equal(beforeClient - AMOUNT / 2n);
  });

  it("records actual received balance if deployed with a fee-on-transfer token", async function () {
    const [client, freelancer, arbiter] = await ethers.getSigners();
    const MockFeeToken = await ethers.getContractFactory("MockFeeToken");
    const feeToken = await MockFeeToken.deploy();
    const LockstepEscrow = await ethers.getContractFactory("LockstepEscrow");
    const feeEscrow = await LockstepEscrow.deploy(await feeToken.getAddress());

    await feeToken.mint(client.address, 1_000n);
    await feeToken.connect(client).approve(await feeEscrow.getAddress(), 1_000n);

    await feeEscrow.connect(client).createEscrow(freelancer.address, arbiter.address, 1_000n, 86400, 60, 120);

    // 5% fee burned on transfer in -> contract received 950
    const data = await feeEscrow.escrows(1);
    expect(data.amount).to.equal(950n);
    expect(await feeToken.balanceOf(await feeEscrow.getAddress())).to.equal(950n);

    await feeEscrow.connect(arbiter).acceptArbiter(1);
    await feeEscrow.connect(freelancer).acceptJob(1);
    await feeEscrow.connect(client).approveAndRelease(1);
    expect(await feeToken.balanceOf(await feeEscrow.getAddress())).to.equal(0n);
  });
});
