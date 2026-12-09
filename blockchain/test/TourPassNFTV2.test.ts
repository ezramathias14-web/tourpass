import { expect } from "chai";
import { ethers } from "hardhat";
import { buildSlotPlans } from "../scripts/slots";

describe("TourPassNFTV2", function () {
  async function fixture() {
    const [owner, buyer, guest, ranger, other] = await ethers.getSigners();
    const Mock = await ethers.getContractFactory("MockUSDC");
    const mock = await Mock.deploy();
    await mock.waitForDeployment();

    const Pass = await ethers.getContractFactory("TourPassNFTV2");
    const pass = await Pass.deploy(owner.address);
    await pass.waitForDeployment();

    await pass.setAcceptedStablecoin(await mock.getAddress(), true);
    const slotKey = ethers.keccak256(ethers.toUtf8Bytes("BROMO-2026-12-20-08:00"));
    await pass.configureVisitSlot(
      slotKey, "BROMO", "2026-12-20", "08:00",
      await mock.getAddress(), 25_000_000n, 10, true
    );
    await pass.setSlotGatekeeper(slotKey, ranger.address, true);
    await mock.faucet(buyer.address, 500_000_000n);
    await mock.connect(buyer).approve(await pass.getAddress(), 500_000_000n);

    return { owner, buyer, guest, ranger, other, mock, pass, slotKey };
  }

  it("mints a ticket after ERC-20 payment and stores its owner", async function () {
    const { buyer, mock, pass, slotKey, guest } = await fixture();
    const commitment = ethers.keccak256(ethers.toUtf8Bytes("salted-commitment-1"));
    await pass.connect(buyer).mintPasses(
      slotKey, [guest.address], [commitment], ["ipfs://tourpass/1"]
    );
    expect(await pass.ownerOf(1)).to.equal(guest.address);
    expect(await mock.balanceOf(await pass.conservationTreasury())).to.equal(25_000_000n);
    expect((await pass.getPass(1)).redeemed).to.equal(false);
  });

  it("rejects more than four tickets in one order", async function () {
    const { buyer, pass, slotKey, guest } = await fixture();
    const recipients = [guest.address, guest.address, guest.address, guest.address, guest.address];
    const commits = [1,2,3,4,5].map(n => ethers.keccak256(ethers.toUtf8Bytes(`commit-${n}`)));
    await expect(pass.connect(buyer).mintPasses(slotKey, recipients, commits, ["a","b","c","d","e"]))
      .to.be.revertedWith("Order must contain 1-4 tickets");
  });

  it("rejects duplicate identity commitment for the same slot", async function () {
    const { buyer, guest, other, pass, slotKey } = await fixture();
    const commitment = ethers.keccak256(ethers.toUtf8Bytes("same-identity"));
    await pass.connect(buyer).mintPasses(slotKey, [guest.address], [commitment], ["ipfs://1"]);
    await expect(pass.connect(buyer).mintPasses(slotKey, [other.address], [commitment], ["ipfs://2"]))
      .to.be.revertedWith("Identity already has pass for this slot");
  });

  it("blocks ordinary ERC-721 transfer and permits controlled name transfer once", async function () {
    const { buyer, guest, other, pass, slotKey } = await fixture();
    const commitment = ethers.keccak256(ethers.toUtf8Bytes("identity-a"));
    const next = ethers.keccak256(ethers.toUtf8Bytes("identity-b"));
    await pass.connect(buyer).mintPasses(slotKey, [guest.address], [commitment], ["ipfs://1"]);
    await expect(pass.connect(guest).transferFrom(guest.address, other.address, 1))
      .to.be.revertedWith("Use TourPass transfer flow");
    await pass.connect(guest).transferName(1, other.address, next);
    expect(await pass.ownerOf(1)).to.equal(other.address);
    await expect(pass.connect(other).transferName(1, guest.address, commitment))
      .to.be.revertedWith("Transfer limit reached");
  });

  it("allows only the slot gatekeeper to redeem and rejects double redemption", async function () {
    const { buyer, guest, ranger, other, pass, slotKey } = await fixture();
    const commitment = ethers.keccak256(ethers.toUtf8Bytes("identity-redeem"));
    await pass.connect(buyer).mintPasses(slotKey, [guest.address], [commitment], ["ipfs://1"]);
    await expect(pass.connect(other).redeemTicket(1, slotKey)).to.be.revertedWith("Unauthorized gatekeeper");
    await pass.connect(ranger).redeemTicket(1, slotKey);
    await expect(pass.connect(ranger).redeemTicket(1, slotKey)).to.be.revertedWith("Ticket already redeemed");
  });

  it("enforces slot capacity", async function () {
    const { buyer, guest, pass, slotKey } = await fixture();
    const c1 = ethers.keccak256(ethers.toUtf8Bytes("capacity-1"));
    const c2 = ethers.keccak256(ethers.toUtf8Bytes("capacity-2"));
    await pass.connect(buyer).mintPasses(slotKey, [guest.address], [c1], ["ipfs://1"]);
    // Slot capacity is 10; configure a new slot with capacity 1 for a separate check.
    const slot2 = ethers.keccak256(ethers.toUtf8Bytes("small-slot"));
    await pass.configureVisitSlot(slot2, "BROMO", "2026-12-21", "08:00",
      await (await ethers.getContractAt("MockUSDC", await pass.visitSlots(slotKey).then((s:any)=>s.paymentToken))).getAddress(),
      25_000_000n, 1, true);
    await pass.connect(buyer).mintPasses(slot2, [guest.address], [c2], ["ipfs://2"]);
    const c3 = ethers.keccak256(ethers.toUtf8Bytes("capacity-3"));
    await expect(pass.connect(buyer).mintPasses(slot2, [guest.address], [c3], ["ipfs://3"]))
      .to.be.revertedWith("Visit slot sold out");
  });

  it("mints with an app slot from slots.json and emits one PassMinted per guest", async function () {
    const { owner, buyer, mock, pass } = await fixture();
    const plan = buildSlotPlans({ destinations: ["bromo"] }).find((p) => p.active)!;
    // slotKey harus sama dengan makeSlotKey() di frontend: keccak256(abi.encodePacked(dest, date, time))
    expect(plan.slotKey).to.equal(
      ethers.keccak256(ethers.solidityPacked(["string", "string", "string"], ["bromo", plan.visitDate, plan.slotTime]))
    );
    await pass.connect(owner).configureVisitSlot(
      plan.slotKey, plan.destinationId, plan.visitDate, plan.slotTime,
      await mock.getAddress(), plan.price, plan.capacity, plan.active
    );
    const commits = ["a", "b"].map((n) => ethers.keccak256(ethers.toUtf8Bytes(`guest-${n}`)));
    const tx = await pass.connect(buyer).mintPasses(plan.slotKey, [buyer.address, buyer.address], commits, ["data:1", "data:2"]);
    const receipt = await tx.wait();
    const minted = receipt!.logs
      .map((l) => { try { return pass.interface.parseLog(l); } catch { return null; } })
      .filter((e) => e?.name === "PassMinted");
    expect(minted.length).to.equal(2);
    expect(await mock.balanceOf(await pass.conservationTreasury())).to.equal(plan.price * 2n);
  });

  it("resells at or below original price: buyer pays, seller gets 95%, treasury 5%", async function () {
    const { owner, buyer, guest, mock, pass, slotKey } = await fixture();
    const c1 = ethers.keccak256(ethers.toUtf8Bytes("seller-identity"));
    const c2 = ethers.keccak256(ethers.toUtf8Bytes("buyer-identity"));
    await pass.connect(buyer).mintPasses(slotKey, [buyer.address], [c1], ["data:1"]);
    await expect(pass.connect(buyer).listForResale(1, 25_000_001n)).to.be.revertedWith("Resale price exceeds original");
    await pass.connect(buyer).listForResale(1, 20_000_000n);

    await mock.faucet(guest.address, 20_000_000n);
    await mock.connect(guest).approve(await pass.getAddress(), 20_000_000n);
    const sellerBefore = await mock.balanceOf(buyer.address);
    const treasuryBefore = await mock.balanceOf(owner.address);
    await expect(pass.connect(guest).buyResale(1, c2)).to.emit(pass, "PassResold").withArgs(1, buyer.address, guest.address, 20_000_000n);
    expect(await pass.ownerOf(1)).to.equal(guest.address);
    expect((await mock.balanceOf(buyer.address)) - sellerBefore).to.equal(19_000_000n);
    expect((await mock.balanceOf(owner.address)) - treasuryBefore).to.equal(1_000_000n);
    // Satu kali pindah tangan: tidak bisa dijual atau dialihkan lagi
    await expect(pass.connect(guest).listForResale(1, 1n)).to.be.revertedWith("Transfer limit reached");
  });

  it("cancelled listings cannot be bought", async function () {
    const { buyer, guest, mock, pass, slotKey } = await fixture();
    await pass.connect(buyer).mintPasses(slotKey, [buyer.address], [ethers.keccak256(ethers.toUtf8Bytes("x"))], ["data:1"]);
    await pass.connect(buyer).listForResale(1, 10_000_000n);
    await pass.connect(buyer).cancelResale(1);
    await mock.faucet(guest.address, 10_000_000n);
    await mock.connect(guest).approve(await pass.getAddress(), 10_000_000n);
    await expect(pass.connect(guest).buyResale(1, ethers.keccak256(ethers.toUtf8Bytes("y")))).to.be.revertedWith("Not listed");
  });
});
