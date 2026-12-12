import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Banner } from '@astryxdesign/core/Banner';
import { Button } from '@astryxdesign/core/Button';
import { CodeBlock } from '@astryxdesign/core/CodeBlock';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Table } from '@astryxdesign/core/Table';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useState } from 'react';
import type { Key } from './api';
import { useNotify, when } from './ui';

type Row = Key & Record<string, unknown>;

// Shared by a customer's own key page and the operator's customer view.
export function KeyTable({ list, create, revoke }: {
  list: () => Promise<{ keys: Key[] }>; create: (name: string) => Promise<{ api_key: string }>; revoke: (id: string) => Promise<unknown>;
}) {
  const [keys, setKeys] = useState<Row[]>([]);
  const [name, setName] = useState('');
  const [secret, setSecret] = useState('');
  const [doomed, setDoomed] = useState<Row>();
  const notify = useNotify();
  const load = () => list().then((r) => setKeys(r.keys as Row[])).catch(notify.fail);
  useEffect(() => { load(); }, []);
  const add = async () => {
    try { setSecret((await create(name)).api_key); setName(''); } catch (e) { notify.fail(e); }
    await load();
  };

  return (
    <VStack gap={3}>
      <HStack gap={2} vAlign="end">
        <TextInput label="New key name" width={260} value={name} onChange={setName} onEnter={() => name.trim() && add()} placeholder="production server" />
        <Button label="Create key" variant="primary" isDisabled={!name.trim()} clickAction={add} />
      </HStack>
      {secret && (
        <Banner status="success" title="Key created. Copy it now: it is not shown again." isDismissable onDismiss={() => setSecret('')} collapsible={false}>
          <CodeBlock code={secret} width="100%" />
        </Banner>
      )}
      <Table<Row> data={keys} idKey="id" columns={[
        { key: 'name', header: 'Name' },
        { key: 'prefix', header: 'Key', renderCell: (k) => <Text type="code">{k.prefix}…</Text> },
        { key: 'created_at', header: 'Created', renderCell: (k) => when(k.created_at) },
        { key: 'last_used_at', header: 'Last used', renderCell: (k) => (k.last_used_at ? when(k.last_used_at) : 'Never') },
        { key: 'actions', header: '', renderCell: (k) => k.revoked_at
          ? <Text type="supporting" color="secondary">Revoked</Text>
          : <Button label="Revoke" size="sm" variant="ghost" onClick={() => setDoomed(k)} /> },
      ]} />
      <AlertDialog isOpen={!!doomed} onOpenChange={(o) => !o && setDoomed(undefined)} title="Revoke this key?" actionLabel="Revoke"
        description={`Anything using “${doomed?.name ?? ''}” stops working immediately. This cannot be undone.`}
        onAction={async () => {
          try { await revoke(doomed!.id); notify.done('Key revoked'); } catch (e) { notify.fail(e); }
          setDoomed(undefined);
          load();
        }} />
    </VStack>
  );
}
