// Telegraph refuses a registration file that has no intent_mapping, input_schema or output_schema, although its documentation
// calls them optional. Every file here must have all three, and a mapping for each intent it serves.
// The three in OLDER were accepted before the rule and are live, so they stay as registered. Add input_schema before one is edited.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const OLDER = ['miner.yaml', 'miner-hashprice.yaml', 'miner-route-eta.yaml'];
const root = new URL('../', import.meta.url);
for (const file of readdirSync(root).filter(f => /^miner.*\.yaml$/.test(f))) test(`${file} has every block the node requires`, () => {
  const text = readFileSync(new URL(file, root), 'utf8'), block = name => text.match(new RegExp(`^${name}:\\n((?:[ \\t].*\\n|\\n)+)`, 'm'))?.[1];
  for (const name of ['endpoints', 'intent_mapping', 'semantics', 'output_schema', ...(OLDER.includes(file) ? [] : ['input_schema'])]) assert.match(text, new RegExp(`^${name}:`, 'm'), `${name} is missing`);
  const intents = [...block('semantics').split('supported_intents:')[1].matchAll(/- ([A-Z0-9_]+)/g)].map(m => m[1]);
  for (const id of intents) assert.match(block('intent_mapping'), new RegExp(`^  ${id}:`, 'm'), `${id} is not mapped`);
});
