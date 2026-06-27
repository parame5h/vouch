// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title LockstepEscrow
/// @notice Non-custodial single-token ERC-20 freelance escrow with arbiter opt-in,
///         delivery locks, review-window auto-release, and a 50/50 timeout fallback.
contract LockstepEscrow is ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum Status {
        Funded,
        InProgress,
        Submitted,
        Disputed,
        Completed,
        Refunded
    }

    struct Escrow {
        uint256 id;
        address client;
        address freelancer;
        address arbiter;
        address token;
        uint256 amount;
        uint64 deliveryDeadline;
        uint64 reviewPeriod;
        uint64 disputeTimeout;
        uint64 submittedAt;
        uint64 disputedAt;
        Status status;
        bool arbiterAccepted;
        string deliverableUrl;
    }

    address public immutable paymentToken;
    uint256 public nextEscrowId = 1;
    mapping(uint256 => Escrow) public escrows;
    mapping(address => uint256[]) private userEscrowIds;

    event EscrowCreated(
        uint256 indexed id,
        address indexed client,
        address indexed freelancer,
        address arbiter,
        address token,
        uint256 amount
    );
    event ArbiterAccepted(uint256 indexed id, address indexed arbiter);
    event JobAccepted(uint256 indexed id, address indexed freelancer);
    event WorkSubmitted(uint256 indexed id, string deliverableUrl, uint64 submittedAt);
    event EscrowCompleted(uint256 indexed id, uint256 freelancerPayout, uint256 clientRefund);
    event EscrowRefunded(uint256 indexed id, address indexed client, uint256 amount);
    event DisputeRaised(uint256 indexed id, address indexed raisedBy, uint64 disputedAt);
    event DisputeResolved(
        uint256 indexed id,
        address indexed arbiter,
        uint16 freelancerBps,
        uint256 freelancerPayout,
        uint256 clientRefund
    );

    error InvalidAddress();
    error InvalidAmount();
    error InvalidDuration();
    error Unauthorized();
    error InvalidStatus();
    error ArbiterNotAccepted();
    error ArbiterAlreadyAccepted();
    error DeadlineNotPassed();
    error ReviewWindowExpired();
    error ReviewWindowActive();
    error DisputeTimeoutActive();
    error EmptyDeliverable();
    error InvalidSplitBps();

    constructor(address _paymentToken) {
        if (_paymentToken == address(0)) revert InvalidAddress();
        paymentToken = _paymentToken;
    }

    function createEscrow(
        address freelancer,
        address arbiter,
        uint256 amount,
        uint64 deliveryDuration,
        uint64 reviewPeriod,
        uint64 disputeTimeout
    ) external nonReentrant returns (uint256 id) {
        if (freelancer == address(0) || arbiter == address(0)) {
            revert InvalidAddress();
        }
        if (freelancer == msg.sender || arbiter == msg.sender || arbiter == freelancer) {
            revert InvalidAddress();
        }
        if (amount == 0) revert InvalidAmount();
        if (deliveryDuration == 0 || reviewPeriod == 0 || disputeTimeout == 0) {
            revert InvalidDuration();
        }

        // Measure received balance to protect accounting even if deployed with a fee-on-transfer token.
        uint256 balanceBefore = IERC20(paymentToken).balanceOf(address(this));
        IERC20(paymentToken).safeTransferFrom(msg.sender, address(this), amount);
        uint256 received = IERC20(paymentToken).balanceOf(address(this)) - balanceBefore;
        if (received == 0) revert InvalidAmount();

        id = nextEscrowId++;
        uint64 deadline = uint64(block.timestamp) + deliveryDuration;

        escrows[id] = Escrow({
            id: id,
            client: msg.sender,
            freelancer: freelancer,
            arbiter: arbiter,
            token: paymentToken,
            amount: received,
            deliveryDeadline: deadline,
            reviewPeriod: reviewPeriod,
            disputeTimeout: disputeTimeout,
            submittedAt: 0,
            disputedAt: 0,
            status: Status.Funded,
            arbiterAccepted: false,
            deliverableUrl: ""
        });

        userEscrowIds[msg.sender].push(id);
        userEscrowIds[freelancer].push(id);
        userEscrowIds[arbiter].push(id);

        emit EscrowCreated(id, msg.sender, freelancer, arbiter, paymentToken, received);
    }

    function acceptArbiter(uint256 id) external {
        Escrow storage e = escrows[id];
        if (msg.sender != e.arbiter) revert Unauthorized();
        if (e.status != Status.Funded) revert InvalidStatus();
        if (e.arbiterAccepted) revert ArbiterAlreadyAccepted();

        e.arbiterAccepted = true;
        emit ArbiterAccepted(id, msg.sender);
    }

    function acceptJob(uint256 id) external {
        Escrow storage e = escrows[id];
        if (msg.sender != e.freelancer) revert Unauthorized();
        if (e.status != Status.Funded) revert InvalidStatus();
        if (!e.arbiterAccepted) revert ArbiterNotAccepted();

        e.status = Status.InProgress;
        emit JobAccepted(id, msg.sender);
    }

    function cancelEscrow(uint256 id) external nonReentrant {
        Escrow storage e = escrows[id];
        if (msg.sender != e.client) revert Unauthorized();

        if (e.status == Status.Funded) {
            // Client can cancel freely before the freelancer accepts.
        } else if (e.status == Status.InProgress) {
            // Once work starts, cancellation stays locked until the delivery deadline passes.
            if (block.timestamp <= e.deliveryDeadline) revert DeadlineNotPassed();
        } else {
            revert InvalidStatus();
        }

        e.status = Status.Refunded;
        IERC20(e.token).safeTransfer(e.client, e.amount);
        emit EscrowRefunded(id, e.client, e.amount);
    }

    function submitWork(uint256 id, string calldata deliverableUrl) external {
        Escrow storage e = escrows[id];
        if (msg.sender != e.freelancer) revert Unauthorized();
        if (e.status != Status.InProgress) revert InvalidStatus();
        if (bytes(deliverableUrl).length == 0) revert EmptyDeliverable();

        e.deliverableUrl = deliverableUrl;
        e.submittedAt = uint64(block.timestamp);
        e.status = Status.Submitted;

        emit WorkSubmitted(id, deliverableUrl, e.submittedAt);
    }

    function approveAndRelease(uint256 id) external nonReentrant {
        Escrow storage e = escrows[id];
        if (msg.sender != e.client) revert Unauthorized();
        if (e.status != Status.InProgress && e.status != Status.Submitted) {
            revert InvalidStatus();
        }

        e.status = Status.Completed;
        IERC20(e.token).safeTransfer(e.freelancer, e.amount);
        emit EscrowCompleted(id, e.amount, 0);
    }

    function claimAutoRelease(uint256 id) external nonReentrant {
        Escrow storage e = escrows[id];
        if (msg.sender != e.freelancer) revert Unauthorized();
        if (e.status != Status.Submitted) revert InvalidStatus();
        if (block.timestamp < e.submittedAt + e.reviewPeriod) revert ReviewWindowActive();

        e.status = Status.Completed;
        IERC20(e.token).safeTransfer(e.freelancer, e.amount);
        emit EscrowCompleted(id, e.amount, 0);
    }

    function raiseDispute(uint256 id) external {
        Escrow storage e = escrows[id];
        if (msg.sender != e.client && msg.sender != e.freelancer) revert Unauthorized();
        if (e.status != Status.Submitted) revert InvalidStatus();
        // Block disputes once the review window closes so auto-release cannot be front-run.
        if (block.timestamp >= e.submittedAt + e.reviewPeriod) revert ReviewWindowExpired();

        e.status = Status.Disputed;
        e.disputedAt = uint64(block.timestamp);
        emit DisputeRaised(id, msg.sender, e.disputedAt);
    }

    function resolveDispute(uint256 id, uint16 freelancerBps) external nonReentrant {
        Escrow storage e = escrows[id];
        if (msg.sender != e.arbiter) revert Unauthorized();
        if (e.status != Status.Disputed) revert InvalidStatus();
        if (freelancerBps > 10_000) revert InvalidSplitBps();

        e.status = Status.Completed;

        uint256 freelancerPayout = (e.amount * freelancerBps) / 10_000;
        uint256 clientRefund = e.amount - freelancerPayout;

        if (freelancerPayout > 0) {
            IERC20(e.token).safeTransfer(e.freelancer, freelancerPayout);
        }
        if (clientRefund > 0) {
            IERC20(e.token).safeTransfer(e.client, clientRefund);
        }

        emit DisputeResolved(id, msg.sender, freelancerBps, freelancerPayout, clientRefund);
        emit EscrowCompleted(id, freelancerPayout, clientRefund);
    }

    function claimDisputeTimeout(uint256 id) external nonReentrant {
        Escrow storage e = escrows[id];
        if (msg.sender != e.client && msg.sender != e.freelancer) revert Unauthorized();
        if (e.status != Status.Disputed) revert InvalidStatus();
        if (block.timestamp < e.disputedAt + e.disputeTimeout) revert DisputeTimeoutActive();

        e.status = Status.Completed;

        uint256 freelancerPayout = e.amount / 2;
        uint256 clientRefund = e.amount - freelancerPayout;

        if (freelancerPayout > 0) {
            IERC20(e.token).safeTransfer(e.freelancer, freelancerPayout);
        }
        if (clientRefund > 0) {
            IERC20(e.token).safeTransfer(e.client, clientRefund);
        }

        emit EscrowCompleted(id, freelancerPayout, clientRefund);
    }

    function getUserEscrows(address user) external view returns (Escrow[] memory list) {
        uint256[] storage ids = userEscrowIds[user];
        list = new Escrow[](ids.length);
        for (uint256 i = 0; i < ids.length; i++) {
            list[i] = escrows[ids[i]];
        }
    }
}
