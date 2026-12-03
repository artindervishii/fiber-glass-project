/* global describe, it, expect */
const withConnectTimeout = require('../withConnectTimeout');

const { addConnectTimeout } = withConnectTimeout;

// The parts of Expo SDK 58's generated MainApplication.kt the plugin relies on.
const TEMPLATE = `package com.fiberglassaa.app

import android.app.Application
import android.content.res.Configuration

import com.facebook.react.ReactApplication
import expo.modules.ApplicationLifecycleDispatcher

class MainApplication : Application(), ReactApplication {

  override fun onCreate() {
    super.onCreate()
    loadReactNative(this)
    ApplicationLifecycleDispatcher.onApplicationCreate(this)
  }
}
`;

describe('withConnectTimeout', () => {
  it('installs the client factory before React Native starts', () => {
    const result = addConnectTimeout(TEMPLATE, 6000);

    expect(result).toContain('.connectTimeout(6000L, TimeUnit.MILLISECONDS)');
    const factory = result.indexOf('OkHttpClientProvider.setOkHttpClientFactory {');
    expect(factory).toBeGreaterThan(result.indexOf('super.onCreate()'));
    expect(factory).toBeLessThan(result.indexOf('loadReactNative(this)'));
    // Builds on React Native's own builder, so its cookie jar and HTTP cache stay.
    expect(result).toContain('OkHttpClientProvider.createClientBuilder(this)');
  });

  it('adds its imports to the import block', () => {
    const result = addConnectTimeout(TEMPLATE, 6000);
    const imports = result.split('class MainApplication')[0];

    expect(imports).toContain('import com.facebook.react.modules.network.OkHttpClientProvider\n');
    expect(imports).toContain('import java.util.concurrent.TimeUnit\n');
    expect(result.startsWith('package com.fiberglassaa.app\n')).toBe(true);
  });

  it('changes nothing on a second prebuild', () => {
    const once = addConnectTimeout(TEMPLATE, 6000);
    expect(addConnectTimeout(once, 6000)).toBe(once);
  });

  it('fails the prebuild when the template no longer has the expected onCreate', () => {
    const changed = TEMPLATE.replace('super.onCreate()', 'initialize()');
    expect(() => addConnectTimeout(changed, 6000)).toThrow(/onCreate/);
  });

  it('requires a positive whole number of milliseconds', () => {
    expect(() => withConnectTimeout({ name: 'app', slug: 'app' }, {})).toThrow(/connectTimeoutMs/);
    expect(() => withConnectTimeout({ name: 'app', slug: 'app' }, { connectTimeoutMs: 0 })).toThrow();
    expect(() => withConnectTimeout({ name: 'app', slug: 'app' }, { connectTimeoutMs: 2.5 })).toThrow();
    expect(() => withConnectTimeout({ name: 'app', slug: 'app' }, { connectTimeoutMs: 6000 })).not.toThrow();
  });
});
