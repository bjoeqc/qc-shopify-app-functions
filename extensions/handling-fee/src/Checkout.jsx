import '@shopify/ui-extensions/preact';
import {render} from 'preact';
import {useEffect, useRef} from 'preact/hooks';
import {planHandlingFeeChange, variantGidFromSetting} from './handlingFee.js';

const MAX_CART_CHANGES = 5;

export default async () => {
  render(<Extension />, document.body);
};

function Extension() {
  const lines = shopify.lines.value;
  const subtotalAmount = shopify.cost.subtotalAmount.value;
  const productId = shopify.settings.value?.productId;
  const instructions = shopify.instructions.value;
  const variantId = variantGidFromSetting(productId);
  const syncState = useRef({inFlight: false, rerun: false});

  useEffect(() => {
    if (!variantId) return undefined;

    const state = syncState.current;

    async function syncCart() {
      if (state.inFlight) {
        state.rerun = true;
        return;
      }

      state.inFlight = true;
      try {
        do {
          state.rerun = false;

          for (let step = 0; step < MAX_CART_CHANGES; step += 1) {
            const change = planHandlingFeeChange({
              lines: shopify.lines.value,
              subtotalAmount: shopify.cost.subtotalAmount.value,
              variantId,
              instructions: shopify.instructions.value,
            });

            if (!change) break;

            const result = await shopify.applyCartLinesChange(change);
            if (result.type === 'error') {
              console.error('Handling fee cart change failed:', result.message);
              return;
            }
          }
        } while (state.rerun);
      } catch (error) {
        console.error('Handling fee cart change failed:', error);
      } finally {
        state.inFlight = false;
      }
    }

    syncCart();
    return undefined;
  }, [lines, subtotalAmount, variantId, instructions]);

  return null;
}
