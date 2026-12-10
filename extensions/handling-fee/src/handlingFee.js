const HANDLING_FEE_PRODUCT_TYPE = "handlingfee";
const MINIMUM_EXCLUSIVE_CENTS = 0;
const MAXIMUM_EXCLUSIVE_CENTS = 5000;
const MAX_CART_CHANGES = 5;

export function variantGidFromSetting(productId) {
  if (productId == null) return null;

  const numericId = String(productId).trim();
  if (!/^\d+$/.test(numericId)) return null;

  return `gid://shopify/ProductVariant/${numericId}`;
}

export function planHandlingFeeChange({
  lines,
  subtotalAmount,
  variantId,
  instructions,
}) {
  if (!variantId) return null;

  const feeLines = (lines || []).filter(
    (line) => line.parentRelationship == null && isHandlingFeeLine(line, variantId),
  );
  const qualifyingCents = qualifyingSubtotalCents(feeLines, subtotalAmount);
  const chargeFee =
    qualifyingCents > MINIMUM_EXCLUSIVE_CENTS &&
    qualifyingCents < MAXIMUM_EXCLUSIVE_CENTS;
  const lineInstructions = instructions?.lines || {};

  if (!chargeFee) {
    const line = feeLines[0];
    if (!line || !lineInstructions.canRemoveCartLine) return null;
    return {
      type: "removeCartLine",
      id: line.id,
      quantity: line.quantity,
    };
  }

  const extras = feeLines.filter((line) => line.merchandise.id !== variantId);
  if (extras.length > 0) {
    if (!lineInstructions.canRemoveCartLine) return null;
    return {
      type: "removeCartLine",
      id: extras[0].id,
      quantity: extras[0].quantity,
    };
  }

  const configured = feeLines.filter((line) => line.merchandise.id === variantId);
  if (configured.length === 0) {
    if (!lineInstructions.canAddCartLine) return null;
    return {
      type: "addCartLine",
      merchandiseId: variantId,
      quantity: 1,
    };
  }

  if (configured.length > 1) {
    if (!lineInstructions.canRemoveCartLine) return null;
    return {
      type: "removeCartLine",
      id: configured[1].id,
      quantity: configured[1].quantity,
    };
  }

  if (configured[0].quantity !== 1) {
    if (!lineInstructions.canUpdateCartLine) return null;
    return {
      type: "updateCartLine",
      id: configured[0].id,
      quantity: 1,
    };
  }

  return null;
}

export function applyHandlingFeePlan(state) {
  const changes = [];
  let current = {
    lines: state.lines || [],
    subtotalAmount: state.subtotalAmount,
    variantId: state.variantId,
    instructions: state.instructions,
  };

  for (let step = 0; step < MAX_CART_CHANGES; step += 1) {
    const change = planHandlingFeeChange(current);
    if (!change) break;
    changes.push(change);
    current = {
      ...current,
      lines: applyChangeLocally(current.lines, change),
      subtotalAmount: applySubtotalLocally(current.subtotalAmount, current.lines, change),
    };
  }

  return changes;
}

export function isHandlingFeeLine(line, variantId) {
  const productType = line.merchandise?.product?.productType || "";
  if (productType.toLowerCase() === HANDLING_FEE_PRODUCT_TYPE) return true;
  return line.merchandise?.id === variantId;
}

function qualifyingSubtotalCents(feeLines, subtotalAmount) {
  const subtotalCents = toCents(subtotalAmount?.amount);
  const feeCents = feeLines.reduce(
    (sum, line) => sum + toCents(line.cost?.totalAmount?.amount),
    0,
  );
  return subtotalCents - feeCents;
}

function toCents(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100);
}

function applyChangeLocally(lines, change) {
  if (change.type === "addCartLine") {
    return [
      ...lines,
      {
        id: "local-handling-fee",
        quantity: change.quantity,
        parentRelationship: null,
        merchandise: {
          id: change.merchandiseId,
          product: {productType: "HandlingFee"},
        },
        cost: {totalAmount: {amount: 0}},
      },
    ];
  }

  if (change.type === "removeCartLine") {
    return lines.filter((line) => line.id !== change.id);
  }

  if (change.type === "updateCartLine") {
    return lines.map((line) =>
      line.id === change.id ? {...line, quantity: change.quantity} : line,
    );
  }

  return lines;
}

function applySubtotalLocally(subtotalAmount, linesBeforeChange, change) {
  if (change.type !== "removeCartLine") return subtotalAmount;

  const removed = linesBeforeChange.find((line) => line.id === change.id);
  const nextAmount =
    Number(subtotalAmount?.amount || 0) - Number(removed?.cost?.totalAmount?.amount || 0);

  return {
    ...subtotalAmount,
    amount: nextAmount,
  };
}
