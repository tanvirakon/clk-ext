/*
 * Dev-only mock of the chrome.* APIs the popup uses, so pages/popup.html can be
 * opened in a normal browser tab (over HTTP) without the extension host.
 * Does nothing when running as a real extension.
 */
if (typeof window.chrome === "undefined" || !window.chrome.storage) {
  window.chrome = window.chrome || {};
  const mockStore = {};
  const listeners = [];

  const toKeyArray = (keys) =>
    Array.isArray(keys)
      ? keys
      : typeof keys === "string"
        ? [keys]
        : Object.keys(keys || mockStore);

  const notify = (changes) => {
    if (Object.keys(changes).length) listeners.forEach((fn) => fn(changes, "local"));
  };

  window.chrome.storage = {
    local: {
      get: async (keys) => {
        const res = {};
        toKeyArray(keys).forEach((k) => {
          if (k in mockStore) res[k] = mockStore[k];
        });
        return res;
      },
      set: async (obj) => {
        const changes = {};
        for (const [k, v] of Object.entries(obj)) {
          changes[k] = { oldValue: mockStore[k], newValue: v };
          mockStore[k] = v;
        }
        notify(changes);
      },
      remove: async (keys) => {
        const changes = {};
        toKeyArray(keys).forEach((k) => {
          if (k in mockStore) {
            changes[k] = { oldValue: mockStore[k] };
            delete mockStore[k];
          }
        });
        notify(changes);
      },
    },
    onChanged: { addListener: (fn) => listeners.push(fn) },
  };

  window.chrome.windows = window.chrome.windows || {
    create: async () => ({}),
    update: async () => {
      throw new Error("mock: no window");
    },
    remove: async () => {},
  };
}
