/** Native dialog focus, Back order, and return to the opener for the app's overlays. */
import { router } from '$lib/core/router.svelte';

type Options = { initial?: string; back?: () => boolean };

export function activateModal(node: HTMLDialogElement, opts: Options = {}) {
  const opener = document.activeElement;
  const seq = router.seq;
  node.showModal(); // The browser keeps keyboard and accessibility focus in the topmost dialog.
  node.querySelector<HTMLElement>(opts.initial ?? '[data-modal-focus]')?.focus({ preventScroll: true });
  const unguard = opts.back ? router.addBackGuard(opts.back) : undefined;
  return {
    destroy() {
      unguard?.();
      node.close();
      if (router.seq === seq && opener instanceof HTMLElement && opener.isConnected && document.activeElement === document.body) {
        opener.focus({ preventScroll: true });
      }
    },
  };
}

/** A native dialog dispatches backdrop events to the dialog itself. Don't dismiss for clicks inside. */
export function onBackdrop(e: PointerEvent, dismiss: () => void): void {
  if (e.target !== e.currentTarget || !(e.currentTarget instanceof HTMLDialogElement)) return;
  const { top, right, bottom, left } = e.currentTarget.getBoundingClientRect();
  if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) dismiss();
}
