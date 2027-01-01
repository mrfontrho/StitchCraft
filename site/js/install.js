// Install button, Home Screen hint, offline support and the update message.
const standalone = matchMedia('(display-mode: standalone)');
export const isInstalled = () => standalone.matches || navigator.standalone === true;
export const isAppleTouch = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

export const setUpInstall = (button, hint) => {
  let prompt = null;
  hint.hidden = !isAppleTouch() || isInstalled();
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    prompt = e;
    button.hidden = isInstalled();
  });
  button.onclick = () => {
    button.hidden = true;
    prompt?.prompt();
  };
  addEventListener('appinstalled', () => {
    button.hidden = true;
    hint.hidden = true;
  });
};

export const setUpOffline = async (message, button) => {
  if (!('serviceWorker' in navigator)) return;
  let ready = null;
  let accepted = false;
  const offer = (worker) => {
    ready = worker;
    message.hidden = false;
  };
  button.onclick = () => {
    accepted = true;
    button.disabled = true;
    ready.postMessage('use-new-version');
  };
  // reload only after the person asks for the update
  navigator.serviceWorker.addEventListener('controllerchange', () => accepted && location.reload());
  try {
    const registration = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
    if (registration.waiting && navigator.serviceWorker.controller) offer(registration.waiting);
    registration.addEventListener('updatefound', () => {
      const next = registration.installing;
      next.addEventListener('statechange', () => {
        if (next.state === 'installed' && navigator.serviceWorker.controller) offer(next);
      });
    });
    // an installed app can stay open for days, so look again when it comes back into view
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) registration.update().catch(() => {});
    });
  } catch {
    // the app still works online
  }
};
