// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// @notice One funded, two-clip round. Votes are public, one per address, not per person.
/// @dev Clip digests identify submitted bytes. The contract does not verify authorship.
contract Matchcut {
    address payable public immutable sponsor;
    address payable public immutable creatorA;
    address payable public immutable creatorB;
    bytes32 public immutable clipA;
    bytes32 public immutable clipB;
    uint256 public immutable deadline;
    uint256 public immutable prize;

    mapping(address => bool) public hasVoted;
    uint256 public votesA;
    uint256 public votesB;
    bool public finalized;
    address payable public winner;
    uint256 public pending;
    bool private locked;

    event Voted(address indexed voter, uint8 indexed choice);
    event Finalized(address indexed winner, uint256 votesA, uint256 votesB, uint256 amount);
    event Paid(address indexed recipient, uint256 amount);
    event PaymentDeferred(address indexed winner, uint256 amount);

    error TestNetworkOnly();
    error InvalidCreator();
    error InvalidClip();
    error InvalidDuration();
    error EmptyPrize();
    error VotingClosed();
    error InvalidChoice();
    error AlreadyVoted();
    error VotingOpen();
    error AlreadyFinalized();
    error NotWinner();
    error NothingPending();
    error InvalidRecipient();
    error TransferFailed();
    error Reentrant();

    constructor(
        address payable creatorA_,
        address payable creatorB_,
        bytes32 clipA_,
        bytes32 clipB_,
        uint256 durationSeconds
    ) payable {
        if (block.chainid != 10143 && block.chainid != 31337) revert TestNetworkOnly();
        if (creatorA_ == address(0) || creatorB_ == address(0) || creatorA_ == creatorB_
            || creatorA_ == address(this) || creatorB_ == address(this)) revert InvalidCreator();
        if (clipA_ == bytes32(0) || clipB_ == bytes32(0) || clipA_ == clipB_) revert InvalidClip();
        if (durationSeconds < 20 || durationSeconds > 1 days) revert InvalidDuration();
        if (msg.value == 0) revert EmptyPrize();

        sponsor = payable(msg.sender);
        creatorA = creatorA_;
        creatorB = creatorB_;
        clipA = clipA_;
        clipB = clipB_;
        deadline = block.timestamp + durationSeconds;
        prize = msg.value;
    }

    modifier nonReentrant() {
        if (locked) revert Reentrant();
        locked = true;
        _;
        locked = false;
    }

    function vote(uint8 choice) external {
        if (block.timestamp >= deadline) revert VotingClosed();
        if (choice > 1) revert InvalidChoice();
        if (hasVoted[msg.sender]) revert AlreadyVoted();
        hasVoted[msg.sender] = true;
        if (choice == 0) ++votesA;
        else ++votesB;
        emit Voted(msg.sender, choice);
    }

    /// @notice Anyone can settle at or after the deadline. All ties refund the sponsor.
    function finalize() external nonReentrant {
        if (finalized) revert AlreadyFinalized();
        if (block.timestamp < deadline) revert VotingOpen();
        finalized = true;
        address payable payee = votesA == votesB ? sponsor : (votesA > votesB ? creatorA : creatorB);
        winner = payee;
        emit Finalized(payee, votesA, votesB, prize);

        // A reverting wallet cannot prevent the round from closing.
        (bool ok,) = payee.call{value: prize, gas: 50000}("");
        if (ok) emit Paid(payee, prize);
        else {
            pending = prize;
            emit PaymentDeferred(payee, prize);
        }
    }

    /// @notice Only the recorded payee can redirect their deferred transfer.
    function claim(address payable recipient) external nonReentrant {
        if (msg.sender != winner) revert NotWinner();
        uint256 amount = pending;
        if (amount == 0) revert NothingPending();
        if (recipient == address(0) || recipient == address(this)) revert InvalidRecipient();
        pending = 0;
        (bool ok,) = recipient.call{value: amount}("");
        if (!ok) revert TransferFailed();
        emit Paid(recipient, amount);
    }
}
