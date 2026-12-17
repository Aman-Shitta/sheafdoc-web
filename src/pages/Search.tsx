import { Button } from '@astryxdesign/core/Button';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useRef, useState } from 'react';
import { go } from '../App';
import { postJSON } from '../api';
import { useNotify } from '../ui';

type Hit = { document_id: string; document: string; index: number; type: string; section: string[]; text: string; pages: number[] };
type Found = { mode: 'hybrid' | 'keyword'; indexing: number; results: Hit[] };

/** Search box for one knowledge base. A result opens its chunk, highlighted on the page. */
export function Search({ kb }: { kb: string }) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<Found>();
  const [busy, setBusy] = useState(false);
  const run = useRef(0); // ignores replies to a query that has been replaced
  const notify = useNotify();

  const search = async () => {
    if (!query.trim()) return;
    const mine = ++run.current;
    setBusy(true);
    try {
      const r = await postJSON<Found>(`/api/v1/kbs/${kb}/search`, { query });
      if (mine === run.current) setFound(r);
    } catch (e) {
      if (mine === run.current) notify.fail(e);
    } finally {
      if (mine === run.current) setBusy(false);
    }
  };

  return (
    <VStack gap={3}>
      <form onSubmit={(e) => { e.preventDefault(); search(); }}>
        <HStack gap={2} vAlign="center">
          <TextInput label="Search these documents" isLabelHidden placeholder="Search these documents, e.g. how many sick days do I get?" startIcon="search" width={520} value={query}
            onChange={(v) => { setQuery(v); if (!v) { run.current++; setFound(undefined); setBusy(false); } }} hasClear />
          <Button label="Search" isDisabled={!query.trim()} isLoading={busy} onClick={search} />
        </HStack>
      </form>
      {found && (
        <VStack gap={2}>
          <Text type="supporting" color="secondary">
            {[found.results.length ? `${found.results.length} ${found.results.length === 1 ? 'result' : 'results'}` : 'Nothing found',
              found.mode === 'hybrid' ? 'matched by meaning and keywords' : 'matched by keywords only',
              found.indexing ? `${found.indexing} still indexing` : ''].filter(Boolean).join(' · ')}
          </Text>
          {found.results.map((h) => (
            <button key={`${h.document_id}/${h.index}`} type="button" onClick={() => go(`kb/${kb}/${h.document_id}/${h.index}`)}
              style={{ all: 'unset', boxSizing: 'border-box', cursor: 'pointer', display: 'block', padding: 'var(--spacing-3)', borderRadius: 'var(--radius-2)', maxWidth: 900,
                border: '1px solid color-mix(in srgb, currentColor 15%, transparent)' }}>
              <VStack gap={1.5}>
                <Text type="supporting" color="secondary">{[h.document, ...h.pages.map((p) => `page ${p + 1}`)].join(' · ')}</Text>
                {h.section.length > 0 && <Text type="label">{h.section.join('  ›  ')}</Text>}
                <pre style={{ margin: 0, maxHeight: 130, overflow: 'hidden', whiteSpace: h.type === 'table' ? 'pre' : 'pre-wrap', fontSize: 12.5, lineHeight: 1.5, fontFamily: h.type === 'table' ? 'ui-monospace, monospace' : 'inherit' }}>{h.text}</pre>
              </VStack>
            </button>
          ))}
        </VStack>
      )}
    </VStack>
  );
}
