// Facilitator — our stand-in for the HSP Gateway.
//
// Verifies (a) the buyer's signed Payment Mandate and its spend caps and
// (b) the per-call EIP-3009 authorization, then settles on-chain and
// writes a verifiable receipt. In production this role is played by the
// official HSP MCP server / Merchant Gateway; the verification contract
// (mandate -> signature -> caps -> settle -> receipt) is identical.
import { verifyTypedData, parseSignature } from 'viem';
import { MANDATE_TYPES, mandateDomain, TRANSFER_WITH_AUTHORIZATION_TYPES, tokenDomain } from '../lib/mandate.js';
import { loadBuild } from '../lib/config.js';
import { logEvent } from '../lib/log.js';

export function createFacilitator({ chainId, publicClient, walletClient, deployment }) {
  const token = loadBuild('TestUSD');
  const registry = loadBuild('ReceiptRegistry');
  const settledByMandate = new Map(); // mandateId -> bigint atomic settled (in-memory; production: index ReceiptRegistry events)

  async function verifyMandate(mandate, signature) {
    const ok = await verifyTypedData({
      address: mandate.buyer,
      domain: mandateDomain(chainId, deployment.contracts.ReceiptRegistry),
      types: MANDATE_TYPES,
      primaryType: 'PaymentMandate',
      message: mandate,
      signature,
    });
    if (!ok) throw new Error('mandate signature invalid');
    if (BigInt(mandate.expiry) < BigInt(Math.floor(Date.now() / 1000))) throw new Error('mandate expired');
    return true;
  }

  async function verifyPayment({ requirements, payload, mandate }) {
    const auth = payload.payload.authorization;
    const amount = BigInt(requirements.amount);
    if (auth.from !== mandate.buyer) throw new Error('payer != mandate buyer');
    if (auth.to !== requirements.payTo) throw new Error('payee mismatch');
    if (BigInt(auth.value) !== amount) throw new Error('amount mismatch');
    if (amount > BigInt(mandate.perTxCap)) throw new Error('per-tx cap exceeded');
    const mId = payload.mandateId;
    const settled = settledByMandate.get(mId) || 0n;
    if (settled + amount > BigInt(mandate.totalCap)) throw new Error('total cap exceeded');
    const now = BigInt(Math.floor(Date.now() / 1000));
    if (now <= BigInt(auth.validAfter) || now >= BigInt(auth.validBefore)) throw new Error('authorization outside validity window');
    const used = await publicClient.readContract({
      address: requirements.asset,
      abi: token.abi,
      functionName: 'authorizationState',
      args: [auth.from, auth.nonce],
    });
    if (used) throw new Error('authorization nonce already used');
    const sigOk = await verifyTypedData({
      address: auth.from,
      domain: tokenDomain({ chainId, token: requirements.asset }),
      types: TRANSFER_WITH_AUTHORIZATION_TYPES,
      primaryType: 'TransferWithAuthorization',
      message: { from: auth.from, to: auth.to, value: BigInt(auth.value), validAfter: BigInt(auth.validAfter), validBefore: BigInt(auth.validBefore), nonce: auth.nonce },
      signature: payload.payload.signature,
    });
    if (!sigOk) throw new Error('EIP-3009 signature invalid');
    return true;
  }

  async function settle({ requirements, payload, mandate }) {
    await verifyPayment({ requirements, payload, mandate });
    const auth = payload.payload.authorization;
    const { v, r, s } = parseSignature(payload.payload.signature);
    const settleTx = await walletClient.writeContract({
      address: requirements.asset,
      abi: token.abi,
      functionName: 'transferWithAuthorization',
      args: [auth.from, auth.to, BigInt(auth.value), BigInt(auth.validAfter), BigInt(auth.validBefore), auth.nonce, Number(v), r, s],
    });
    await publicClient.waitForTransactionReceipt({ hash: settleTx });
    const receiptTx = await walletClient.writeContract({
      address: deployment.contracts.ReceiptRegistry,
      abi: registry.abi,
      functionName: 'recordReceipt',
      args: [payload.mandateId, payload.taskId, auth.from, auth.to, requirements.asset, BigInt(auth.value)],
    });
    const rc = await publicClient.waitForTransactionReceipt({ hash: receiptTx });
    const count = await publicClient.readContract({ address: deployment.contracts.ReceiptRegistry, abi: registry.abi, functionName: 'receiptCount' });
    const mId = payload.mandateId;
    settledByMandate.set(mId, (settledByMandate.get(mId) || 0n) + BigInt(auth.value));
    logEvent('facilitator', 'settled', { mandateId: mId, taskId: payload.taskId, amount: auth.value, settleTx, receiptTx, receiptIndex: (count - 1n).toString(), block: rc.blockNumber.toString() });
    return { settleTx, receiptTx, receiptIndex: count - 1n };
  }

  return { verifyMandate, verifyPayment, settle };
}
