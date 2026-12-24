import { afterEach, describe, expect, it, vi } from 'vitest';
import { googleLogin, LinkRequiredError } from '../src/lib/auth';

const reply = (body, status) => new Response(JSON.stringify(body), { status });
afterEach(() => vi.unstubAllGlobals());

describe('Google login', () => {
  it('asks for the existing password only when the API requires linking', async () => {
    const user = { id: '1', name: 'A', email: 'a@example.com' };
    const fetch = vi.fn()
      .mockResolvedValueOnce(reply({ code: 'LINK_REQUIRED', message: 'x' }, 409))
      .mockResolvedValueOnce(reply({ message: 'เชื่อมกับ Google อื่น' }, 409))
      .mockResolvedValueOnce(reply(user, 201));
    vi.stubGlobal('fetch', fetch);
    await expect(googleLogin('token')).rejects.toBeInstanceOf(LinkRequiredError);
    await expect(googleLogin('token', 'pw')).rejects.toThrow('เชื่อมกับ Google อื่น');
    await expect(googleLogin('token', 'pw')).resolves.toEqual(user);
    expect(JSON.parse(fetch.mock.calls[2][1].body)).toEqual({ idToken: 'token', password: 'pw' });
  });

  it('does not show unexpected server responses to the user', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html>', { status: 500 })));
    await expect(googleLogin('token')).rejects.toThrow('กรุณาลองใหม่');
  });
});
