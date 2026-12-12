import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Grid } from '@astryxdesign/core/Grid';
import { CodeBlock } from '@astryxdesign/core/CodeBlock';
import { Heading } from '@astryxdesign/core/Heading';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Table } from '@astryxdesign/core/Table';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Tab, TabList } from '@astryxdesign/core/TabList';
import { Text } from '@astryxdesign/core/Text';
import { useEffect, useRef, useState } from 'react';
import { getBlob, type Block, type PageInfo, type Result } from './api';
import { FailedPages } from './FailedPages';
import { CopyButton, download, pretty } from './ui';

type FieldRow = { path: string; value: string; blocks: string[]; state: 'found' | 'check' | 'none' };

function rows(result: Result): FieldRow[] {
  const out: FieldRow[] = [];
  const walk = (path: string, v: unknown) => {
    if (v && typeof v === 'object') {
      for (const [k, child] of Object.entries(v)) walk(Array.isArray(v) ? `${path}[${k}]` : path ? `${path}.${k}` : k, child);
      return;
    }
    const blocks = result.citations?.fields[path] ?? [];
    const state = blocks.length ? 'found' : result.citations?.unverified.includes(path) ? 'check' : 'none';
    out.push({ path, value: v === null ? '—' : String(v), blocks, state });
  };
  walk('', JSON.parse(result.extraction_schema_json!));
  return out;
}

export function ResultView({ result, seconds, onExtract, onRetried }: { result: Result; seconds?: number; onExtract?: () => void; onRetried: () => void }) {
  const extracted = result.extraction_schema_json;
  const [tab, setTab] = useState(extracted ? 'fields' : 'preview');
  const [page, setPage] = useState(0);
  const [scope, setScope] = useState('page'); // one page at a time, or every page under its own heading
  const [marked, setMarked] = useState<string[]>([]);
  const pages = result.pages ?? [];
  const blocks = result.chunks ?? [];
  const current = pages[page];
  const fields = extracted ? rows(result) : [];
  const toCheck = fields.filter((f) => f.state === 'check').length;
  const whole = scope === 'all' || pages.length < 2;
  const pageOf = (f: FieldRow) => { const b = blocks.find((x) => x.id === f.blocks[0]); return b ? String(b.page + 1) : '—'; };

  // Output for the page on screen, or for the whole document.
  const jsonPages = (result.json as { pages?: unknown[] } | undefined)?.pages ?? [];
  const outputs: Record<string, [string, string, string]> = {
    fields: ['fields.json', extracted ? pretty(JSON.parse(extracted)) : '', 'json'],
    markdown: whole ? ['result.md', result.markdown ?? '', 'markdown'] : [`page-${page + 1}.md`, result.markdown_pages?.[page] ?? '', 'markdown'],
    html: whole ? ['result.html', result.html ?? '', 'html'] : [`page-${page + 1}.html`, result.html_pages?.[page] ?? '', 'html'],
    json: whole ? ['result.json', pretty(result.json), 'json'] : [`page-${page + 1}.json`, pretty(jsonPages[page]), 'json'],
  };
  outputs.preview = outputs.markdown;
  const [filename, body, language] = outputs[tab];

  // Selecting a field jumps to the page that holds its value and highlights it.
  const show = (ids: string[]) => {
    setMarked(ids);
    const target = blocks.find((b) => b.id === ids[0]);
    if (target) setPage(Math.max(0, pages.findIndex((p) => p.page === target.page)));
  };
  const preview = (list: Block[]) => list.map((b) => (
    <div key={b.id} className="block" onMouseEnter={() => setMarked([b.id])} onMouseLeave={() => setMarked([])}
      style={{ background: marked.includes(b.id) ? 'var(--color-accent-muted)' : undefined, padding: 'var(--spacing-1)', borderRadius: 'var(--radius-1)' }}
      dangerouslySetInnerHTML={{ __html: b.html }} />
  ));

  return (
    <VStack gap={3}>
      <HStack hAlign="between" vAlign="center" gap={2} wrap="wrap">
        <VStack gap={0.5}>
          <Heading level={3}>{result.filename}</Heading>
          <Text type="supporting" color="secondary">
            {result.page_count} {result.page_count === 1 ? 'page' : 'pages'}{seconds ? ` · ${seconds.toFixed(1)} s` : ''} · {blocks.length} blocks
          </Text>
        </VStack>
        <HStack gap={2}>
          {onExtract && <Button label="Extract fields from this" size="sm" onClick={onExtract} />}
          <CopyButton text={body} label={tab === 'fields' || whole ? 'Copy' : `Copy page ${page + 1}`} />
          <Button label={tab === 'fields' || whole ? 'Download' : `Download page ${page + 1}`} size="sm" onClick={() => download(filename, body)} />
        </HStack>
      </HStack>
      <FailedPages requestId={result.request_id} pages={result.failed_pages} onRetried={onRetried} />
      {pages.length > 1 && (
        <HStack gap={2} vAlign="center">
          <Button label="Previous page" size="sm" isDisabled={page === 0} onClick={() => setPage(page - 1)} />
          <Text type="supporting">Page {page + 1} of {pages.length}</Text>
          <Button label="Next page" size="sm" isDisabled={page === pages.length - 1} onClick={() => setPage(page + 1)} />
        </HStack>
      )}
      <Grid columns={{ minWidth: 360, max: 2 }} gap={5} align="start">
        {current && <PageView id={result.request_id} info={current} marked={marked} onMark={setMarked} blocks={blocks.filter((b) => b.page === current.page)} />}
        <VStack gap={3}>
          <HStack gap={3} vAlign="center" hAlign="between" wrap="wrap">
            <TabList value={tab} onChange={setTab} size="sm" hasDivider>
              {extracted && <Tab value="fields" label="Fields" />}
              <Tab value="preview" label="Preview" />
              <Tab value="markdown" label="Markdown" />
              <Tab value="html" label="HTML" />
              <Tab value="json" label="JSON" />
            </TabList>
            {pages.length > 1 && tab !== 'fields' && (
              <SegmentedControl label="Show" size="sm" value={scope} onChange={setScope}>
                <SegmentedControlItem value="page" label="This page" />
                <SegmentedControlItem value="all" label="All pages" />
              </SegmentedControl>
            )}
          </HStack>
          {tab === 'fields' && (
            <VStack gap={2}>
              {toCheck > 0 && <Banner status="warning" title={`${toCheck} ${toCheck === 1 ? 'value needs' : 'values need'} checking`} description="Not found word for word in the page text." />}
              <Table<FieldRow & Record<string, unknown>> data={fields as (FieldRow & Record<string, unknown>)[]} idKey="path" columns={[
                { key: 'path', header: 'Field' },
                { key: 'value', header: 'Value' },
                ...(pages.length > 1 ? [{ key: 'page', header: 'Page', renderCell: (f: FieldRow) => pageOf(f) }] : []),
                { key: 'state', header: 'Source', renderCell: (f) => f.state === 'found'
                  ? <Button label="Show on page" size="sm" variant="ghost" onClick={() => show(f.blocks)} />
                  : f.state === 'check' ? <HStack gap={1} vAlign="center"><StatusDot variant="warning" label="Check" /><Text type="supporting">Check</Text></HStack> : <Text type="supporting" color="secondary">—</Text> },
              ]} />
            </VStack>
          )}
          {tab === 'preview' && (
            // Document markup and the box overlay are the only raw elements: Astryx has no component
            // for either. Block HTML is sanitised by the server, and the CSP forbids inline scripts.
            <VStack isScrollable height="65vh" gap={4}>
              <style>{'.block table{border-collapse:collapse}.block td,.block th{border:1px solid var(--color-border);padding:var(--spacing-1)}'}</style>
              {whole && pages.length > 1
                ? pages.map((p) => (
                  <VStack key={p.page} gap={2}>
                    <Heading level={4}>Page {pages.indexOf(p) + 1}</Heading>
                    {preview(blocks.filter((b) => b.page === p.page))}
                  </VStack>
                ))
                : preview(blocks.filter((b) => !current || b.page === current.page))}
            </VStack>
          )}
          {['markdown', 'html', 'json'].includes(tab) && <CodeBlock code={body} language={language} isWrapped maxHeight="65vh" width="100%" />}
        </VStack>
      </Grid>
      {result.model_credit && <Text type="supporting" color="secondary">{result.model_credit}</Text>}
    </VStack>
  );
}

