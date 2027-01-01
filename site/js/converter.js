// Runs conversions one at a time in a worker. Only the latest request matters: anything asked for
// while one is running replaces what was waiting.
export const createConverter = (onPattern) => {
  let worker = null;
  let photo = null;
  let running = null;
  let waiting = null;
  let idle = [];

  const finish = (pattern) => {
    const done = running;
    running = null;
    onPattern(pattern, done);
    if (waiting) start();
    else idle.splice(0).forEach((resolve) => resolve());
  };

  const start = () => {
    running = waiting;
    waiting = null;
    if (worker) worker.postMessage({ settings: running.settings });
    else import('./convert.js').then(({ convert }) => finish(convert(photo, running.settings)));
  };

  try {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => finish(data);
    worker.onerror = () => {
      // no module workers here, so convert on the page instead
      worker = null;
      if (running) {
        waiting ??= running;
        start();
      }
    };
  } catch {
    worker = null;
  }

  return {
    setPhoto(next) {
      photo = next;
      worker?.postMessage({ photo });
    },
    /** `request` is {settings, ...anything}; it comes back with the finished pattern. */
    request(next) {
      waiting = next;
      if (!running) start();
    },
    settled: () => (running || waiting ? new Promise((resolve) => idle.push(resolve)) : Promise.resolve()),
  };
};
