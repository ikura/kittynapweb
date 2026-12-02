importScripts('./rules.js', './bots.js');
self.onmessage = event => {
  const { id, ctx, stage, payload } = event.data;
  try {
    self.postMessage({ id, result: self.KittyNapBot.decision(ctx, stage, payload) });
  } catch (error) {
    self.postMessage({ id, error: String(error?.stack || error) });
  }
};
