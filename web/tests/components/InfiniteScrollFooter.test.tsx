import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import InfiniteScrollFooter from '@/components/ui/InfiniteScrollFooter';
import { observedCount, scrollToEnd } from '../mocks/intersection';
import { renderWithLocale as render } from '../utils/render';

const base = {
  itemCount: 20,
  pageCount: 1,
  hasNextPage: true,
  isFetchingNextPage: false,
  isError: false,
};

describe('InfiniteScrollFooter', () => {
  it('asks for more when the end of the list comes into view', () => {
    const onLoadMore = vi.fn();
    render(<InfiniteScrollFooter {...base} onLoadMore={onLoadMore} />);

    expect(onLoadMore).not.toHaveBeenCalled();
    act(() => scrollToEnd());

    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it('watches the end again after more items arrive', () => {
    const onLoadMore = vi.fn();
    const { rerender } = render(<InfiniteScrollFooter {...base} onLoadMore={onLoadMore} />);
    act(() => scrollToEnd());

    rerender(<InfiniteScrollFooter {...base} itemCount={40} pageCount={2} onLoadMore={onLoadMore} />);
    act(() => scrollToEnd());

    expect(onLoadMore).toHaveBeenCalledTimes(2);
    expect(observedCount()).toBe(1);
  });

  it('does not watch while a page is loading, after a failure, or when nothing is left', () => {
    const onLoadMore = vi.fn();

    const loading = render(
      <InfiniteScrollFooter {...base} isFetchingNextPage onLoadMore={onLoadMore} />,
    );
    expect(observedCount()).toBe(0);
    loading.unmount();

    const failed = render(<InfiniteScrollFooter {...base} isError onLoadMore={onLoadMore} />);
    expect(observedCount()).toBe(0);
    failed.unmount();

    render(<InfiniteScrollFooter {...base} hasNextPage={false} onLoadMore={onLoadMore} />);
    expect(observedCount()).toBe(0);
    act(() => scrollToEnd());
    expect(onLoadMore).not.toHaveBeenCalled();
  });

  it('shows that more is being loaded', () => {
    render(<InfiniteScrollFooter {...base} isFetchingNextPage onLoadMore={vi.fn()} />);

    expect(screen.getByRole('status')).toHaveTextContent('Loading more…');
  });

  it('offers a retry after a failure', async () => {
    const user = userEvent.setup();
    const onLoadMore = vi.fn();
    render(<InfiniteScrollFooter {...base} isError onLoadMore={onLoadMore} />);

    expect(screen.getByRole('alert')).toHaveTextContent('Could not load more.');
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it('keeps a button for people who cannot scroll', async () => {
    const user = userEvent.setup();
    const onLoadMore = vi.fn();
    render(<InfiniteScrollFooter {...base} onLoadMore={onLoadMore} />);

    await user.click(screen.getByRole('button', { name: 'Load more' }));

    expect(onLoadMore).toHaveBeenCalledTimes(1);
  });

  it('says the end was reached only after more than one page', () => {
    const { rerender } = render(
      <InfiniteScrollFooter {...base} hasNextPage={false} onLoadMore={vi.fn()} />,
    );
    expect(screen.queryByText("You've reached the end")).not.toBeInTheDocument();

    rerender(
      <InfiniteScrollFooter {...base} hasNextPage={false} pageCount={2} onLoadMore={vi.fn()} />,
    );
    expect(screen.getByText("You've reached the end")).toBeInTheDocument();
  });
});
