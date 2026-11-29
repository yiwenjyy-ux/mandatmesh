// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

interface IERC20Mini {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function transfer(address to, uint256 amount) external returns (bool);
    function balanceOf(address account) external view returns (uint256);
}

/// @title MiniAMM — minimal constant-product AMM (x*y=k, 0.3% fee)
/// @notice Track-1 demo venue. HSKSwap is a Uniswap V3 fork whose *testnet*
///         router/factory addresses are not published in the official docs
///         (verified 2026-11-29), so the trading agent demos against this
///         stand-in pool on HSK testnet; the agent's venue adapter can be
///         re-pointed at HSKSwap (SwapRouter02) without logic changes.
contract MiniAMM {
    IERC20Mini public immutable tokenA; // e.g. TestHSK (18 dp)
    IERC20Mini public immutable tokenB; // e.g. TestUSD (6 dp)

    uint256 public reserveA;
    uint256 public reserveB;

    event LiquidityAdded(address indexed provider, uint256 amountA, uint256 amountB);
    event Swap(address indexed trader, address indexed tokenIn, uint256 amountIn, uint256 amountOut);

    constructor(address _tokenA, address _tokenB) {
        tokenA = IERC20Mini(_tokenA);
        tokenB = IERC20Mini(_tokenB);
    }

    function addLiquidity(uint256 amountA, uint256 amountB) external {
        require(tokenA.transferFrom(msg.sender, address(this), amountA), "transferA");
        require(tokenB.transferFrom(msg.sender, address(this), amountB), "transferB");
        reserveA += amountA;
        reserveB += amountB;
        emit LiquidityAdded(msg.sender, amountA, amountB);
    }

    /// @notice Spot price of 1 tokenA denominated in tokenB, scaled by 1e18.
    ///         Assumes tokenA has 18 decimals and tokenB has 6 (demo pair).
    ///         price = (reserveB / 1e6) / (reserveA / 1e18) * 1e18
    function spotPrice() external view returns (uint256) {
        require(reserveA > 0 && reserveB > 0, "no liquidity");
        return (reserveB * 10 ** 30) / reserveA;
    }

    function getAmountOut(uint256 amountIn, uint256 reserveIn, uint256 reserveOut) public pure returns (uint256) {
        uint256 amountInWithFee = amountIn * 997;
        return (amountInWithFee * reserveOut) / (reserveIn * 1000 + amountInWithFee);
    }

    /// @param tokenIn address of tokenA or tokenB
    /// @param minOut slippage guard chosen by the agent's risk module
    function swap(address tokenIn, uint256 amountIn, uint256 minOut) external returns (uint256 amountOut) {
        bool isA = tokenIn == address(tokenA);
        require(isA || tokenIn == address(tokenB), "bad token");
        (IERC20Mini tIn, IERC20Mini tOut) = isA ? (tokenA, tokenB) : (tokenB, tokenA);
        (uint256 rIn, uint256 rOut) = isA ? (reserveA, reserveB) : (reserveB, reserveA);
        require(tIn.transferFrom(msg.sender, address(this), amountIn), "transferIn");
        amountOut = getAmountOut(amountIn, rIn, rOut);
        require(amountOut >= minOut && amountOut < rOut, "slippage");
        if (isA) {
            reserveA += amountIn;
            reserveB -= amountOut;
        } else {
            reserveB += amountIn;
            reserveA -= amountOut;
        }
        require(tOut.transfer(msg.sender, amountOut), "transferOut");
        emit Swap(msg.sender, tokenIn, amountIn, amountOut);
    }
}
