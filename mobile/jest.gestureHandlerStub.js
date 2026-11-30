// Gesture Handler 3 installs UI-runtime bindings on import; the web worklets runtime used by jest has none.
module.exports = { installUIRuntimeBindings: () => undefined };
