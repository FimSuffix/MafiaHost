import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assetName, newer, releaseFrom, downloadPackage } from '../server/updates'

test('update requires a newer, stable release and the exact platform archive', () => {
  assert.ok(newer('v0.10.0', '0.9.9'))
  assert.ok(newer('v1.0.0', '0.99.99'))
  for (const value of ['v0.1.5', 'v0.1.4', 'v1.0.0-rc', 'v99.00.1', 'v2.0.0/other'])
    assert.ok(!newer(value, '0.1.5'))
  assert.equal(assetName('win32', 'x64'), 'MafiaHost-win.zip')
  assert.equal(assetName('linux', 'x64'), 'MafiaHost-linux.zip')
  assert.equal(assetName('darwin', 'x64'), 'MafiaHost-macos-x64.zip')
  assert.equal(assetName('darwin', 'arm64'), 'MafiaHost-macos-arm64.zip')
  assert.equal(assetName('linux', 'arm64'), undefined)
  const asset = {
    name: 'MafiaHost-win.zip',
    size: 20,
    digest: 'sha256:' + '7'.repeat(64),
    state: 'uploaded',
    browser_download_url: 'https://example.org/',
  }
  const fixture = {
    tag_name: 'v0.1.6',
    html_url: 'https://github.com/FimSuffix/MafiaHost/releases/tag/v0.1.6',
    assets: [asset],
    draft: false,
    prerelease: false,
  }
  const parse = (data: unknown) => releaseFrom(data, '0.1.5', 'win32', 'x64')
  assert.equal(
    parse(fixture).package?.url,
    'https://github.com/FimSuffix/MafiaHost/releases/download/v0.1.6/MafiaHost-win.zip',
  )
  const named = { ...asset, name: 'MafiaHost-v0.1.6-win.zip' }
  assert.equal(
    parse({ ...fixture, assets: [asset, named] }).package?.url,
    'https://github.com/FimSuffix/MafiaHost/releases/download/v0.1.6/MafiaHost-v0.1.6-win.zip',
  )
  assert.equal(assetName('darwin', 'arm64', 'v0.10.0'), 'MafiaHost-v0.10.0-macos-arm64.zip')
  assert.equal(
    parse({ ...fixture, assets: [{ ...asset, name: 'MafiaHost-v0.1.5-win.zip' }] }).package,
    undefined,
  )
  assert.equal(parse({ ...fixture, assets: [asset, { ...named, digest: null }] }).package, undefined)
  for (const edit of [
    { digest: null },
    { digest: 'sha256:bad' },
    { size: 0 },
    { size: 1e10 },
    { state: 'starter' },
    { name: 'other.zip' },
  ])
    assert.equal(parse({ ...fixture, assets: [{ ...asset, ...edit }] }).package, undefined)
  for (const edit of [{ prerelease: true }, { draft: true }, { tag_name: 'v2.0.0-beta' }])
    assert.throws(() => parse({ ...fixture, ...edit }))
})

test('a renamed owner changes both update links without trusting arbitrary URLs', () => {
  const parse = (html_url: string) =>
    releaseFrom(
      {
        tag_name: 'v2.0.1',
        html_url,
        draft: false,
        prerelease: false,
        assets: [
          {
            name: 'MafiaHost-v2.0.1-macos-arm64.zip',
            digest: 'sha256:' + 'a'.repeat(64),
            state: 'uploaded',
            size: 42,
            browser_download_url: 'https://example.com/untrusted.zip',
          },
        ],
      },
      '2.0.0',
      'darwin',
      'arm64',
    )
  const root = 'https://github.com/new-owner/MafiaHost/releases'
  const url = root + '/tag/v2.0.1'
  assert.equal(parse(url).releaseUrl, url)
  assert.equal(parse(url).package?.url, root + '/download/v2.0.1/MafiaHost-v2.0.1-macos-arm64.zip')
  for (const invalid of [
    url.replace('github.com', 'github.com.example.org'),
    url.replace('https:', 'http:'),
    url.replace('new-owner', 'foo/bar'),
    url.replace('MafiaHost', '..'),
    url.replace('v2.0.1', 'v2.0.2'),
    url + '?other',
    url + '/extra',
  ])
    assert.throws(() => parse(invalid), /release URL/)
})

test('download follows GitHub redirects only and rejects altered or truncated data', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'mafia-update-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const hash = createHash('sha256').update('archive').digest('hex')
  const asset = {
    url: 'https://github.com/FimSuffix/MafiaHost/releases/download/v1.0.0/MafiaHost-linux.zip',
    size: 7,
    hash,
  }
  let progress = 0
  const get = async (str: string, name: string, host = 'release-assets.githubusercontent.com') => {
    const path = join(dir, name)
    await downloadPackage(
      asset,
      path,
      (n) => {
        progress = n
      },
      async (url) => {
        if (String(url) === asset.url)
          return new Response(null, { status: 302, headers: { location: 'https://' + host + '/file' } })
        assert.equal(String(url), 'https://release-assets.githubusercontent.com/file')
        return new Response(str)
      },
    )
    return readFile(path, 'utf8')
  }
  assert.equal(await get('archive', 'ok'), 'archive')
  assert.equal(progress, 100)
  await assert.rejects(get('archiv', 'short'), /digest/)
  await assert.rejects(get('altered', 'wrong'), /digest/)
  await assert.rejects(get('too large', 'big'), /size/)
  await assert.rejects(get('archive', 'other', 'example.com'), /redirect/)
})
