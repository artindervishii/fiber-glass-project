// React Native's HTTP client (the OkHttp instance behind fetch and expo/fetch) is built without a
// connect timeout. A request to a host that never answers the TCP handshake (a backend that is down
// behind a firewall, the emulator's 10.0.2.2 with nothing listening) then waits for the whole request
// timeout in src/api/client.ts before it fails. This gives the client a connect timeout only: reading
// the response stays governed by the request timeout in JavaScript.
const { withMainApplication } = require('expo/config-plugins');

const MARKER = 'plugins/withConnectTimeout.js';
const IMPORTS = [
  'import com.facebook.react.modules.network.OkHttpClientProvider',
  'import java.util.concurrent.TimeUnit',
];

/** Adds the OkHttp client factory to the generated MainApplication.kt. Idempotent. */
function addConnectTimeout(contents, connectTimeoutMs) {
  if (contents.includes(MARKER)) return contents;
  const onCreate = /override fun onCreate\(\) \{\n(\s*)super\.onCreate\(\)\n/;
  const match = contents.match(onCreate);
  if (!match || !contents.includes('\nimport ')) {
    throw new Error(`${MARKER}: MainApplication.kt has no onCreate() calling super.onCreate()`);
  }
  const indent = match[1];
  // Set before React Native starts, so its networking module builds its client from this factory.
  const factory = [
    `${indent}// Connect timeout for React Native's HTTP client (${MARKER}).`,
    `${indent}OkHttpClientProvider.setOkHttpClientFactory {`,
    `${indent}  OkHttpClientProvider.createClientBuilder(this)`,
    `${indent}    .connectTimeout(${connectTimeoutMs}L, TimeUnit.MILLISECONDS)`,
    `${indent}    .build()`,
    `${indent}}`,
  ].join('\n');
  const imports = IMPORTS.filter((line) => !contents.includes(line))
    .map((line) => `${line}\n`)
    .join('');
  return contents
    .replace(onCreate, (block) => `${block}${factory}\n`)
    .replace(/\nimport /, () => `\n${imports}import `);
}

function withConnectTimeout(config, { connectTimeoutMs } = {}) {
  if (!Number.isInteger(connectTimeoutMs) || connectTimeoutMs <= 0) {
    throw new Error(`${MARKER}: connectTimeoutMs must be a positive whole number of milliseconds`);
  }
  return withMainApplication(config, (modConfig) => {
    if (modConfig.modResults.language !== 'kt') {
      throw new Error(`${MARKER}: expected a Kotlin MainApplication`);
    }
    modConfig.modResults.contents = addConnectTimeout(modConfig.modResults.contents, connectTimeoutMs);
    return modConfig;
  });
}

module.exports = withConnectTimeout;
module.exports.addConnectTimeout = addConnectTimeout;
