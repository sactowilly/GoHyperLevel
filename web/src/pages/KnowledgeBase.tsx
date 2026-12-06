import { useEffect, useState } from 'react';
import { Icon } from '../icons';
import { api, dt } from '../api';
import { act, Badge, Check, confirmAsk, Empty, Field, Input, Link, Modal, PageHead, pressable, Select, Spinner, Tabs, TagInput, Textarea, useLoad } from '../ui';

/** Knowledge base: categories and Markdown articles for the public help center. */

function CategoryModal({ cat, onClose, onSaved }: { cat?: any; onClose: () => void; onSaved: () => void }) {
  const [c, setC] = useState<any>(cat ?? { name: '', description: '' });
  const save = async () => (await act(() => (cat ? api.patch(`/api/kb/categories/${cat.id}`, c) : api.post('/api/kb/categories', c)), "Saved")) && onSaved();
  return (
    <Modal
      title={cat ? 'Edit category' : "New category"}
      onClose={onClose}
      footer={
        <>
          {cat && (
            <button className="btn danger" onClick={async () => confirmAsk(`Delete category “${cat.name}”? The articles will remain uncategorized.`) && (await act(() => api.del(`/api/kb/categories/${cat.id}`))) && onSaved()}>
              Delete
            </button>
          )}
          <button className="btn" onClick={save}>
            Save
          </button>
        </>
      }
    >
      <Field label="Name">
        <Input value={c.name} onChange={(v) => setC({ ...c, name: v })} autoFocus />
      </Field>
      <Field label="Description (public)">
        <Input value={c.description} onChange={(v) => setC({ ...c, description: v })} />
      </Field>
      {cat && (
        <Field label="Address" hint="Part of the URL in the help center">
          <Input value={c.slug} onChange={(v) => setC({ ...c, slug: v })} />
        </Field>
      )}
    </Modal>
  );
}

function ArticleEditor({ id, cats, onClose, onSaved }: { id?: string; cats: any[]; onClose: () => void; onSaved: () => void }) {
  const loaded = useLoad(() => (id ? api.get(`/api/kb/articles/${id}`) : Promise.resolve({ title: '', body: '', status: 'draft', tags: [], seo: {}, category_id: cats[0]?.id ?? '' })), [id]);
  const [a, setA] = useState<any>();
  const [tab, setTab] = useState('text');
  const [preview, setPreview] = useState('');
  useEffect(() => setA(loaded.data), [loaded.data]);
  useEffect(() => {
    if (tab !== 'preview' || !a) return;
    void api.post('/api/kb/preview', { body: a.body ?? '' }).then((r) => setPreview(r.html)).catch(() => setPreview(''));
  }, [tab]);
  if (!a) return null;
  const save = async (status?: string) => {
    const body = { title: a.title, body: a.body, excerpt: a.excerpt, category_id: a.category_id || '', tags: a.tags, seo: a.seo, slug: a.slug, status: status ?? a.status };
    const r = await act(() => (id ? api.patch(`/api/kb/articles/${id}`, body) : api.post('/api/kb/articles', body)), status === 'published' ? "Published" : "Saved");
    if (r) onSaved();
  };
  return (
    <Modal
      title={id ? 'Edit article' : 'New article'}
      wide
      onClose={onClose}
      footer={
        <>
          {id && (
          <button className="btn danger" onClick={async () => confirmAsk('Delete article?') && (await act(() => api.del(`/api/kb/articles/${id}`))) && onSaved()}>
              Delete
            </button>
          )}
          {a.preview_url && (
            <a className="btn secondary" href={a.preview_url} target="_blank" rel="noopener">
              Open preview
            </a>
          )}
          <button className="btn secondary" onClick={() => save(a.status === 'published' ? 'draft' : undefined)}>
            {a.status === 'published' ? 'Return to draft' : "Save as draft"}
          </button>
          <button className="btn" data-tour="kb-publish" onClick={() => save('published')}>
            {a.status === 'published' ? "Save" : "Publish"}
          </button>
        </>
      }
    >
      <Field label="Title" tour="kb-title">
        <Input value={a.title} onChange={(v) => setA({ ...a, title: v })} autoFocus={!id} placeholder="e.g. Reset your password" />
      </Field>
      <div className="grid2">
        <Field label="Category" tour="kb-category">
          <Select value={a.category_id} onChange={(v) => setA({ ...a, category_id: v })} placeholder="– none –" options={cats.map((c) => [c.id, c.name])} />
        </Field>
        <Field label="Tags (Suchbegriffe)" tour="kb-tags">
          <TagInput value={a.tags ?? []} onChange={(v) => setA({ ...a, tags: v })} />
        </Field>
      </div>
      <Tabs tabs={[['text', 'Text (Markdown)'], ['preview', "Preview"], ['seo', 'SEO & Adresse']]} value={tab} onChange={setTab} />
      {tab === 'text' && (
        <Field tour="kb-body" label="Text" hint="## Heading, **bold**, *italic*, - list, 1. list, [link](https://…), ![image](https://…), > callout, ``` code; a YouTube or Vimeo link on its own line becomes a video.">
          <Textarea value={a.body} onChange={(v) => setA({ ...a, body: v })} rows={16} className="mono" />
        </Field>
      )}
      {tab === 'preview' && <div className="card kb-preview prose" dangerouslySetInnerHTML={{ __html: preview || '<p class="muted">No content.</p>' }} />}
      {tab === 'seo' && (
        <>
          <Field label="Excerpt" hint="Shown in lists and search results; leave blank to use the beginning of the article">
            <Textarea value={a.excerpt} onChange={(v) => setA({ ...a, excerpt: v })} rows={2} />
          </Field>
          <Field label="SEO title">
            <Input value={a.seo?.title} onChange={(v) => setA({ ...a, seo: { ...a.seo, title: v } })} placeholder={a.title} />
          </Field>
          <Field label="SEO description (meta description)">
            <Textarea value={a.seo?.description} onChange={(v) => setA({ ...a, seo: { ...a.seo, description: v } })} rows={2} />
          </Field>
          {id && (
            <Field label="Address (slug)">
              <Input value={a.slug} onChange={(v) => setA({ ...a, slug: v })} />
            </Field>
          )}
          <Check checked={!!a.seo?.noindex} onChange={(v) => setA({ ...a, seo: { ...a.seo, noindex: v } })} label="Hide from search engines (noindex)" />
        </>
      )}
    </Modal>
  );
}

