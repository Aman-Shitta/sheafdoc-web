import { BreadcrumbItem, Breadcrumbs } from '@astryxdesign/core/Breadcrumbs';
import { Button } from '@astryxdesign/core/Button';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Grid } from '@astryxdesign/core/Grid';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { useEffect, useState } from 'react';
import { get, type Block, type PageInfo } from '../api';
import { PageView } from '../ResultView';
import { Page, useNotify } from '../ui';

type Source = { block_id: string; page: number; bbox?: number[] };
type Chunk = { index: number; type: 'text' | 'table'; section: string[]; text: string; pages: number[]; sources: Source[] };
type Loaded = { filename: string; pages: PageInfo[]; chunks: Chunk[] };

/** A document split into chunks, next to the pages they came from. */
export function Chunks({ kb, doc, initial }: { kb: string; doc: string; initial?: number }) {
  const [data, setData] = useState<Loaded>();
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<number>();
  const notify = useNotify();
  useEffect(() => {
    get<Loaded>(`/api/v1/kbs/${kb}/chunks?document_id=${doc}`).then((loaded) => {
      setData(loaded);
      const c = loaded.chunks.find((x) => x.index === initial);
      if (!c) return;
      setSelected(c.index);
      setPage(Math.max(0, loaded.pages.findIndex((p) => p.page === c.pages[0])));
    }).catch(notify.fail);
  }, [kb, doc, initial]);

  const current = data?.pages[page];
  const chunk = data?.chunks.find((c) => c.index === selected);
  const blocks: Block[] = (chunk?.sources ?? []).filter((s) => s.page === current?.page)
    .map((s) => ({ id: s.block_id, page: s.page, block_type: chunk!.type, bbox: s.bbox, html: '', markdown: '' }));
  const choose = (c: Chunk) => {
    setSelected(c.index);
    const i = data!.pages.findIndex((p) => p.page === c.pages[0]);
    if (i >= 0) setPage(i);
  };

  return (
    <Page title={data?.filename ?? 'Chunks'} subtitle="This is what search will index. Click a chunk to see where it came from.">
      <Breadcrumbs variant="supporting">
        <BreadcrumbItem href="#kb">Knowledge bases</BreadcrumbItem>
        <BreadcrumbItem href={`#kb/${kb}`}>Documents</BreadcrumbItem>
        <BreadcrumbItem isCurrent>Chunks</BreadcrumbItem>
      </Breadcrumbs>
      {data?.chunks.length === 0 && <EmptyState title="No chunks" description="No text was read from this document." />}
      <Grid columns={{ minWidth: 360, max: 2 }} gap={5} align="start">
        {current && (
          <div style={{ position: 'sticky', top: 0 }}>
            <VStack gap={2}>
              <PageView id={doc} info={current} marked={blocks.map((b) => b.id)} onMark={() => {}} blocks={blocks} />
              {data!.pages.length > 1 && (
                <HStack gap={2} vAlign="center" hAlign="center">
                  <Button label="Previous page" size="sm" isDisabled={page === 0} onClick={() => setPage(page - 1)} />
                  <Text type="supporting">Page {page + 1} of {data!.pages.length}</Text>
                  <Button label="Next page" size="sm" isDisabled={page === data!.pages.length - 1} onClick={() => setPage(page + 1)} />
                </HStack>
              )}
            </VStack>
          </div>
        )}
        <VStack gap={3}>
          {data?.chunks.map((c) => (
            <button key={c.index} type="button" onClick={() => choose(c)}
              ref={c.index === initial ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined} aria-pressed={c.index === selected}
              style={{ all: 'unset', boxSizing: 'border-box', cursor: 'pointer', display: 'block', padding: 'var(--spacing-3)', borderRadius: 'var(--radius-2)',
                border: `1px solid ${c.index === selected ? 'var(--color-accent)' : 'color-mix(in srgb, currentColor 15%, transparent)'}`,
                background: c.index === selected ? 'var(--color-accent-muted)' : 'transparent' }}>
              <VStack gap={2}>
                <Text type="supporting" color="secondary">
                  {[`Chunk ${c.index + 1}`, c.type, c.pages.map((p) => `page ${p + 1}`).join(', '), `${c.text.length} characters`].join(' · ')}
                </Text>
                {c.section.length > 0 && <Text type="label">{c.section.join('  ›  ')}</Text>}
                <pre style={{ margin: 0, whiteSpace: c.type === 'table' ? 'pre' : 'pre-wrap', overflowX: 'auto', fontSize: 12.5, lineHeight: 1.5, fontFamily: c.type === 'table' ? 'ui-monospace, monospace' : 'inherit' }}>{c.text}</pre>
              </VStack>
            </button>
          ))}
        </VStack>
      </Grid>
    </Page>
  );
}