export function PageView({ id, info, blocks, marked, onMark, fill }: { fill?: boolean; id: string; info: PageInfo; blocks: Block[]; marked: string[]; onMark: (ids: string[]) => void }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState('');
  const first = useRef<HTMLDivElement>(null);
  const target = marked[0];
  // Bring the highlighted box into view, so a row far down a tall page is not missed.
  useEffect(() => { if (fill && src) first.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [fill, src, target]);
  useEffect(() => {
    let url = '';
    let live = true;
    setSrc('');
    setFailed('');
    getBlob(`/api/v1/requests/${id}/pages/${info.page}/image`)
      .then((b) => { if (live) setSrc((url = URL.createObjectURL(b))); })
      .catch((e: Error) => live && setFailed(e.message));
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [id, info.page]);

  if (failed) return <Text color="secondary">Page preview unavailable: {failed}</Text>;
  if (!src) return <ProgressBar label="Loading page" isIndeterminate />;
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  return (
    // Capped so a tall page fits on screen; boxes are positioned in percentages.
    <div style={{ position: 'relative', maxWidth: fill ? '100%' : `calc(75vh * ${info.width / info.height})`, border: '1px solid var(--color-border)' }}>
      <img src={src} alt={`Page ${info.page + 1}`} style={{ width: '100%', display: 'block' }} />
      {blocks.map((b) => b.bbox && (
        <div key={b.id} ref={b.id === target ? first : undefined} title={b.block_type} onMouseEnter={() => onMark([b.id])} onMouseLeave={() => onMark([])}
          style={{
            position: 'absolute', left: pct(b.bbox[0], info.width), top: pct(b.bbox[1], info.height),
            width: pct(b.bbox[2] - b.bbox[0], info.width), height: pct(b.bbox[3] - b.bbox[1], info.height),
            border: `${fill ? 2 : 1}px solid var(--color-icon-blue)`, boxSizing: 'border-box',
            background: marked.includes(b.id) ? `color-mix(in srgb, var(--color-icon-blue) ${fill ? 22 : 25}%, transparent)` : 'transparent',
          }} />
      ))}
    </div>
  );
}
