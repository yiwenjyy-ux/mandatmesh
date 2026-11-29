// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title ReceiptRegistry — one verifiable on-chain receipt per paid agent task.
/// @notice The facilitator writes a receipt after each settled x402 payment,
///         binding the HSP-style mandate id, the task id and the payment tx
///         context into a single auditable record on HSK Chain.
contract ReceiptRegistry {
    struct Receipt {
        bytes32 mandateId;
        bytes32 taskId;
        address payer;
        address payee;
        address token;
        uint256 amount;
        uint256 timestamp;
    }

    Receipt[] public receipts;
    mapping(bytes32 => uint256) public receiptIndexByTask;

    event ReceiptRecorded(
        uint256 indexed index,
        bytes32 indexed mandateId,
        bytes32 indexed taskId,
        address payer,
        address payee,
        uint256 amount
    );

    function recordReceipt(
        bytes32 mandateId,
        bytes32 taskId,
        address payer,
        address payee,
        address token,
        uint256 amount
    ) external returns (uint256 index) {
        index = receipts.length;
        receipts.push(
            Receipt({
                mandateId: mandateId,
                taskId: taskId,
                payer: payer,
                payee: payee,
                token: token,
                amount: amount,
                timestamp: block.timestamp
            })
        );
        receiptIndexByTask[taskId] = index + 1; // 0 = none
        emit ReceiptRecorded(index, mandateId, taskId, payer, payee, amount);
    }

    function receiptCount() external view returns (uint256) {
        return receipts.length;
    }

    function getReceipt(uint256 index) external view returns (Receipt memory) {
        return receipts[index];
    }
}
