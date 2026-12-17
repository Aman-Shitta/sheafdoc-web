import { CodeBlock } from '@astryxdesign/core/CodeBlock';
import { Heading } from '@astryxdesign/core/Heading';
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl';
import { VStack } from '@astryxdesign/core/Stack';
import { Table } from '@astryxdesign/core/Table';
import { Text } from '@astryxdesign/core/Text';
import { useEffect, useState } from 'react';
import { Page } from '../ui';

const schema = '{"properties":{"total":{"type":"number"},"vendor":{"type":"string"}},"required":["total"]}';

function examples(base: string): Record<string, [string, string]> {
  return {
    curl: ['bash', `# 1. submit
curl ${base}/api/v1/extract \\
  -H "X-API-Key: $PAPERLANE_KEY" \\
  -F file=@invoice.pdf \\
  -F 'page_schema=${schema}'

# 2. poll request_check_url until status is "complete" or "failed"
curl ${base}/api/v1/extract/REQUEST_ID -H "X-API-Key: $PAPERLANE_KEY"`],
    Python: ['python', `import json, os, time, requests

headers = {"X-API-Key": os.environ["PAPERLANE_KEY"]}
with open("invoice.pdf", "rb") as f:
    r = requests.post("${base}/api/v1/extract", headers=headers,
                      files={"file": f}, data={"page_schema": json.dumps(${schema})})
r.raise_for_status()
url = r.json()["request_check_url"]

while (res := requests.get(url, headers=headers).json())["status"] in ("queued", "processing"):
    time.sleep(2)
print(res.get("extraction_schema_json") or res["error"])`],
    JavaScript: ['javascript', `import { openAsBlob } from "node:fs";

const headers = { "X-API-Key": process.env.PAPERLANE_KEY };
const form = new FormData();
form.set("file", await openAsBlob("invoice.pdf"), "invoice.pdf");
form.set("page_schema", JSON.stringify(${schema}));

const sent = await fetch("${base}/api/v1/extract", { method: "POST", headers, body: form }).then(r => r.json());
let res;
do {
  await new Promise(r => setTimeout(r, 2000));
  res = await fetch(sent.request_check_url, { headers }).then(r => r.json());
} while (res.status === "queued" || res.status === "processing");
console.log(res.extraction_schema_json ?? res.error);`],
  };
}

const row = (items: string[][]) => items.map(([name, about]) => ({ name, about }));

