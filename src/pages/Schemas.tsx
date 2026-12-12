import { AlertDialog } from '@astryxdesign/core/AlertDialog';
import { Button } from '@astryxdesign/core/Button';
import { Grid } from '@astryxdesign/core/Grid';
import { List, ListItem } from '@astryxdesign/core/List';
import { EmptyState } from '@astryxdesign/core/EmptyState';
import { HStack, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useState } from 'react';
import { del, get, postJSON, putJSON, type Schema } from '../api';
import { SchemaBuilder, schemaProblem, starterSchema } from '../schema';
import { CopyButton, Page, useNotify } from '../ui';

type Draft = { id?: string; name: string; schema: string };

export function Schemas({ onUse }: { onUse: (schema: string) => void }) {
  const [list, setList] = useState<Schema[]>([]);
  const [draft, setDraft] = useState<Draft>();
  const [confirming, setConfirming] = useState(false);
  const notify = useNotify();
  const load = () => get<{ schemas: Schema[] }>('/api/v1/extract_schemas').then((r) => setList(r.schemas)).catch(notify.fail);
  useEffect(() => { load(); }, []);

  const save = async () => {
    const body = { name: draft!.name, page_schema: draft!.schema };
    try {
      if (draft!.id) await putJSON(`/api/v1/extract_schemas/${draft!.id}`, body);
      else {
        const made = await postJSON<Schema>('/api/v1/extract_schemas', body);
        setDraft({ ...draft!, id: made.schema_id });
      }
      notify.done('Schema saved');
      load();
    } catch (e) { notify.fail(e); }
  };

  return (
    <Page title="Schemas" subtitle="Define the fields once, then reuse them from the app or by schema_id in the API."
      actions={<Button label="New schema" variant="primary" onClick={() => setDraft({ name: '', schema: starterSchema })} />}>
      <Grid columns={{ minWidth: 320, max: 2 }} gap={6} align="start">
        {list.length === 0 ? <Text color="secondary">No saved schemas yet.</Text> : (
          <List hasDividers>
            {list.map((x) => (
              <ListItem key={x.schema_id} label={x.name} description={x.schema_id} isSelected={draft?.id === x.schema_id}
                onClick={() => setDraft({ id: x.schema_id, name: x.name, schema: x.page_schema })} />
            ))}
          </List>
        )}
        <VStack gap={4} maxWidth={640}>
            {draft ? (
              <VStack gap={4}>
                <TextInput label="Name" value={draft.name} onChange={(name) => setDraft({ ...draft, name })} placeholder="Supplier invoice" />
                {draft.id && <HStack gap={2} vAlign="center"><Text type="code">{draft.id}</Text><CopyButton text={draft.id} label="Copy ID" /></HStack>}
                <SchemaBuilder key={draft.id ?? 'new'} value={draft.schema} onChange={(schema) => setDraft({ ...draft, schema })} />
                <HStack gap={2} wrap="wrap">
                  <Button label="Save" variant="primary" isDisabled={!draft.name.trim() || !!schemaProblem(draft.schema)} clickAction={save} />
                  <Button label="Try in playground" isDisabled={!!schemaProblem(draft.schema)} onClick={() => onUse(draft.schema)} />
                  {draft.id && <Button label="Delete" variant="ghost" onClick={() => setConfirming(true)} />}
                </HStack>
              </VStack>
            ) : <EmptyState title="Select a schema" description="Or create a new one." />}
        </VStack>
      </Grid>
      <AlertDialog isOpen={confirming} onOpenChange={setConfirming} title="Delete this schema?" actionLabel="Delete"
        description="API calls that use its schema_id will stop working."
        onAction={async () => {
          try { await del(`/api/v1/extract_schemas/${draft!.id}`); setDraft(undefined); notify.done('Schema deleted'); } catch (e) { notify.fail(e); }
          setConfirming(false);
          load();
        }} />
    </Page>
  );
}
