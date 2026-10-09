/**
 * Signal — Document Studio.
 *
 * Choose a template, fill in the fields it declares, download the document.
 * The form is BUILT FROM the template's `fields` array rather than written
 * per template, so adding a document is adding an entry to
 * DOCUMENT_TEMPLATES — no component changes, and no opportunity for one
 * template's form to drift from another's.
 *
 * The master wording is never editable here. That is the whole point: the
 * body is reviewed once, in lib/templates/document.ts, instead of being
 * retyped and quietly altered per creator.
 */

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Printer, RotateCcw, TriangleAlert } from 'lucide-react';
import type { Profile } from '../../types';
import {
  DOCUMENT_TEMPLATES, getTemplate, templateDefaults, missingFields,
  renderDocumentHtml, type DocValues, type FieldDef,
} from '../../lib/templates/document';
import { Page, PageHeader, Card, Button } from '../shared/ui';
import { t } from '../../lib/i18n';

interface Props { user: Profile }

const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: 10, fontWeight: 700, letterSpacing: '0.1em',
  textTransform: 'uppercase', color: 'var(--text-faint)', marginBottom: 6,
};

const fieldStyle: React.CSSProperties = {
  width: '100%', background: 'var(--bg-surface)',
  border: '1px solid var(--border)', borderRadius: 'var(--r-md)',
  padding: '9px 11px', fontSize: 13.5, color: 'var(--text-primary)',
  outline: 'none', fontFamily: 'inherit',
};

function FieldInput({ field, value, onChange }: {
  field: FieldDef; value: string; onChange: (v: string) => void; key?: React.Key;
}) {
  const id = `doc-${field.key}`;
  return (
    <div style={{ gridColumn: field.full ? 'span 2' : 'span 1', minWidth: 0 }}>
      <label style={labelStyle} htmlFor={id}>{field.label}</label>
      {field.kind === 'textarea' ? (
        <textarea
          id={id}
          style={{ ...fieldStyle, minHeight: 74, resize: 'vertical', lineHeight: 1.6 }}
          value={value}
          placeholder={field.placeholder}
          onChange={e => onChange(e.target.value)}
        />
      ) : (
        <input
          id={id}
          style={fieldStyle}
          type={field.kind === 'date' ? 'date' : field.kind === 'number' ? 'number' : 'text'}
          value={value}
          placeholder={field.placeholder}
          onChange={e => onChange(e.target.value)}
        />
      )}
      {field.help && (
        <p style={{ fontSize: 11, color: 'var(--text-faint)', margin: '5px 0 0', lineHeight: 1.5 }}>
          {field.help}
        </p>
      )}
    </div>
  );
}

export default function DocumentStudio({ user }: Props) {
  const [templateId, setTemplateId] = useState(DOCUMENT_TEMPLATES[0].id);
  const template = useMemo(() => getTemplate(templateId), [templateId]);
  // Values are kept PER TEMPLATE, so switching to compare two documents and
  // switching back does not silently discard what was typed.
  const [byTemplate, setByTemplate] = useState<Record<string, DocValues>>(
    () => ({ [DOCUMENT_TEMPLATES[0].id]: templateDefaults(DOCUMENT_TEMPLATES[0]) }),
  );
  const frameRef = useRef<HTMLIFrameElement>(null);

  const values = byTemplate[templateId] ?? templateDefaults(template);
  const missing = useMemo(() => missingFields(template, values), [template, values]);
  const html = useMemo(
    () => renderDocumentHtml(template, values, { logoUrl: `${window.location.origin}/signal-logo.png` }),
    [template, values],
  );

  const setValue = useCallback((key: string, v: string) => {
    setByTemplate(all => ({ ...all, [templateId]: { ...(all[templateId] ?? {}), [key]: v } }));
  }, [templateId]);

  const chooseTemplate = useCallback((id: string) => {
    setTemplateId(id);
    setByTemplate(all => (all[id] ? all : { ...all, [id]: templateDefaults(getTemplate(id)) }));
  }, []);

  const download = useCallback(() => {
    const win = frameRef.current?.contentWindow;
    if (!win) return;
    win.focus();
    win.print();
  }, []);

  return (
    <Page width="wide">
      <PageHeader
        title={t('Documents')}
        subtitle={t('Pick a template and fill in the parts that change. The wording is fixed, so every document Signal sends reads the same.')}
        actions={
          <>
            <Button tone="secondary" onClick={() => setByTemplate(all => ({ ...all, [templateId]: templateDefaults(template) }))}>
              <RotateCcw size={14} strokeWidth={2} aria-hidden /> {t('Reset')}
            </Button>
            <Button onClick={download}>
              <Printer size={15} strokeWidth={2.2} aria-hidden /> {t('Download PDF')}
            </Button>
          </>
        }
      />

      <div className="email-studio">
        <section aria-label={t('Document details')} style={{ minWidth: 0 }}>
          {/* Template picker */}
          <Card style={{ padding: 'var(--s-4)', marginBottom: 'var(--s-4)' }}>
            <p style={{ ...labelStyle, marginBottom: 'var(--s-3)' }}>{t('Template')}</p>
            <div role="radiogroup" aria-label={t('Template')} style={{ display: 'grid', gap: 'var(--s-2)' }}>
              {DOCUMENT_TEMPLATES.map(t => {
                const active = t.id === templateId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => chooseTemplate(t.id)}
                    style={{
                      textAlign: 'left', padding: 'var(--s-3)', cursor: 'pointer',
                      borderRadius: 'var(--r-md)', fontFamily: 'inherit',
                      background: active ? 'var(--accent-dim)' : 'transparent',
                      border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
                    }}
                  >
                    <span style={{
                      display: 'block', fontSize: 13.5, fontWeight: 700,
                      color: 'var(--text-primary)', marginBottom: 3,
                    }}>
                      {t.title}
                    </span>
                    <span style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                      {t.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </Card>

          {/* The form, built from the template's own field list */}
          <Card style={{ padding: 'var(--s-4)', marginBottom: 'var(--s-4)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 'var(--s-3)' }}>
              {template.fields.map(f => (
                <FieldInput
                  key={f.key}
                  field={f}
                  value={values[f.key] ?? ''}
                  onChange={v => setValue(f.key, v)}
                />
              ))}
            </div>
          </Card>

          {missing.length > 0 && (
            <Card style={{
              padding: 'var(--s-4)', display: 'flex', gap: 'var(--s-3)',
              borderColor: 'rgba(245,165,36,0.3)',
            }}>
              <TriangleAlert size={16} strokeWidth={2} aria-hidden
                style={{ color: 'var(--warning)', flexShrink: 0, marginTop: 1 }} />
              <div>
                <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                  {t('Still blank')}
                </p>
                <p style={{ fontSize: 12.5, color: 'var(--text-secondary)', margin: '5px 0 0', lineHeight: 1.6 }}>
                  {missing.join(' · ')}
                </p>
              </div>
            </Card>
          )}
        </section>

        <section aria-label={t('Document preview')} style={{ minWidth: 0 }}>
          <p style={{ ...labelStyle, marginBottom: 'var(--s-2)' }}>{t('What they receive')}</p>
          <iframe
            ref={frameRef}
            sandbox="allow-modals"
            srcDoc={html}
            title={t('Document preview')}
            style={{
              width: '100%', height: 900, border: '1px solid var(--border)',
              borderRadius: 'var(--r-md)', background: '#f5f8f7', display: 'block',
            }}
          />
        </section>
      </div>
    </Page>
  );
}