export function Docs() {
  const [lang, setLang] = useState('curl');
  const [language, code] = examples(location.origin)[lang];
  const [credit, setCredit] = useState('');
  useEffect(() => { fetch('/health').then((r) => r.json()).then((h) => setCredit(h.credit)).catch(() => {}); }, []);
  const table = (title: string, header: string, data: { name: string; about: string }[]) => (
    <VStack gap={2}>
      <Heading level={3}>{title}</Heading>
      <Table data={data} idKey="name" density="compact" columns={[
        { key: 'name', header, renderCell: (r) => <Text type="code">{r.name}</Text> },
        { key: 'about', header: 'Description' },
      ]} />
    </VStack>
  );
  return (
    <Page title="API reference" subtitle="Send your key in the X-API-Key header. Work is asynchronous: submit, then poll.">
      <VStack gap={2}>
        <SegmentedControl label="Language" value={lang} onChange={setLang}>
          {Object.keys(examples('')).map((l) => <SegmentedControlItem key={l} value={l} label={l} />)}
        </SegmentedControl>
        <CodeBlock code={code} language={language} width="100%" isWrapped />
      </VStack>
      {table('Endpoints', 'Endpoint', row([
        ['POST /api/v1/convert', 'Read a document into Markdown, HTML, JSON or chunks'],
        ['POST /api/v1/extract', 'Fill your JSON Schema from a document'],
        ['GET /api/v1/{convert|extract}/{id}', 'Status and result'],
        ['GET, DELETE /api/v1/requests', 'History; delete a result and its file'],
        ['GET, POST, PUT, DELETE /api/v1/extract_schemas', 'Saved schemas'],
        ['POST /api/v1/extract_schemas/draft', 'Turn {"prompt": "…"} into a page_schema you can edit'],
        ['GET /api/v1/account', 'Quota, usage and limits'],
      ]))}
      {table('Other document types', 'Endpoint', row([
        ['GET /api/v1/types', 'lab_report, invoice, receipt, payslip, with their fields'],
        ['POST /api/v1/records', 'Upload with type and file (or file_url)'],
        ['GET /api/v1/records?type=', 'List with the check result of each'],
        ['GET /api/v1/records/{id}', 'Values, checks, rows to review, and where each row is on the page'],
        ['PUT /api/v1/records/{id}', 'Save corrections: {"data": {...}}'],
        ['POST /api/v1/records/{id}/reset', 'Discard corrections'],
        ['GET /api/v1/records/{id}/export?format=csv|xlsx', 'Download for a spreadsheet'],
      ]))}
      {table('Bank statements', 'Endpoint', row([
        ['POST /api/v1/statements', 'Upload a bank statement (file or file_url)'],
        ['GET /api/v1/statements', 'List with the check result of each'],
        ['GET /api/v1/statements/{id}', 'Transactions, balances and rows to review. Amounts are decimal strings; money out is negative'],
        ['PUT /api/v1/statements/{id}', 'Save corrections: opening_balance, closing_balance, transactions'],
        ['POST /api/v1/statements/{id}/reset', 'Discard corrections'],
        ['GET /api/v1/statements/{id}/export?format=csv|xlsx', 'Download for a spreadsheet'],
      ]))}
      {table('Export many at once', 'Endpoint', row([
        ['GET /api/v1/records/export?type=', 'One .xlsx with every document of that type: a row per document and a sheet per line-item list. Rows to review are highlighted. Add ids=a,b to pick documents'],
        ['GET /api/v1/statements/export', 'One .xlsx with every statement and all their transactions. Add ids=a,b to pick statements'],
      ]))}
      {table('Knowledge bases', 'Endpoint', row([
        ['POST /api/v1/kbs', 'Create one: {"name": "HR policies"}. Returns kb_id'],
        ['GET /api/v1/kbs', 'List yours'],
        ['GET /api/v1/kbs/{kb_id}', 'Its name and documents, with the status of each'],
        ['DELETE /api/v1/kbs/{kb_id}', 'Delete it and every document in it. 409 while a document is still being read'],
        ['POST /api/v1/convert with kb_id', 'Parse a document and keep it in that knowledge base until deleted. Poll and read it like any conversion'],
        ['GET /api/v1/kbs/{kb_id}/chunks', 'Its documents split for search and RAG: text in Markdown, the headings above it, and the page and box it came from. Tables stay whole when they fit'],
        ['GET /api/v1/kbs/{kb_id}/chunks?format=jsonl', 'The same, one chunk per line, to load into your own vector store. Also takes document_id= and max_chars= (200 to 20000, default 1500)'],
      ]))}
      {table('Search a knowledge base', 'Endpoint', row([
        ['POST /api/v1/kbs/{kb_id}/search', 'Send {"query": "how many sick days do I get", "limit": 8}. Returns the best chunks, each with its document, section, page and box'],
        ['mode in the response', '"hybrid" matches by meaning and by keywords. "keyword" means no embedding model is configured or none of the documents is indexed yet'],
        ['indexing in the response', 'How many documents are still being indexed. They are searched by keyword until they finish'],
      ]))}
      {table('Parameters (multipart form)', 'Name', row([
        ['file or file_url', 'PDF, PNG, JPEG, WEBP, TIFF (first image), BMP or GIF'],
        ['output_format', 'markdown, html, json, chunks (comma separated). markdown_pages and html_pages hold the same text page by page'],
        ['page_range', 'Starts at 0, for example 0,2-4'],
        ['max_pages', 'Cap on pages processed'],
        ['webhook_url', 'Receives request_id, status and request_check_url when finished'],
        ['page_schema or schema_id', 'Extract only: the fields to fill'],
        ['checkpoint_id', 'Extract only: a finished conversion, to skip reading it again'],
        ['kb_id', 'Convert only: keep the document in this knowledge base instead of letting it expire'],
      ]))}
      {table('Errors', 'Status', row([
        ['400', 'Bad input; the error field says what'],
        ['401', 'Missing, wrong or revoked key'],
        ['404', 'Not found in your account'],
        ['409', 'The document is still being read'],
        ['410', 'The result has expired'],
        ['429', 'Rate limit or monthly page quota reached'],
      ]))}
      {credit && <Text type="supporting" color="secondary">{credit}</Text>}
    </Page>
  );
}
