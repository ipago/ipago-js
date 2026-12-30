import { renderForm } from "./form.js";
import { mountPayment } from "./payment.js";
import type { MountOptions } from "./types.js";

export function mount(options: MountOptions): { unmount: () => void } {
  // onComplete is reserved for the no-redirect completion mode. The primary completion
  // path is the session return_url set server-side. It is kept in MountOptions so the
  // type contract is stable; this slice does not call it.
  void options.onComplete;

  let el: HTMLElement;

  if (typeof options.element === "string") {
    const found = document.querySelector(options.element);
    if (!(found instanceof HTMLElement)) {
      throw new Error("iPago Checkout: element not found: " + options.element);
    }
    el = found;
  } else {
    el = options.element;
  }

  let form: { destroy: () => void } | undefined;
  let payment: { unmount: () => void } | undefined;
  let submitting = false;
  let unmounted = false;

  form = renderForm(el, options.fields, async (values) => {
    if (submitting || unmounted) return;
    submitting = true;
    try {
      const session = await options.createSession(values);
      if (unmounted) return;
      if (!session || !session.clientSecret) {
        throw new Error("createSession did not return a clientSecret");
      }
      const newPayment = await mountPayment({
        publishableKey: options.publishableKey,
        clientSecret: session.clientSecret,
        element: el,
      });
      if (unmounted) {
        newPayment.unmount();
        return;
      }
      form?.destroy();
      form = undefined;
      payment = newPayment;
    } catch (err) {
      submitting = false;
      if (unmounted) return;
      const error = err instanceof Error ? err : new Error(String(err));
      if (options.onError) options.onError(error);
      else console.error("[iPago Checkout] Unhandled error:", error);
    }
  });

  return {
    unmount() {
      unmounted = true;
      form?.destroy();
      form = undefined;
      payment?.unmount();
      payment = undefined;
    },
  };
}
