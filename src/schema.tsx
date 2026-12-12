import { PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { Button } from '@astryxdesign/core/Button';
import { Card } from '@astryxdesign/core/Card';
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput';
import { Divider } from '@astryxdesign/core/Divider';
import { Icon } from '@astryxdesign/core/Icon';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { Selector } from '@astryxdesign/core/Selector';
import { HStack, StackItem, VStack } from '@astryxdesign/core/Stack';
import { Text } from '@astryxdesign/core/Text';
import { TextArea } from '@astryxdesign/core/TextArea';
import { TextInput } from '@astryxdesign/core/TextInput';
import { useEffect, useState } from 'react';
import { postJSON } from './api';

type Field = { name: string; type: string; about: string; required: boolean; columns: Field[] };
const scalarTypes = [
  { value: 'string', label: 'Text' }, { value: 'number', label: 'Number' }, { value: 'integer', label: 'Whole number' },
  { value: 'boolean', label: 'Yes / no' }, { value: 'list', label: 'List of text' },
];
const allTypes = [...scalarTypes, { value: 'objects', label: 'List of objects' }];

const text = { type: 'string' };
const number = { type: 'number' };
export const templates: Record<string, object> = {
  Invoice: { type: 'object', properties: { invoice_number: text, vendor: text, date: { type: 'string', description: 'Invoice date' },
    line_items: { type: 'array', items: { type: 'object', properties: { description: text, quantity: number, unit_price: number, amount: number }, required: ['description', 'amount'] } },
    total: { type: 'number', description: 'Amount due' } }, required: ['invoice_number', 'total'] },
  Receipt: { type: 'object', properties: { store: text, date: text, total: number, items: { type: 'array', items: text, description: 'Purchased items' } }, required: ['store', 'total'] },
  Blank: { type: 'object', properties: {}, required: [] },
};
export const starterSchema = JSON.stringify(templates.Receipt, null, 2);

const only = (o: object, ...keys: string[]) => Object.keys(o).every((k) => keys.includes(k));

// Throws for anything the visual editor cannot represent without losing something.
function parseObject(s: any, depth: number): Field[] {
  return Object.entries<any>(s.properties ?? {}).map(([name, d]) => {
    const field = { name, about: d.description ?? '', required: (s.required ?? []).includes(name), columns: [] as Field[] };
    if (d.type === 'array' && only(d, 'type', 'items', 'description')) {
      if (d.items?.type === 'string' && only(d.items, 'type')) return { ...field, type: 'list' };
      if (depth === 0 && d.items?.type === 'object' && only(d.items, 'type', 'properties', 'required')) {
        return { ...field, type: 'objects', columns: parseObject(d.items, depth + 1) };
      }
    } else if (['string', 'number', 'integer', 'boolean'].includes(d.type) && only(d, 'type', 'description')) {
      return { ...field, type: d.type };
    }
    throw new Error('unsupported');
  });
}

function toFields(raw: string): Field[] | null {
  try {
    const s = JSON.parse(raw);
    return s.type === 'object' && only(s, 'type', 'properties', 'required') ? parseObject(s, 0) : null;
  } catch {
    return null;
  }
}

function toObject(fields: Field[]): object {
  const properties = Object.fromEntries(fields.map((f) => [f.name, {
    ...(f.type === 'list' ? { type: 'array', items: text } : f.type === 'objects' ? { type: 'array', items: toObject(f.columns) } : { type: f.type }),
    ...(f.about ? { description: f.about } : {}),
  }]));
  return { type: 'object', properties, required: fields.filter((f) => f.required).map((f) => f.name) };
}
const toSchema = (fields: Field[]) => JSON.stringify(toObject(fields), null, 2);

export function schemaProblem(raw: string): string {
  try {
    const props = JSON.parse(raw).properties ?? {};
    if (!Object.keys(props).length) return 'Add at least one field';
    const empty = Object.entries<any>(props).find(([, d]) => d.items?.type === 'object' && !Object.keys(d.items.properties ?? {}).length);
    return empty ? `Add at least one column to "${empty[0]}"` : '';
  } catch {
    return 'Not valid JSON';
  }
}

/** A field name that is renamed when you leave it, if the new name is free. */
function NameInput({ field, taken, onRename }: { field: Field; taken: string[]; onRename: (name: string) => void }) {
  const [draft, setDraft] = useState(field.name);
  useEffect(() => setDraft(field.name), [field.name]);
  const clash = draft.trim() !== field.name && taken.includes(draft.trim());
  return (
    <TextInput label={`Name of ${field.name}`} isLabelHidden size="sm" width="100%" value={draft} onChange={setDraft}
      status={clash ? { type: 'error', message: 'Already used' } : undefined}
      onBlur={() => { const next = draft.trim(); if (next && !clash) onRename(next); else setDraft(field.name); }}
      onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
  );
}

function FieldList({ fields, onChange, nested }: { fields: Field[]; onChange: (f: Field[]) => void; nested?: boolean }) {
  const [name, setName] = useState('');
  const noun = nested ? 'column' : 'field';
  const update = (i: number, patch: Partial<Field>) => onChange(fields.map((f, j) => (j === i ? { ...f, ...patch } : f)));
  const add = () => {
    const key = name.trim();
    if (!key || fields.some((f) => f.name === key)) return;
    onChange([...fields, { name: key, type: 'string', about: '', required: true, columns: [] }]);
    setName('');
  };
  return (
    <VStack gap={nested ? 2 : 3}>
      {fields.map((f, i) => (
        <VStack key={f.name} gap={2}>
          {!nested && i > 0 && <Divider />}
          <HStack gap={2} vAlign="center">
            <StackItem size="fill"><NameInput field={f} taken={fields.map((x) => x.name)} onRename={(n) => update(i, { name: n })} /></StackItem>
            <Selector label={`Type of ${f.name}`} isLabelHidden size="sm" width={175} value={f.type} options={nested ? scalarTypes : allTypes} onChange={(t) => update(i, { type: t! })} />
            <Button label={`Remove ${f.name}`} isIconOnly size="sm" variant="ghost" icon={<Icon icon={TrashIcon} size="sm" />}
              onClick={() => onChange(fields.filter((_, j) => j !== i))} />
          </HStack>
          {!nested && (
            <HStack gap={2} vAlign="center">
              <StackItem size="fill">
                <TextInput label={`Description of ${f.name}`} isLabelHidden size="sm" width="100%" placeholder="What to look for (optional)" value={f.about} onChange={(about) => update(i, { about })} />
              </StackItem>
              <CheckboxInput label="Required" value={f.required} onChange={(required) => update(i, { required })} />
            </HStack>
          )}
          {f.type === 'objects' && (
            <Card variant="muted" padding={3}>
              <VStack gap={2}>
                <Text type="supporting" color="secondary">Columns of each item in {f.name}</Text>
                <FieldList nested fields={f.columns} onChange={(columns) => update(i, { columns })} />
              </VStack>
            </Card>
          )}
        </VStack>
      ))}
      <HStack gap={2} vAlign="center">
        <StackItem size="fill">
          <TextInput label={`New ${noun}`} isLabelHidden size="sm" width="100%" value={name} onChange={setName} onEnter={add} placeholder={`New ${noun} name`} />
        </StackItem>
        <Button label={`Add ${noun}`} size="sm" icon={<Icon icon={PlusIcon} size="sm" />} isDisabled={!name.trim()} onClick={add} />
      </HStack>
    </VStack>
  );
}

export function SchemaBuilder({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [view, setView] = useState('fields');
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [before, setBefore] = useState<{ old: string; made: string }>();
  const fields = toFields(value);
  const visual = view === 'fields' && fields !== null;

  const generate = async () => {
    setBusy(true);
    setError('');
    try {
      const { page_schema } = await postJSON<{ page_schema: string }>('/api/v1/extract_schemas/draft', { prompt });
      setBefore({ old: value, made: page_schema });
      onChange(page_schema);
      setView('fields');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <VStack gap={3}>
      <TextArea label="Describe what you need" rows={3} value={prompt} onChange={setPrompt}
        placeholder="e.g. invoice number, vendor, and every line item with quantity and price"
        status={error ? { type: 'error', message: error } : undefined} />
      <HStack gap={2} vAlign="center" wrap="wrap">
        <Button label="Generate fields" size="sm" isDisabled={!prompt.trim()} isLoading={busy} onClick={generate} />
        {before && before.made === value && (
          <>
            <Text type="supporting" color="secondary">Check them before use.</Text>
            <Button label="Undo" size="sm" variant="ghost" onClick={() => { onChange(before.old); setBefore(undefined); }} />
          </>
        )}
      </HStack>
      <Divider />
      <HStack hAlign="between" vAlign="center" gap={2} wrap="wrap">
        <SegmentedControl label="Editor" size="sm" value={visual ? 'fields' : 'json'} onChange={setView}>
          <SegmentedControlItem value="fields" label="Fields" isDisabled={fields === null} />
          <SegmentedControlItem value="json" label="JSON" />
        </SegmentedControl>
        <Selector label="Start from template" isLabelHidden size="sm" placeholder="Start from…" value={undefined}
          options={Object.keys(templates)} onChange={(t) => t && onChange(JSON.stringify(templates[t], null, 2))} />
      </HStack>
      {visual ? (
        <FieldList fields={fields} onChange={(f) => onChange(toSchema(f))} />
      ) : (
        <TextArea label="JSON Schema" rows={14} value={value} onChange={onChange} hasSpellCheck={false}
          description={fields === null ? 'This schema uses features the field editor cannot show.' : undefined}
          status={schemaProblem(value) ? { type: 'error', message: schemaProblem(value) } : undefined} />
      )}
    </VStack>
  );
}
