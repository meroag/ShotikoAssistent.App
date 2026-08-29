/**
 * Jest setup: replace the native modules the storage layer depends on.
 *
 * AsyncStorage is mocked by hand rather than with the mock its package ships,
 * which is published as ESM and would need a transform exception.
 */
jest.mock('@react-native-async-storage/async-storage', () => {
  let store = new Map();
  return {
    __esModule: true,
    default: {
      getItem: async key => (store.has(key) ? store.get(key) : null),
      setItem: async (key, value) => {
        store.set(key, String(value));
      },
      removeItem: async key => {
        store.delete(key);
      },
      getMany: async keys =>
        Object.fromEntries(
          keys.map(key => [key, store.has(key) ? store.get(key) : null]),
        ),
      setMany: async entries => {
        for (const [key, value] of Object.entries(entries)) {
          store.set(key, String(value));
        }
      },
      removeMany: async keys => {
        for (const key of keys) {
          store.delete(key);
        }
      },
      getAllKeys: async () => [...store.keys()],
      clear: async () => {
        store = new Map();
      },
    },
  };
});

jest.mock('react-native-keychain', () => ({
  setGenericPassword: jest.fn().mockResolvedValue(true),
  getGenericPassword: jest.fn().mockResolvedValue(false),
  resetGenericPassword: jest.fn().mockResolvedValue(true),
}));