export function KnowledgeBase() {
  const info = useLoad(() => api.get('/api/kb/info'), []);
  const cats = useLoad(() => api.get<any[]>('/api/kb/categories'), []);
  const [status, setStatus] = useState('');
  const [cat, setCat] = useState('');
  const [q, setQ] = useState('');
  const arts = useLoad(() => api.get<any[]>(`/api/kb/articles?status=${status}&category_id=${cat}&q=${encodeURIComponent(q)}`), [status, cat, q]);
  const [modal, setModal] = useState<{ kind: 'cat'; cat?: any } | { kind: 'art'; id?: string } | null>(null);
  const reload = () => (setModal(null), arts.reload(), cats.reload());
  return (
    <>
      <PageHead title="Knowledge base" sub="Help articles for your public help center and suggested replies to support tickets">
        {info.data && (
          <a className="btn secondary" data-tour="kb-public" href={info.data.url} target="_blank" rel="noopener">
            <Icon name="external" size={14} /> Help center {info.data.enabled ? 'open' : '(not public)'}
          </a>
        )}
        <button className="btn secondary" data-tour="kb-new-cat" onClick={() => setModal({ kind: 'cat' })}>
          + Category
        </button>
        <button className="btn" data-tour="kb-new" onClick={() => setModal({ kind: 'art' })}>
          + Article
        </button>
      </PageHead>
      {info.data && !info.data.enabled && (
        <div className="card notice-card" data-tour="kb-notice">
          The help center is not public yet. Enable it under <Link to="settings/helpdesk">Settings → Service</Link> (Customer portal & help center).
        </div>
      )}
      <div className="kb-layout">
        <aside className="card kb-cats" data-tour="kb-cats">
          <button className={`kb-cat${cat === '' ? ' on' : ''}`} onClick={() => setCat('')}>
            All articles
          </button>
          {(cats.data ?? []).map((c) => (
            <div key={c.id} className={`kb-cat${cat === c.id ? ' on' : ''}`}>
              <button onClick={() => setCat(c.id)}>
                {c.name} <span className="muted small">{c.articles}</span>
              </button>
              <button className="icon-btn" aria-label={`Edit category ${c.name}`} onClick={() => setModal({ kind: 'cat', cat: c })}>
                <Icon name="edit" size={13} />
              </button>
            </div>
          ))}
          <button className={`kb-cat${cat === 'none' ? ' on' : ''}`} onClick={() => setCat('none')}>
            <span className="muted">No category</span>
          </button>
        </aside>
        <div style={{ minWidth: 0 }}>
          <div className="row" style={{ marginBottom: 12 }} data-tour="kb-search">
            <div className="grow">
              <Input value={q} onChange={setQ} placeholder="Search articles…" />
            </div>
            <div style={{ width: 170 }}>
              <Select value={status} onChange={setStatus} placeholder="All statuses" options={[['published', "Published"], ['draft', 'Entwurf']]} />
            </div>
          </div>
          {arts.loading && !arts.data ? (
            <Spinner />
          ) : (arts.data ?? []).length ? (
            <div className="table-wrap" data-tour="kb-list">
              <table className="t">
                <thead>
                  <tr>
                    <th>Items</th>
                    <th>Status</th>
                    <th>Views</th>
                    <th>Helpful</th>
                    <th>Changed</th>
                  </tr>
                </thead>
                <tbody>
                  {(arts.data ?? []).map((a) => {
                    const votes = a.helpful_yes + a.helpful_no;
                    return (
                      <tr key={a.id} className="click" {...pressable(() => setModal({ kind: 'art', id: a.id }))}>
                        <td>
                          <strong>{a.title}</strong>
                          <div className="muted small">
                            {a.category_name || 'uncategorized'}
                            {a.status === 'published' && (
                              <>
                                {' · '}
                                <a href={a.url} target="_blank" rel="noopener" onClick={(e) => e.stopPropagation()}>
                                  view
                                </a>
                              </>
                            )}
                          </div>
                        </td>
                        <td>{a.status === 'published' ? <Badge tone="green">Published</Badge> : <Badge>Draft</Badge>}</td>
                        <td>{a.views}</td>
                        <td>{votes ? `${Math.round((a.helpful_yes / votes) * 100)} % (${votes})` : <span className="muted">–</span>}</td>
                        <td className="muted small">{dt(a.updated_at)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty action={<button className="btn" onClick={() => setModal({ kind: 'art' })}>Write your first article</button>}>No articles yet{q || status || cat ? ' match these filters' : ''}.</Empty>
          )}
        </div>
      </div>
      {modal?.kind === 'cat' && <CategoryModal cat={modal.cat} onClose={() => setModal(null)} onSaved={reload} />}
      {modal?.kind === 'art' && (
<ArticleEditor id={modal.id} cats={cats.data ?? []} onClose={() => setModal(null)} onSaved={reload} />
      )}
    </>
  );
}
