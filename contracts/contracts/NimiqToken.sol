// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract NimiqToken is ERC20, Ownable {

    constructor() ERC20("Nimiq Stake Token", "NIMIQ") {}

    // =========================
    // MINT REWARDS (ONLY VAULT)
    // =========================
    address public stakingVault;

    modifier onlyVault() {
        require(msg.sender == stakingVault, "NOT_VAULT");
        _;
    }

    function setVault(address _vault) external onlyOwner {
        stakingVault = _vault;
    }

    function mint(address to, uint256 amount) external onlyVault {
        _mint(to, amount);
    }
}