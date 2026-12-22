import { test, expect, vi, afterEach } from 'vitest';
import { endpoint, startWhip } from './whip.js';

const url = 'http://127.0.0.1:8889/kepyur/whip';
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

test('only loopback may use plain HTTP and no embedded credentials are accepted', () => {
  expect(endpoint(url).href).toBe(url);
  expect(endpoint('https://example.org/live').pathname).toBe('/live');
  for (const bad of ['http://example.org', 'file:///video', 'https://user@host', 'http://localhost.example.org'])
    expect(() => endpoint(bad)).toThrow();
});

function setup(location = '/sessions/1', reconnect = true) {
  vi.useFakeTimers();
  const peers = [];
  vi.stubGlobal('MediaStream', class {});
  vi.stubGlobal('RTCRtpSender', { getCapabilities: () => ({ codecs: [
    { mimeType: 'video/VP8' }, { mimeType: 'video/H264' }, { mimeType: 'video/AV1' },
  ] }) });
  vi.stubGlobal('RTCPeerConnection', class {
    constructor(config) {
      this.config = config;
      this.iceGatheringState = 'gathering';
      peers.push(this);
    }
    addTransceiver(_, options) {
      this.direction = options.direction;
      return { setCodecPreferences: codecs => this.codecs = codecs };
    }
    createOffer() { return { sdp: 'offer' }; }
    setLocalDescription(desc) { this.localDescription = desc; }
    setRemoteDescription(desc) {
      this.answer = desc;
      this.connectionState = 'connected';
      this.onconnectionstatechange();
    }
    close() { this.closed = true; }
  });
  const request = vi.fn(async () => new Response('answer', { status: 201, headers: { Location: location } }));
  vi.stubGlobal('fetch', request);
  const statuses = [];
  const stop = startWhip({ track: {}, url, token: 'test', reconnect, onStatus: s => statuses.push(s) });
  async function complete() {
    await vi.advanceTimersByTimeAsync(0);
    const pc = peers.at(-1);
    pc.localDescription.sdp += ' with candidates';
    pc.iceGatheringState = 'complete';
    pc.onicegatheringstatechange();
    await vi.advanceTimersByTimeAsync(0);
  }
  return { stop, peers, statuses, request, complete };
}

test('WHIP posts a complete offer, authorizes and tears down its session', async () => {
  const { stop, peers, request, complete, statuses } = setup();
  await vi.advanceTimersByTimeAsync(0);
  expect(request).not.toHaveBeenCalled();
  await complete();
  const pc = peers[0];
  expect(pc.config.iceServers).toEqual([]);
  expect(pc.direction).toBe('sendonly');
  expect(pc.codecs.map(c => c.mimeType)).toEqual(['video/VP8', 'video/H264']);
  expect(request.mock.calls[0][1]).toMatchObject({
    method: 'POST', redirect: 'error', body: 'offer with candidates',
    headers: { Authorization: 'Bearer test', 'Content-Type': 'application/sdp' },
  });
  expect(pc.answer).toEqual({ type: 'answer', sdp: 'answer' });
  expect(statuses).toEqual(['connecting', 'connected']);
  stop();
  expect(pc.closed).toBe(true);
  expect(request.mock.calls[1][0].href).toBe('http://127.0.0.1:8889/sessions/1');
  expect(request.mock.calls[1][1]).toMatchObject({ method: 'DELETE', headers: { Authorization: 'Bearer test' } });
});

test('never forwards bearer to cross-origin session or retries when disabled', async () => {
  const { complete, statuses, request } = setup('https://example.org/session', false);
  await complete();
  await vi.advanceTimersByTimeAsync(20000);
  expect(request).toHaveBeenCalledTimes(1);
  expect(statuses.at(-1)).toBe('failed');
});

test('retries failed peer, cancels in-flight negotiation on stop', async () => {
  const { complete, stop, peers, statuses } = setup();
  await complete();
  peers[0].connectionState = 'failed';
  peers[0].onconnectionstatechange();
  expect(statuses.at(-1)).toBe('retrying');
  await vi.advanceTimersByTimeAsync(1000);
  expect(peers).toHaveLength(2);
  stop();
  await vi.advanceTimersByTimeAsync(30000);
  expect(peers[1].closed).toBe(true);
  expect(peers).toHaveLength(2);
});
