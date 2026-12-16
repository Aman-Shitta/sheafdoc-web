import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { FileInput } from '@astryxdesign/core/FileInput';
import { Link } from '@astryxdesign/core/Link';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { pixel, proportional, Table } from '@astryxdesign/core/Table';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useState } from 'react';
import { go } from '../App';
import { getBlob, del, get, postForm, type StatementItem } from '../api';
import { sampleStatement } from '../sample';
import { download, Page, useNotify, when } from '../ui';

type Row = StatementItem & Record<string, unknown>;
const running = (r: StatementItem) => r.status === 'queued' || r.status === 'processing';
const needsWork = (r: StatementItem) => r.status === 'failed' || (r.status === 'complete' && (r.check !== 'balanced' || !!r.rows_to_review));

export function verdict(r: Pick<StatementItem, 'status' | 'check' | 'rows_to_review' | 'pages_done' | 'page_count'>): ['success' | 'warning' | 'error' | 'accent' | 'neutral', string] {
  if (r.status === 'queued') return ['neutral', 'Waiting'];
  if (r.status === 'processing') return ['accent', `Reading ${r.pages_done} of ${r.page_count}`];
  if (r.status === 'failed') return ['error', 'Could not read'];
  if (r.check === 'mismatch') return ['error', 'Does not add up'];
  if (r.check === 'unverified') return ['warning', 'Balance missing'];
  if (r.check === 'empty') return ['warning', 'No transactions found'];
  if (r.rows_to_review) return ['warning', `Balanced, ${r.rows_to_review} to check`];
  return ['success', 'Balanced'];
}

export function Statements() {
  const [rows, setRows] = useState<Row[]>();
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [doomed, setDoomed] = useState<Row>();
  const notify = useNotify();
  const load = () => get<{ statements: Row[] }>('/api/v1/statements').then((r) => setRows(r.statements)).catch(notify.fail);
  useEffect(() => { load(); }, []);
  const anyRunning = rows?.some(running);
  useEffect(() => {
    if (!anyRunning) return;
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [anyRunning]);

  // One statement opens straight into review; a batch stays on the list.
  const upload = async (list: File[]) => {
    setBusy(true);
    const ids: string[] = [];
    for (const file of list) {
      const form = new FormData();
      form.set('file', file);
      try {
        ids.push((await postForm<{ request_id: string }>('/api/v1/statements', form)).request_id);
      } catch (e) {
        notify.fail(new Error(`${file.name}: ${(e as Error).message}`));
      }
    }
    setBusy(false);
    if (!ids.length) return;
    setUploading(false);
    setFiles([]);
    if (list.length === 1) go(`statements/${ids[0]}`);
    else load();
  };
  const sample = () => sampleStatement().then((f) => upload([f]));

  const shown = (rows ?? []).filter((r) => (filter === 'all' || (filter === 'review' ? needsWork(r) : !needsWork(r) && !running(r)))
    && r.filename.toLowerCase().includes(search.toLowerCase()));
  const count = (rows ?? []).filter(needsWork).length;
  // Exports what the filter and search are showing.
  const exportShown = async () => {
    try {
      download('statements.xlsx', await getBlob(`/api/v1/statements/export?ids=${shown.map((r) => r.request_id).join(',')}`));
    } catch (e) { notify.fail(e); }
  };

  return (
    <Page title="Statements" subtitle="Turn bank statements into checked transactions."
      actions={<HStack gap={2}>
        {!!rows?.length && <Button label={`Export ${shown.length} to Excel`} isDisabled={!shown.length} clickAction={exportShown} />}
        <Button label="Upload statements" variant="primary" onClick={() => setUploading(true)} />
      </HStack>}>
      {rows?.length === 0 ? (
        <EmptyState title="Upload your first statement"
          description="Every transaction is listed, the totals are checked against the printed balances, and you export to Excel or CSV."
          actions={<HStack gap={2}><Button label="Upload statements" variant="primary" onClick={() => setUploading(true)} />
            <Button label="Try a sample" isLoading={busy} onClick={sample} /></HStack>} />
      ) : (
        <VStack gap={3}>
          <HStack gap={3} vAlign="center" wrap="wrap">
            <SegmentedControl label="Show" value={filter} onChange={setFilter}>
              <SegmentedControlItem value="all" label="All" />
              <SegmentedControlItem value="review" label={`Needs review (${count})`} />
              <SegmentedControlItem value="done" label="Balanced" />
            </SegmentedControl>
            <TextInput label="Search by file name" isLabelHidden placeholder="Search by file name" startIcon="search" width={280} value={search} onChange={setSearch} hasClear />
          </HStack>
          <Table<Row> data={shown} idKey="request_id" hasHover emptyState={<EmptyState title={rows ? 'No statements match' : 'Loading'} isCompact />}
            columns={[
              { key: 'filename', header: 'Statement', width: proportional(3), renderCell: (r) => <Link href={`#statements/${r.request_id}`}>{r.filename}</Link> },
              { key: 'check', header: 'Check', width: proportional(2), renderCell: (r) => {
                const [variant, label] = verdict(r);
                return <HStack gap={2} vAlign="center"><StatusDot variant={variant} label={label} isPulsing={r.status === 'processing'} /><Text>{label}</Text></HStack>;
              } },
              { key: 'transactions', header: 'Transactions', width: pixel(120), align: 'end', renderCell: (r) => r.transactions ?? '—' },
              { key: 'page_count', header: 'Pages', width: pixel(80), align: 'end' },
              { key: 'created_at', header: 'Uploaded', width: proportional(2), renderCell: (r) => when(r.created_at) },
              { key: 'actions', header: '', width: pixel(120), align: 'end', renderCell: (r) => <Button label="Delete" size="sm" variant="ghost" isDisabled={running(r)} onClick={() => setDoomed(r)} /> },
            ]} />
        </VStack>
      )}

      <Dialog isOpen={uploading} onOpenChange={setUploading} width={520} purpose="form">
        <VStack gap={4} padding={4}>
          <DialogHeader title="Upload statements" subtitle="One account per file. PDF or a photo or scan of a page." onOpenChange={setUploading} />
          <FileInput label="Statements" isLabelHidden mode="dropzone" isMultiple value={files} onChange={(f) => setFiles(f ? ([] as File[]).concat(f) : [])}
            accept=".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff" />
          <HStack gap={2} hAlign="between">
            <Button label="Try a sample" variant="ghost" onClick={sample} />
            <Button label={files.length > 1 ? `Upload ${files.length} files` : 'Upload'} variant="primary" isDisabled={!files.length} isLoading={busy} onClick={() => upload(files)} />
          </HStack>
        </VStack>
      </Dialog>
      <AlertDialog isOpen={!!doomed} onOpenChange={(o) => !o && setDoomed(undefined)} title="Delete this statement?"
        description={`The file, its transactions and your corrections for ${doomed?.filename ?? ''} will be permanently removed.`} actionLabel="Delete"
        onAction={async () => {
          try { await del(`/api/v1/requests/${doomed!.request_id}`); notify.done('Deleted'); } catch (e) { notify.fail(e); }
          setDoomed(undefined);
          load();
        }} />
    </Page>
  );
}
