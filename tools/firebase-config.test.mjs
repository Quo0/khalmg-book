import assert from 'node:assert/strict';
import test from 'node:test';
import { cloudConfig } from './firebase-config.mjs';

const web = {
  apiKey: 'example',
  projectId: 'example-project',
  authDomain: 'example-project.firebaseapp.com',
  storageBucket: 'example-project.firebasestorage.app',
  appId: '1:123:web:abc',
};

test('only web SDK fields are copied into the browser config', () => {
  const input = { ...web, emulators: true, extra: 'internal' };
  assert.deepEqual(cloudConfig(input, web.projectId), { firebase: web });
});

test('rejects credentials, incomplete SDK data and invalid bucket names', () => {
  for (const bad of [
    { type: 'service_account', private_key: 'secret' },
    { ...web, private_key: 'secret' },
    { ...web, appId: ' ' },
    { ...web, storageBucket: 'gs://bucket' },
    { ...web, apiKey: null },
    { firebase: web },
  ]) {
    assert.throws(() => cloudConfig(bad));
  }
});

test('Hosting cannot silently target a different Firebase project', () => {
  assert.throws(() => cloudConfig(web, 'other-project'), /GCLOUD_PROJECT/);
});
