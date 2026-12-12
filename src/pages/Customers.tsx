import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Button } from '@astryxdesign/core/Button';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Grid } from '@astryxdesign/core/Grid';
import { NumberInput } from '@astryxdesign/core/NumberInput';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Table } from '@astryxdesign/core/Table';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useState } from 'react';
import { admin, getAdminToken, setAdminToken, type Customer, type Key } from '../api';
import { KeyTable } from '../KeyTable';
import { Page, Stat, Status, useNotify } from '../ui';

type Row = Customer & Record<string, unknown>;

export function Customers() {
  const [unlocked, setUnlocked] = useState(!!getAdminToken());
  const [token, setToken] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Row>();
  const [suspending, setSuspending] = useState<Row>();
  const [name, setName] = useState('');
  const [limit, setLimit] = useState(1000);
  const notify = useNotify();

  const load = () => admin<{ accounts: Row[] }>('GET', '/accounts').then((r) => { setRows(r.accounts); setUnlocked(true); })
    .catch((e) => { setAdminToken(''); setUnlocked(false); notify.fail(e); });
  useEffect(() => { if (getAdminToken()) load(); }, []);
  const unlock = () => { setAdminToken(token.trim()); setToken(''); load(); };
  const act = async (fn: () => Promise<unknown>, message: string) => {
    try { await fn(); notify.done(message); } catch (e) { notify.fail(e); }
    load();
  };

  if (!unlocked) {
    return (
      <Page title="Customers" subtitle="Operator area: create customer accounts, set quotas and issue keys.">
          <VStack gap={3} maxWidth={420}>
            <TextInput label="Admin token" type="password" value={token} onChange={setToken} onEnter={unlock}
              description="ADMIN_TOKEN from the server's .env file. Kept for this tab only." />
            <Button label="Unlock" variant="primary" isDisabled={!token.trim()} onClick={unlock} />
          </VStack>
      </Page>
    );
  }

  return (
    <Page title="Customers" subtitle="Accounts, quotas and keys."
      actions={<>
        <Button label="Lock" variant="ghost" onClick={() => { setAdminToken(''); setUnlocked(false); }} />
        <Button label="New customer" variant="primary" onClick={() => { setName(''); setLimit(1000); setCreating(true); }} />
      </>}>
      <Grid columns={{ minWidth: 200, max: 3 }} gap={3}>
        <Stat label="Customers" value={rows.length} />
        <Stat label="Active" value={rows.filter((r) => !r.disabled).length} />
        <Stat label="Pages this month" value={rows.reduce((n, r) => n + r.pages_this_month, 0)} hint="Across all customers" />
      </Grid>
      <Table<Row> data={rows} idKey="id" hasHover columns={[
        { key: 'name', header: 'Name' },
        { key: 'disabled', header: 'Status', renderCell: (r) => (r.disabled ? <Status value="Suspended" /> : <Status value="Active" />) },
        { key: 'pages_this_month', header: 'Pages this month' },
        { key: 'monthly_page_limit', header: 'Monthly limit', renderCell: (r) => r.monthly_page_limit || 'Unlimited' },
        { key: 'actions', header: '', renderCell: (r) => (
          <HStack gap={1} hAlign="end">
            <Button label="Manage" size="sm" onClick={() => { setLimit(r.monthly_page_limit); setEditing(r); }} />
            <Button label={r.disabled ? 'Reactivate' : 'Suspend'} size="sm" variant="ghost"
              onClick={() => r.disabled ? act(() => admin('PATCH', `/accounts/${r.id}`, { disabled: false }), 'Reactivated') : setSuspending(r)} />
          </HStack>
        ) },
      ]} />

      <Dialog isOpen={creating} onOpenChange={setCreating} purpose="form" width={440}>
        <VStack gap={3} padding={4}>
          <DialogHeader title="New customer" onOpenChange={setCreating} />
          <TextInput label="Name" value={name} onChange={setName} placeholder="Acme Clinic" />
          <NumberInput label="Monthly page limit" description="0 means unlimited" value={limit} onChange={setLimit} min={0} />
          <Button label="Create" variant="primary" isDisabled={!name.trim()} clickAction={async () => {
            try {
              const made = await admin<Row>('POST', '/accounts', { name, monthly_page_limit: limit });
              setCreating(false);
              setEditing(made);
              load();
            } catch (e) { notify.fail(e); }
          }} />
        </VStack>
      </Dialog>

      <Dialog isOpen={!!editing} onOpenChange={(o) => !o && setEditing(undefined)} width={760}>
        {editing && (
          <VStack gap={4} padding={4}>
            <DialogHeader title={editing.name} subtitle="Quota and API keys" onOpenChange={() => setEditing(undefined)} />
            <HStack gap={2} vAlign="end">
              <NumberInput label="Monthly page limit (0 = unlimited)" value={limit} onChange={setLimit} min={0} />
              <Button label="Save limit" clickAction={() => act(() => admin('PATCH', `/accounts/${editing.id}`, { monthly_page_limit: limit }), 'Limit saved')} />
            </HStack>
            <Text type="supporting" color="secondary">Create a key and send it to the customer through a secure channel.</Text>
            <KeyTable key={editing.id}
              list={() => admin<{ keys: Key[] }>('GET', `/accounts/${editing.id}/keys`)}
              create={(n) => admin('POST', `/accounts/${editing.id}/keys`, { name: n })}
              revoke={(id) => admin('DELETE', `/accounts/${editing.id}/keys/${id}`)} />
          </VStack>
        )}
      </Dialog>

      <AlertDialog isOpen={!!suspending} onOpenChange={(o) => !o && setSuspending(undefined)} title={`Suspend ${suspending?.name ?? ''}?`}
        description="All of this customer's keys stop working until you reactivate the account." actionLabel="Suspend"
        onAction={() => { act(() => admin('PATCH', `/accounts/${suspending!.id}`, { disabled: true }), 'Suspended'); setSuspending(undefined); }} />
    </Page>
  );
}
