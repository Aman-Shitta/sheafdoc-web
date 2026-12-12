import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { Heading } from '@astryxdesign/core/Heading';
import { useMediaQuery } from '@astryxdesign/core/hooks';
import { Layout, LayoutContent, LayoutPanel } from '@astryxdesign/core/Layout';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { FileInput } from '@astryxdesign/core/FileInput';
import { ProgressBar } from '@astryxdesign/core/ProgressBar';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Selector } from '@astryxdesign/core/Selector';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useRef, useState } from 'react';
import { get, postForm, type Result, type Schema } from '../api';
import { ResultView } from '../ResultView';
import { SchemaBuilder, schemaProblem, starterSchema } from '../schema';

type Kind = 'convert' | 'extract';
export type Intent = { type: 'request'; id: string; kind: Kind } | { type: 'schema'; schema: string } | null;

// A synthetic receipt so a new user can try the product without a document at hand.
async function sampleFile(): Promise<File> {
  const c = document.createElement('canvas');
  c.width = 900;
  c.height = 1100;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#111';
  g.font = 'bold 46px Arial';
  g.fillText('RECEIPT R-7731', 70, 110);
  g.font = '28px Arial';
  ['Store: Harbor Street Pharmacy', 'Date: 2026-11-30', 'Customer: Jordan Lee', 'Vitamin D3 ............ 12.40', 'Bandages ................ 4.10', 'Total: 16.50 USD']
    .forEach((t, i) => g.fillText(t, 70, 210 + i * 80));
  const blob = await new Promise<Blob>((done) => c.toBlob((b) => done(b!), 'image/png'));
  return new File([blob], 'sample-receipt.png', { type: 'image/png' });
}

export function Playground({ intent, active }: { intent: Intent; active: boolean }) {
  const [kind, setKind] = useState<Kind>('convert');
  const [file, setFile] = useState<File | null>(null);
  const [range, setRange] = useState('');
  const [schema, setSchema] = useState(starterSchema);
  const [saved, setSaved] = useState<Schema[]>([]);
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState<number>();
  const narrow = useMediaQuery('(max-width: 900px)');
  const run = useRef(0); // ignores replies from a superseded run

  useEffect(() => {
    if (active) get<{ schemas: Schema[] }>('/api/v1/extract_schemas').then((r) => setSaved(r.schemas)).catch(() => {});
  }, [active]);

  const follow = async (k: Kind, id: string, token: number) => {
    setBusy(true);
    try {
      for (;;) {
        const r = await get<Result>(`/api/v1/${k}/${id}`);
        if (token !== run.current) return;
        setResult(r);
        if (r.status === 'complete' || r.status === 'failed') {
          if (r.error) setError(r.error);
          return;
        }
        await new Promise((f) => setTimeout(f, 1000));
      }
    } catch (e) {
      if (token === run.current) setError((e as Error).message);
    } finally {
      if (token === run.current) setBusy(false);
    }
  };

  const reset = () => { setError(''); setResult(undefined); setSeconds(undefined); };

  useEffect(() => {
    if (intent?.type === 'schema') { setKind('extract'); setSchema(intent.schema); }
    if (intent?.type === 'request') { setKind(intent.kind); reset(); follow(intent.kind, intent.id, ++run.current); }
  }, [intent]);

  // checkpoint reuses the pages already read by an earlier conversion.
  const submit = async (k: Kind, checkpoint?: string) => {
    const token = ++run.current;
    const started = Date.now();
    reset();
    setKind(k);
    setBusy(true);
    const form = new FormData();
    form.set('output_format', 'markdown,html,json,chunks');
    if (checkpoint) form.set('checkpoint_id', checkpoint);
    else {
      form.set('file', file!);
      if (range.trim()) form.set('page_range', range.trim());
    }
    if (k === 'extract') form.set('page_schema', schema);
    try {
      const { request_id } = await postForm<{ request_id: string }>(`/api/v1/${k}`, form);
      await follow(k, request_id, token);
      if (token === run.current) setSeconds((Date.now() - started) / 1000);
    } catch (e) {
      if (token === run.current) { setError((e as Error).message); setBusy(false); }
    }
  };

  const problem = kind === 'extract' ? schemaProblem(schema) : '';

  const controls = (
            <VStack gap={4}>
              <SegmentedControl label="Task" layout="fill" value={kind} onChange={(v) => setKind(v as Kind)}>
                <SegmentedControlItem value="convert" label="Convert" />
                <SegmentedControlItem value="extract" label="Extract fields" />
              </SegmentedControl>
              <FileInput label="Document" mode="dropzone" value={file} onChange={(f) => setFile(f as File | null)}
                description="PDF, PNG, JPEG, WEBP or TIFF" accept=".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff,.bmp,.gif" />
              <Button label="Use a sample receipt" variant="ghost" size="sm" onClick={() => sampleFile().then(setFile)} />
              <TextInput label="Pages" isOptional value={range} onChange={setRange} placeholder="All. Or 0,2-4 (first page is 0)" />
              {kind === 'extract' && (
                <VStack gap={3}>
                  {saved.length > 0 && (
                    <Selector label="Saved schema" placeholder="Choose…" value={saved.find((s) => s.page_schema === schema)?.schema_id}
                      options={saved.map((s) => ({ value: s.schema_id, label: s.name }))}
                      onChange={(id) => { const s = saved.find((x) => x.schema_id === id); if (s) setSchema(s.page_schema); }} />
                  )}
                  <SchemaBuilder value={schema} onChange={setSchema} />
                </VStack>
              )}
              <Button label={kind === 'convert' ? 'Convert document' : 'Extract fields'} variant="primary"
                isDisabled={!file || !!problem} isLoading={busy} onClick={() => submit(kind)} />
            </VStack>
  );
  const results = (
          <VStack gap={3}>
            {error && <Banner status="error" title="This document could not be processed" description={error} />}
            {busy && (
              <ProgressBar label={result ? (result.status === 'queued' ? 'Waiting for a free worker' : `Reading page ${Math.min(result.pages_done + 1, result.page_count)} of ${result.page_count}`) : 'Uploading'}
                  value={result?.pages_done ?? 0} max={result?.page_count || 1} isIndeterminate={!result?.pages_done} />
            )}
            {result?.status === 'complete' ? (
              <ResultView key={result.request_id} result={result} seconds={seconds}
                onRetried={() => { const id = result.request_id; const k: Kind = result.extraction_schema_json ? 'extract' : kind; reset(); follow(k, id, ++run.current); }}
                onExtract={!result.extraction_schema_json && !schemaProblem(schema) ? () => submit('extract', result.request_id) : undefined} />
            ) : (
              !busy && !error && <EmptyState title="No result yet" description="Add a document, or use the sample receipt." />
            )}
          </VStack>
  );

  // Stays mounted while hidden, so a running job and the form survive a visit elsewhere.
  if (!active) return null;
  if (narrow) {
    return (
      <VStack gap={5} padding={4}>
        <Heading level={1}>Playground</Heading>
        {controls}
        {results}
      </VStack>
    );
  }
  return (
    <Layout height="fill"
      start={<LayoutPanel width={420} hasDivider padding={4} label="Document settings"><VStack gap={4}><Heading level={1}>Playground</Heading>{controls}</VStack></LayoutPanel>}
      content={<LayoutContent padding={6}>{results}</LayoutContent>} />
  );
}
