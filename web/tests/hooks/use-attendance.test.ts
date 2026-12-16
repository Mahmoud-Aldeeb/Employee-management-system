import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';
import { isMissingEmployeeError } from '@/hooks/use-attendance';

function responseError(status: number, body: unknown) {
  return new AxiosError('Request failed', 'ERR_BAD_REQUEST', {
    headers: new AxiosHeaders(),
  }, undefined, {
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: body,
  });
}

describe('isMissingEmployeeError', () => {
  it('recognizes the 404 for an account without an employee record', () => {
    expect(isMissingEmployeeError(responseError(404, { error: 'Employee not found' }))).toBe(true);
  });

  it('leaves other 404s and real failures alone', () => {
    expect(isMissingEmployeeError(responseError(404, { error: 'Not found' }))).toBe(false);
    expect(isMissingEmployeeError(responseError(500, { error: 'Internal server error' }))).toBe(
      false,
    );
    expect(isMissingEmployeeError(new Error('Network Error'))).toBe(false);
  });
});
