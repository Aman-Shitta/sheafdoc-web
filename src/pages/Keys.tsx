import { del, get, postJSON, type Key } from '../api';
import { KeyTable } from '../KeyTable';
import { Page } from '../ui';

export function Keys() {
  return (
    <Page title="API keys" subtitle="Use one key per application so you can revoke them separately. Never put a key in browser or mobile code.">
      <KeyTable list={() => get<{ keys: Key[] }>('/api/v1/keys')} create={(name) => postJSON('/api/v1/keys', { name })} revoke={(id) => del(`/api/v1/keys/${id}`)} />
    </Page>
  );
}
