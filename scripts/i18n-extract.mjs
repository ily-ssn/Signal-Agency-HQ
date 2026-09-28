/**
 * Interface text: find it, list it, check the translations.
 *
 *   node scripts/i18n-extract.mjs            write src/locales/_keys.json (every t('…') key)
 *   node scripts/i18n-extract.mjs --missed [paths…]
 *                                             list interface text NOT wrapped in t():
 *                                             JSX text, and user-facing attributes
 *                                             (placeholder, title, aria-label, alt, label)
 *   node scripts/i18n-extract.mjs --check    per language: keys missing, extra, or with
 *                                             placeholders that don't match the English
 *
 * Uses the TypeScript parser, so it reads code the way the compiler does
 * (no regex guessing about quotes or JSX).
 */
import ts from 'typescript';
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join, relative } from 'path';

const ROOT = new URL('..', import.meta.url).pathname;
const SRC = join(ROOT, 'src');
const LOCALES = join(SRC, 'locales');
const LANGS = ['es', 'pt', 'fr', 'de', 'ar', 'hi', 'id', 'zh', 'ja', 'ko', 'nl'];

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { if (f !== 'locales') walk(p, out); }
    else if (/\.(tsx?|jsx?)$/.test(f) && !/\.test\./.test(f) && !f.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

function parse(file) {
  return ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true,
    file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
}

const isT = (n) => ts.isCallExpression(n) && ts.isIdentifier(n.expression) && (n.expression.text === 't' || n.expression.text === 'tr' || n.expression.text === 'tk');
const literal = (a) => a && (ts.isStringLiteral(a) || ts.isNoSubstitutionTemplateLiteral(a)) ? a.text : null;

export function keysIn(file) {
  const keys = []; const bad = [];
  const sf = parse(file);
  const visit = (n) => {
    if (isT(n)) {
      const k = literal(n.arguments[0]);
      if (k != null) keys.push(k);
      else if (n.expression.text === 'tk') bad.push(`${relative(ROOT, file)}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1} tk() needs a plain string`);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return { keys, bad };
}

const ATTRS = new Set(['placeholder', 'title', 'aria-label', 'alt', 'label', 'aria-description', 'hint', 'helper', 'emptyText', 'description', 'subtitle', 'heading']);
const hasWords = (s) => /\p{L}{2,}/u.test(s);

function missedIn(file) {
  const sf = parse(file); const out = [];
  const line = (n) => sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
  const visit = (n) => {
    if (ts.isJsxText(n)) {
      const s = n.text.replace(/\s+/g, ' ').trim();
      if (s && hasWords(s)) out.push(`${relative(ROOT, file)}:${line(n)}  ${s.slice(0, 90)}`);
    } else if (ts.isJsxAttribute(n) && ATTRS.has(n.name.getText()) && n.initializer) {
      const v = ts.isStringLiteral(n.initializer) ? n.initializer.text
        : (ts.isJsxExpression(n.initializer) && n.initializer.expression && literal(n.initializer.expression));
      if (v && hasWords(v)) out.push(`${relative(ROOT, file)}:${line(n)}  ${n.name.getText()}="${v.slice(0, 80)}"`);
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');

const args = process.argv.slice(2);
if (args[0] === '--missed') {
  const targets = args.slice(1).length ? args.slice(1).flatMap(p => statSync(join(ROOT, p)).isDirectory() ? walk(join(ROOT, p)) : [join(ROOT, p)]) : walk(SRC);
  const all = targets.filter(f => f.endsWith('x')).flatMap(missedIn);
  console.log(all.join('\n'));
  console.error(`${all.length} unwrapped piece(s) of interface text`);
} else {
  const keys = new Set(); const bad = [];
  for (const f of walk(SRC)) { const r = keysIn(f); r.keys.forEach(k => keys.add(k)); bad.push(...r.bad); }
  const sorted = [...keys].sort();
  if (args[0] === '--check') {
    let problems = bad.length; bad.forEach(b => console.log(b));
    for (const l of LANGS) {
      const p = join(LOCALES, `${l}.json`);
      const d = existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {};
      const missing = sorted.filter(k => typeof d[k] !== 'string' || !d[k].trim());
      const wrongVars = sorted.filter(k => typeof d[k] === 'string' && placeholders(d[k]) !== placeholders(k));
      const extra = Object.keys(d).filter(k => !keys.has(k));
      problems += missing.length + wrongVars.length;
      console.log(`${l}: ${sorted.length - missing.length}/${sorted.length} translated, ${missing.length} missing, ${wrongVars.length} placeholder mismatch, ${extra.length} unused`);
      if (args.includes('-v')) { missing.slice(0, 20).forEach(k => console.log('   missing:', k)); wrongVars.forEach(k => console.log('   vars:', k, '→', d[k])); }
    }
    process.exitCode = problems ? 1 : 0;
  } else {
    writeFileSync(join(LOCALES, '_keys.json'), JSON.stringify(sorted, null, 1) + '\n');
    bad.forEach(b => console.log(b));
    console.log(`${sorted.length} keys → src/locales/_keys.json`);
  }
}
