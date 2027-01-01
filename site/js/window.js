/** Opens and closes one pop-up window. A press on the dimmed page behind it also closes it. */
export const setUpWindow = (dialog, { open, close, onOpen }) => {
  for (const button of open) {
    button.addEventListener('click', () => {
      onOpen?.();
      dialog.showModal();
    });
  }
  close.addEventListener('click', () => dialog.close());
  // the window's contents fill it, so only a press outside lands on the dialog itself
  dialog.addEventListener('click', (e) => e.target === dialog && dialog.close());
};
