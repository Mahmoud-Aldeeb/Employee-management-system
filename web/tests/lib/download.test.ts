import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveBlob } from '@/lib/download';

describe('saveBlob', () => {
  const createObjectURL = vi.fn(() => 'blob:file');
  const revokeObjectURL = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    createObjectURL.mockClear();
    revokeObjectURL.mockClear();
    Object.assign(URL, { createObjectURL, revokeObjectURL });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('downloads under the given name', () => {
    const click = vi.fn();
    const original = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = click;

    saveBlob(new Blob(['%PDF-']), 'payslip-sara-ali-11-2026.pdf');

    expect(click).toHaveBeenCalledTimes(1);
    const link = document.querySelector('a');
    expect(link).toBeNull();
    expect(createObjectURL).toHaveBeenCalledTimes(1);

    HTMLAnchorElement.prototype.click = original;
  });

  it('keeps the object URL alive so the download can finish', () => {
    saveBlob(new Blob(['%PDF-']), 'payslip.pdf');

    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.advanceTimersByTime(59_000);
    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.advanceTimersByTime(2_000);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:file');
  });
});
