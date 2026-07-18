import { ethers } from "hardhat";

async function main() {

  const Token = await ethers.deployContract("NimiqToken");
  await Token.waitForDeployment();

  const Vault = await ethers.deployContract("StakingVault", [
    await Token.getAddress()
  ]);

  await Vault.waitForDeployment();

  await Token.setVault(await Vault.getAddress());

  console.log("Token:", await Token.getAddress());
  console.log("Vault:", await Vault.getAddress());
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});