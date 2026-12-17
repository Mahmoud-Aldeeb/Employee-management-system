import axios from 'axios';
import { describe, expect, it } from 'vitest';
import { api } from '@/lib/api';

describe('The handlers every component test starts with', () => {
  it('answers the session request instead of letting it out of the mock', async () => {
    const thrown = await api.get('/auth/session').catch((error: unknown) => error);

    expect(axios.isAxiosError(thrown)).toBe(true);
    expect(axios.isAxiosError(thrown) ? thrown.response?.status : null).toBe(401);
  });
});
