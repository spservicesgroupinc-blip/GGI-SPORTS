import {readFileSync,writeFileSync} from 'node:fs';

const gs = new URL('../Code.gs',import.meta.url);
const mark = '// GENERATED Dribble Rush rules';
const source = readFileSync(new URL('../src/features/rush/rules.js',import.meta.url),'utf8');
const app = readFileSync(gs,'utf8');
const generated = mark+'\n'+source.trim().replace('export function','function')+'\n// END Dribble Rush rules';
const updated = app.includes(mark) ? app.replace(/\/\/ GENERATED Dribble Rush rules[^]*?\/\/ END Dribble Rush rules/,generated) : app.trimEnd()+'\n\n'+generated+'\n';
writeFileSync(gs,updated);
