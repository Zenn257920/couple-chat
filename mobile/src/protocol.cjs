const SESSION = /(?:^|,\s*)((?:__Secure-|__Host-)?better-auth\.session_token)=([^;,\s]*)/i;

function parseSessionCookie(header) {
  // Native networking returns multiple Set-Cookie headers as one value;
  // match only the exact Better Auth session cookie, never cache data.
  const match = header?.match(SESSION);
  if (!match) return undefined;
  return match[2] ? `${match[1]}=${match[2]}` : null;
}

function apiOrigin(raw) {
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new Error('We Talk server must be an HTTPS origin, with no path or credentials.');
  }
  return url.origin;
}

function roomTitle(room, people, me) {
  if (room.type === 'group') return room.name || 'Group chat';
  const other = room.memberIds?.find(id => id !== me);
  return (other && people.find(person => person.id === other)?.name) || 'Direct message';
}

function quote(message) {
  return message.kind === 'photo' ? 'Photo' : message.kind === 'voice' ? 'Voice message' : message.body;
}

function buildRequest(origin, path, method = 'GET', body, cookie) {
  if (!/^\/api\/[a-z/.-]+(?:\?.*)?$/i.test(path)) throw new Error('Invalid API endpoint.');
  return {
    url: origin + path,
    options: {
      method,
      headers: {
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json', Origin: origin } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
      },
      credentials: 'omit',
      redirect: 'error',
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    },
  };
}

module.exports = { parseSessionCookie, apiOrigin, roomTitle, quote, buildRequest };
