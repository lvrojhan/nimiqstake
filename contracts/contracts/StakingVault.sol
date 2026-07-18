pragma solidity ^0.8.20;

import "./NimiqToken.sol";

contract StakingVault {

    struct Stake {
        uint256 amount;
        uint256 startTime;
        uint256 lastClaim;
    }

    mapping(address => Stake) public stakes;

    uint256 public constant APY = 250;
    uint256 public constant BASIS = 10000;
    uint256 public constant YEAR = 31536000;
    uint256 public constant LOCK = 14 days;

    bool public paused;
    bool private locked;

    address public owner;
    NimiqToken public token;

    constructor(address _token) {
        owner = msg.sender;
        token = NimiqToken(_token);
    }

    modifier noReenter() {
        require(!locked, "REENTRANCY");
        locked = true;
        _;
        locked = false;
    }

    modifier onlyOwner() {
        require(msg.sender == owner, "NOT_OWNER");
        _;
    }

    modifier whenNotPaused() {
        require(!paused, "PAUSED");
        _;
    }

    function stake() external payable whenNotPaused {
        require(msg.value > 0, "NO_VALUE");

        stakes[msg.sender].amount += msg.value;
        stakes[msg.sender].startTime = block.timestamp;
        stakes[msg.sender].lastClaim = block.timestamp;
    }

    function pendingReward(address user) public view returns (uint256) {
        Stake memory s = stakes[user];
        if (s.amount == 0) return 0;

        uint256 timePassed = block.timestamp - s.lastClaim;

        return (s.amount * APY * timePassed) / (YEAR * BASIS);
    }

    // =========================
    // CLAIM → MINT TOKENS
    // =========================
    function claim() external noReenter whenNotPaused {
        uint256 reward = pendingReward(msg.sender);
        require(reward > 0, "NO_REWARD");

        stakes[msg.sender].lastClaim = block.timestamp;

        token.mint(msg.sender, reward);
    }

    function withdraw() external noReenter whenNotPaused {
        Stake memory s = stakes[msg.sender];
        require(block.timestamp >= s.startTime + LOCK, "LOCKED");

        uint256 amount = s.amount;
        require(amount > 0, "NO_STAKE");

        stakes[msg.sender].amount = 0;

        payable(msg.sender).transfer(amount);
    }

    function pause() external onlyOwner {
        paused = true;
    }

    function unpause() external onlyOwner {
        paused = false;
    }
}