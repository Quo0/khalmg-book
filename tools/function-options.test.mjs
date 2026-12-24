import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import test from 'node:test';
import deployment from '../functions/region.json' with { type: 'json' };

// Inspect the SDK's deployment manifest locally. No user or project credentials are needed.
process.env.GCLOUD_PROJECT = 'demo-khalmg';
process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: process.env.GCLOUD_PROJECT });
const handlers = createRequire(import.meta.url)('../functions/index.cjs');

test('functions use the project runtime identity and pilot scaling limits', () => {
  assert(handlers.registerProfile);
  assert(handlers.writtenWork);
  assert(handlers.cleanCardReviews);
  for (const [name, handler] of Object.entries(handlers)) {
    const config = handler.__endpoint;
    if (name === 'cleanCardReviews') {
      assert.equal(config.scheduleTrigger.schedule, 'every 24 hours');
      assert(!config.callableTrigger);
      assert.deepEqual(config.region, ['europe-west1'], name);
    } else {
      assert(config.callableTrigger, name);
      assert.deepEqual(config.region, [deployment.region], name);
    }
    assert.equal(
      config.serviceAccountEmail,
      'khalmg-runtime@demo-khalmg.iam.gserviceaccount.com',
      name,
    );
    assert.equal(config.minInstances, 0, name);
    assert.equal(config.maxInstances, 1, name);
    assert.equal(config.concurrency, 10, name);
    assert.equal(config.timeoutSeconds, 30, name);
  }
});
