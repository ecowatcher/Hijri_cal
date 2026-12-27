// APK update check helpers (core.js). Run: node --test tests/
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./helpers');

const { get } = load({ coreOnly: true });
const parseReleaseBuild = get('parseReleaseBuild'), pickApkAsset = get('pickApkAsset');

test('release tag → build number', () => {
  assert.equal(parseReleaseBuild('v5.0.123'), 123);
  assert.equal(parseReleaseBuild('v4.15.7'), 7);
  assert.equal(parseReleaseBuild('v5.0'), 0);            // no build part: never newer than an installed build
  assert.equal(parseReleaseBuild('5.0.123'), null);
  assert.equal(parseReleaseBuild('v123'), null);
  assert.equal(parseReleaseBuild(undefined), null);
});

test('only an .apk from this repo’s release downloads is accepted', () => {
  const good = 'https://github.com/ecowatcher/Taqweemi/releases/download/v5.0.123/taqweemi.apk';
  assert.equal(pickApkAsset([{ name: 'notes.txt', browser_download_url: good.replace('.apk', '.txt') }, { name: 'taqweemi.apk', browser_download_url: good }]), good);
  assert.equal(pickApkAsset([]), null);                                                                     // release without an APK
  assert.equal(pickApkAsset(undefined), null);
  assert.equal(pickApkAsset([{ name: 'x.apk', browser_download_url: 'https://evil.example/taqweemi.apk' }]), null);
  assert.equal(pickApkAsset([{ name: 'x.apk', browser_download_url: 'https://github.com/someone/Taqweemi/releases/download/v1/x.apk' }]), null);
  assert.equal(pickApkAsset([{ name: 'x.apk', browser_download_url: 'http://github.com/ecowatcher/Taqweemi/releases/download/v1/x.apk' }]), null);
  assert.equal(pickApkAsset([{ name: 'x.apk', browser_download_url: 'https://github.com/ecowatcher/Taqweemi/releases/download/v1/a/b.apk' }]), null);
});
