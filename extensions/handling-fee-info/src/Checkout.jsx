import '@shopify/ui-extensions/preact';
import {render} from 'preact';

const HANDLING_FEE_PRODUCT_TYPE = 'handlingfee';

export default async () => {
  render(<Extension />, document.body);
};

function Extension() {
  const line = shopify.target.value;
  const settings = shopify.settings.value || {};
  const variantId = variantGidFromSetting(settings.productId);
  const infoMessage = String(settings.infoMessage || '').trim();

  if (!infoMessage || !line || !isHandlingFeeLine(line, variantId)) {
    return null;
  }

  const popoverId = `handling-fee-info-${String(line.id).replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <s-stack direction="inline" alignItems="center">
      <s-clickable
        commandFor={popoverId}
        command="--toggle"
        accessibilityLabel="Handling fee information"
      >
        <s-icon type="info" size="small" tone="neutral" />
      </s-clickable>
      <s-popover id={popoverId} inlineSize="280px">
        <s-stack padding="base">
          <s-text>{infoMessage}</s-text>
        </s-stack>
      </s-popover>
    </s-stack>
  );
}

function variantGidFromSetting(productId) {
  if (productId == null) return null;

  const numericId = String(productId).trim();
  if (!/^\d+$/.test(numericId)) return null;

  return `gid://shopify/ProductVariant/${numericId}`;
}

function isHandlingFeeLine(line, variantId) {
  const productType = line.merchandise?.product?.productType || '';
  if (productType.toLowerCase() === HANDLING_FEE_PRODUCT_TYPE) return true;
  return Boolean(variantId) && line.merchandise?.id === variantId;
}
