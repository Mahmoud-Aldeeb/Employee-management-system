type Callback = (entries: IntersectionObserverEntry[]) => void;

interface Watcher {
  callback: Callback;
  targets: Set<Element>;
}

const watchers = new Set<Watcher>();

class FakeIntersectionObserver {
  private readonly watcher: Watcher;

  constructor(callback: Callback) {
    this.watcher = { callback, targets: new Set() };
    watchers.add(this.watcher);
  }

  observe(target: Element) {
    this.watcher.targets.add(target);
  }

  unobserve(target: Element) {
    this.watcher.targets.delete(target);
  }

  disconnect() {
    watchers.delete(this.watcher);
  }

  takeRecords() {
    return [];
  }
}

export function installIntersectionObserver() {
  Object.defineProperty(window, 'IntersectionObserver', {
    writable: true,
    configurable: true,
    value: FakeIntersectionObserver,
  });
}

export function scrollToEnd() {
  for (const { callback, targets } of [...watchers]) {
    const entries = [...targets].map(
      (target) => ({ isIntersecting: true, target }) as IntersectionObserverEntry,
    );
    if (entries.length > 0) callback(entries);
  }
}

export function observedCount() {
  return [...watchers].reduce((sum, watcher) => sum + watcher.targets.size, 0);
}

export function resetIntersectionObservers() {
  watchers.clear();
}
