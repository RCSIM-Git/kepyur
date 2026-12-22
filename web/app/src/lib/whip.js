// Video-only WHIP publisher. Wait for all candidates before POST; no trickle or external ICE services.
export function endpoint(value) {
  const u = new URL(value);
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname);
  if (u.username || u.password || u.hash || !(u.protocol === 'https:' || (local && u.protocol === 'http:')))
    throw new Error('Invalid WHIP endpoint');
  return u;
}

function gather(pc, signal) {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    pc.onicegatheringstatechange = () => {
      if (pc.iceGatheringState === 'complete') resolve();
    };
  });
}

export function startWhip({ track, canvas, url, token = '', reconnect = true, onStatus = () => {} }) {
  const target = endpoint(url);
  const headers = token ? { Authorization: 'Bearer ' + token } : {};
  const request = { credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' };
  const source = track ?? canvas.captureStream().getVideoTracks()[0];
  source.contentHint = 'motion';
  let stopped = false, close, retry, delay = 1000;

  async function connect() {
    const controller = new AbortController();
    const { signal } = controller;
    let resource, pc, disconnectTimer;
    const timeout = setTimeout(fail, 15000);
    close = () => {
      if (signal.aborted) return;
      controller.abort();
      clearTimeout(timeout);
      clearTimeout(disconnectTimer);
      pc?.close();
      if (resource) fetch(resource, { ...request, method: 'DELETE', headers,
        keepalive: true, signal: AbortSignal.timeout(3000) }).catch(() => {});
    };
    function fail() {
      if (signal.aborted || stopped) return;
      close();
      onStatus(reconnect ? 'retrying' : 'failed');
      if (reconnect) {
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 8000);
      }
    }
    try {
      onStatus('connecting');
      pc = new RTCPeerConnection({ iceServers: [], bundlePolicy: 'max-bundle' });
      pc.onconnectionstatechange = () => {
        if (signal.aborted) return;
        clearTimeout(disconnectTimer);
        if (pc.connectionState === 'connected') {
          clearTimeout(timeout);
          delay = 1000;
          onStatus('connected');
        } else if (pc.connectionState === 'disconnected') {
          onStatus('disconnected');
          disconnectTimer = setTimeout(fail, 2000);
        } else if (['failed', 'closed'].includes(pc.connectionState)) fail();
      };
      const tx = pc.addTransceiver(source, { direction: 'sendonly', streams: [new MediaStream([source])] });
      const codecs = RTCRtpSender.getCapabilities('video').codecs.filter(c => /^video\/(H264|VP8)$/i.test(c.mimeType));
      tx.setCodecPreferences(codecs);
      await pc.setLocalDescription(await pc.createOffer());
      await gather(pc, signal);
      const response = await fetch(target, {
        ...request, method: 'POST', signal, body: pc.localDescription.sdp,
        headers: { ...headers, 'Content-Type': 'application/sdp' },
      });
      const location = response.headers.get('Location');
      if (response.status !== 201 || !location) return fail();
      const session = new URL(location, target);
      if (session.origin !== target.origin) return fail();
      resource = session;
      await pc.setRemoteDescription({ type: 'answer', sdp: await response.text() });
    } catch { fail(); }
  }
  connect();
  return () => {
    stopped = true;
    clearTimeout(retry);
    close();
    if (!track) source.stop();
  };
}
