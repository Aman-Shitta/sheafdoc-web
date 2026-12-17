import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { BreadcrumbItem, Breadcrumbs } from '@astryxdesign/core/Breadcrumbs';
import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { Link } from '@astryxdesign/core/Link';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Table } from '@astryxdesign/core/Table';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useState } from 'react';
import { go } from '../App';
import { del, get, getBlob, postJSON, type Job } from '../api';
import { Search } from './Search';
import { UploadDialog } from '../UploadDialog';
import { CopyButton, download, Page, Status, useNotify, when } from '../ui';
import type { Intent } from './Playground';

type KB = { kb_id: string; name: string; created_at: string } & Record<string, unknown>;
type Doc = Job & Record<string, unknown>;
const running = (d: Doc) => d.status === 'queued' || d.status === 'processing';

export function KnowledgeBases({ id, onOpen }: { id?: string; onOpen: (i: Intent) => void }) {
  return id ? <Detail key={id} id={id} onOpen={onOpen} /> : <All />;
}

function All() {
  const [rows, setRows] = useState<KB[]>();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const notify = useNotify();
  useEffect(() => {
    get<{ knowledge_bases: KB[] }>('/api/v1/kbs').then((r) => setRows(r.knowledge_bases)).catch(notify.fail);
  }, []);
  const create = async () => {
    try {
      go(`kb/${(await postJSON<KB>('/api/v1/kbs', { name })).kb_id}`);
    } catch (e) { notify.fail(e); }
  };
  const button = <Button label="New knowledge base" variant="primary" onClick={() => setCreating(true)} />;
  return (
    <Page title="Knowledge bases" subtitle="Collections of parsed documents that are kept until you delete them." actions={button}>
      {rows?.length === 0 ? (
        <EmptyState title="Create your first knowledge base" description="Group policies, contracts or manuals. Each file is parsed into text and tables and kept for search." actions={button} />
      ) : (
        <Table<KB> data={rows ?? []} idKey="kb_id" hasHover emptyState={<EmptyState title="Loading" isCompact />}
          columns={[
            { key: 'name', header: 'Name', renderCell: (r) => <Link href={`#kb/${r.kb_id}`}>{r.name}</Link> },
            { key: 'created_at', header: 'Created', renderCell: (r) => when(r.created_at) },
          ]} />
      )}
      <Dialog isOpen={creating} onOpenChange={setCreating} width={440} purpose="form">
        <VStack gap={4} padding={4}>
          <DialogHeader title="New knowledge base" onOpenChange={setCreating} />
          <TextInput label="Name" value={name} onChange={setName} placeholder="HR policies" />
          <HStack gap={2} hAlign="end">
            <Button label="Create" variant="primary" isDisabled={!name.trim()} clickAction={create} />
          </HStack>
        </VStack>
      </Dialog>
    </Page>
  );
}

function Detail({ id, onOpen }: { id: string; onOpen: (i: Intent) => void }) {
  const [kb, setKB] = useState<KB & { documents: Doc[] }>();
  const [uploading, setUploading] = useState(false);
  const [doomed, setDoomed] = useState<Doc | 'kb'>();
  const notify = useNotify();
  const load = () => get<KB & { documents: Doc[] }>(`/api/v1/kbs/${id}`).then(setKB).catch(notify.fail);
  useEffect(() => { load(); }, [id]);
  const anyRunning = kb?.documents.some(running);
  useEffect(() => {
    if (!anyRunning) return;
    const t = setInterval(load, 2000);
    return () => clearInterval(t);
  }, [anyRunning, id]);

  const remove = async () => {
    const target = doomed!;
    setDoomed(undefined);
    try {
      await del(target === 'kb' ? `/api/v1/kbs/${id}` : `/api/v1/requests/${target.request_id}`);
      notify.done('Deleted');
      if (target === 'kb') return go('kb');
    } catch (e) { notify.fail(e); }
    load();
  };
  const exportChunks = async () => {
    try {
      download(`${kb?.name ?? 'chunks'}.jsonl`, await getBlob(`/api/v1/kbs/${id}/chunks?format=jsonl`));
    } catch (e) { notify.fail(e); }
  };
  const upload = <Button label="Add documents" variant="primary" onClick={() => setUploading(true)} />;
  return (
    <Page title={kb?.name ?? 'Knowledge base'} subtitle="Documents here are kept until you delete them."
      actions={<HStack gap={2}><Button label="Delete knowledge base" variant="ghost" onClick={() => setDoomed('kb')} />
        {kb?.documents.some((d) => d.status === 'complete') && <Button label="Export chunks" clickAction={exportChunks} />}{upload}</HStack>}>
      <Breadcrumbs variant="supporting">
        <BreadcrumbItem href="#kb">Knowledge bases</BreadcrumbItem>
        <BreadcrumbItem isCurrent>{kb?.name ?? '…'}</BreadcrumbItem>
      </Breadcrumbs>
      {kb?.documents.some((d) => d.status === 'complete') && <Search kb={id} />}
      <HStack gap={2} vAlign="center"><CopyButton text={id} label="Copy kb_id" /></HStack>
      {kb?.documents.length === 0 ? (
        <EmptyState title="No documents yet" description="Add PDFs, scans or photos. You can select several at once." actions={upload} />
      ) : (
        <Table<Doc> data={kb?.documents ?? []} idKey="request_id" hasHover emptyState={<EmptyState title="Loading" isCompact />}
          columns={[
            { key: 'filename', header: 'Document' },
            { key: 'status', header: 'Status', renderCell: (r) => <Status value={r.status} /> },
            { key: 'page_count', header: 'Pages' },
            { key: 'created_at', header: 'Added', renderCell: (r) => when(r.created_at) },
            { key: 'actions', header: '', renderCell: (r) => (
              <HStack gap={1} hAlign="end">
                <Button label="Chunks" size="sm" isDisabled={r.status !== 'complete'} onClick={() => go(`kb/${id}/${r.request_id}`)} />
                <Button label="Open" size="sm" onClick={() => onOpen({ type: 'request', id: r.request_id, kind: 'convert' })} />
                <Button label="Delete" size="sm" variant="ghost" isDisabled={running(r)} onClick={() => setDoomed(r)} />
              </HStack>
            ) },
          ]} />
      )}
      <UploadDialog isOpen={uploading} onClose={() => setUploading(false)} endpoint="/api/v1/convert"
        fields={{ kb_id: id, output_format: 'markdown,html,json,chunks' }} title="Add documents"
        subtitle="PDF, or a photo or scan of each page." onUploaded={load} />
      <AlertDialog isOpen={!!doomed} onOpenChange={(o) => !o && setDoomed(undefined)}
        title={doomed === 'kb' ? 'Delete this knowledge base?' : 'Delete this document?'}
        description={doomed === 'kb' ? `${kb?.name ?? 'It'} and every document in it will be permanently removed.` : `The file and its parsed text for ${doomed ? doomed.filename : ''} will be permanently removed.`}
        actionLabel="Delete" onAction={remove} />
    </Page>
  );
}
