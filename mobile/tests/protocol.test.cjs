const test = require('node:test');
const assert = require('node:assert/strict');
const { parseSessionCookie, apiOrigin, roomTitle, quote, buildRequest } = require('../src/protocol.cjs');

test('Keeps only the signed Better Auth session cookie when response joins header values', () => {
  assert.equal(parseSessionCookie('better-auth.session_data=x; Expires=Wed, 21 Oct 2026 07:28:00 GMT, __Secure-better-auth.session_token=signed%3D; Path=/; HttpOnly'), '__Secure-better-auth.session_token=signed%3D');
  assert.equal(parseSessionCookie('better-auth.session_token=; Max-Age=0'), null);
  assert.equal(parseSessionCookie('better-auth.session_data=not-a-session'), undefined);
});
test('restricts the API client to an HTTPS origin and API paths', () => {
  assert.equal(apiOrigin('https://example.test/'), 'https://example.test');
  for (const s of ['http://example.test', 'https://user@example.test', 'https://example.test/other']) assert.throws(() => apiOrigin(s));
  const req = buildRequest('https://example.test', '/api/messages?roomId=1', 'POST', { body: 'Hi' }, 'better-auth.session_token=signed');
  assert.equal(req.options.headers.Cookie, 'better-auth.session_token=signed');
  assert.equal(req.options.headers.Origin, 'https://example.test');
  assert.equal(req.options.redirect, 'error');
  assert.throws(() => buildRequest('https://example.test', '//other.test'));
});
test('resolves chat names and safe previews for non-text messages', () => {
  assert.equal(roomTitle({ type: 'dm', memberIds: ['me', 'friend'] }, [{ id: 'friend', name: 'Alex' }], 'me'), 'Alex');
  assert.equal(roomTitle({ type: 'group', name: 'Family' }, [], 'me'), 'Family');
  assert.equal(quote({ kind: 'voice', body: 'x' }), 'Voice message');
});
