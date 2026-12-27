import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, LayoutGrid, List, Pencil, Eye, Inbox, Share2, Copy, Trash2, FileText, Globe, MessageSquare } from 'lucide-react';
import { useAppDispatch, useAppSelector, duplicateForm, removeForm, setStatus, loadDashboard } from '../store';
import { Button, Input, Badge, Dialog } from '../components/ui.jsx';
const timeAgo = (iso) => {
    const m = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (m < 60)
        return `${Math.max(m, 1)}m ago`;
    if (m < 1440)
        return `${Math.floor(m / 60)}h ago`;
    return `${Math.floor(m / 1440)}d ago`;
};
function Metric({ label, value, icon: Icon }) {
    return (<div className="rounded-xl border border-line bg-white p-5">
      <div className="flex items-center justify-between text-sm text-neutral-500">{label}<Icon size={16}/></div>
      <p className="mt-2 text-3xl font-semibold tracking-tight">{value}</p>
    </div>);
}
export default function Dashboard() {
    const forms = useAppSelector(s => s.forms);
    const responses = useAppSelector(s => s.responses);
    const load = useAppSelector(s => s.load);
    const loadError = useAppSelector(s => s.loadError);
    const user = useAppSelector(s => s.auth.user);
    const clerkUserId = useAppSelector(s => s.auth.clerkUserId);
    const dispatch = useAppDispatch();
    useEffect(() => { if (clerkUserId) dispatch(loadDashboard(clerkUserId)); }, [clerkUserId, dispatch]);
    const navigate = useNavigate();
    const [query, setQuery] = useState('');
    const [status, setFilter] = useState('all');
    const [view, setView] = useState('grid');
    const [pending, setPending] = useState(null);
    const visible = useMemo(() => forms.filter(f => (status === 'all' || f.status === status) && f.title.toLowerCase().includes(query.trim().toLowerCase())), [forms, query, status]);
    const activity = useMemo(() => {
        const title = (id) => forms.find(f => f.id === id)?.title ?? 'a form';
        return [
            ...forms.map(f => ({ at: f.updatedAt, text: `${f.title} was ${f.status === 'published' ? 'published' : 'updated'}` })),
            ...responses.map(r => ({ at: r.submittedAt, text: `New response on ${title(r.formId)}` })),
        ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 6);
    }, [forms, responses]);
    const confirm = async () => {
        if (!pending)
            return;
        const { kind, form } = pending;
        try {
            if (kind === 'delete')
                await dispatch(removeForm(form.id)).unwrap();
            else
                await dispatch(setStatus({ id: form.id, status: kind === 'publish' ? 'published' : 'draft' })).unwrap();
            setPending(null);
        }
        catch (e) {
            setPending(p => p && { ...p, error: e.message ?? 'Something went wrong' });
        }
    };
    const actions = (f) => (<div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex items-center gap-1.5">
      {[
            { label: 'Edit', icon: Pencil, run: () => navigate(`/app/forms/${f.id}/edit`) },
            { label: 'Preview', icon: Eye, run: () => navigate(`/app/forms/${f.id}/preview`) },
            { label: 'View responses', icon: Inbox, run: () => navigate(`/app/forms/${f.id}/responses`) },
            { label: 'Share', icon: Share2, run: () => navigate(`/app/forms/${f.id}/share`) },
            { label: 'Duplicate', icon: Copy, run: () => dispatch(duplicateForm(f.id)) },
            { label: 'Delete', icon: Trash2, run: () => setPending({ kind: 'delete', form: f }) },
        ].map(a => (<Button key={a.label} type="button" size="sm" variant="ghost" title={a.label} aria-label={a.label} onClick={a.run} className="h-9 w-9 rounded-lg p-0"><a.icon size={18}/></Button>))}
      </div>
      <Button type="button" size="sm" variant={f.status === 'published' ? 'secondary' : 'primary'} className="ml-auto" onClick={() => setPending({ kind: f.status === 'published' ? 'unpublish' : 'publish', form: f })}>
        {f.status === 'published' ? 'Unpublish' : 'Publish'}
      </Button>
    </div>);
    const statusBadge = (f) => <Badge tone={f.status === 'published' ? 'green' : 'neutral'}>{f.status === 'published' ? 'Published' : 'Draft'}</Badge>;
    return (<div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Welcome back, {user?.name.split(' ')[0]}</h1>
          <p className="mt-1 text-sm text-neutral-500">Build, publish and analyze your forms in one place.</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Metric label="Total forms" value={forms.length} icon={FileText}/>
        <Metric label="Total responses" value={forms.reduce((n, f) => n + (f.responseCount ?? 0), 0)} icon={MessageSquare}/>
        <Metric label="Published forms" value={forms.filter(f => f.status === 'published').length} icon={Globe}/>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <section className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[200px] flex-1">
              <Search size={16} className="absolute left-3 top-3 text-neutral-400"/>
              <Input aria-label="Search forms" placeholder="Search forms" className="pl-9" value={query} onChange={e => setQuery(e.target.value)}/>
            </div>
            <div className="flex rounded-lg border border-line bg-white p-0.5" role="group" aria-label="Filter by status">
              {['all', 'draft', 'published'].map(s => (<Button key={s} type="button" size="sm" variant={status === s ? 'primary' : 'ghost'} aria-pressed={status === s} onClick={() => setFilter(s)} className="rounded-md capitalize">{s}</Button>))}
            </div>
            <div className="flex rounded-lg border border-line bg-white p-0.5" role="group" aria-label="View mode">
              {[['grid', LayoutGrid], ['list', List]].map(([v, Icon]) => (<Button key={v} type="button" size="sm" variant={view === v ? 'primary' : 'ghost'} aria-label={`${v} view`} aria-pressed={view === v} onClick={() => setView(v)} className="h-8 w-8 rounded-md p-0"><Icon size={16}/></Button>))}
            </div>
          </div>

          {load === 'error' ? (<div className="rounded-xl border border-line bg-white p-10 text-center" role="alert">
              <p className="font-medium">Couldn't load your forms</p>
              <p className="mt-1 text-sm text-neutral-500">{loadError}</p>
              <Button className="mt-4" onClick={() => dispatch(loadDashboard(clerkUserId))}>Try again</Button>
            </div>) : load !== 'ready' && forms.length === 0 ? (<p className="rounded-xl border border-line bg-white p-10 text-center text-sm text-neutral-500">Loading your forms…</p>) : visible.length === 0 ? (<div className="rounded-xl border border-dashed border-line bg-white p-10 text-center">
              <p className="font-medium">{forms.length === 0 ? 'No forms yet' : 'No forms match your search'}</p>
              <p className="mt-1 text-sm text-neutral-500">{forms.length === 0 ? 'Create your first form from a template or from scratch.' : 'Try a different search term or status filter.'}</p>
            </div>) : view === 'grid' ? (<div className="grid gap-4 2xl:grid-cols-2">
              {visible.map(f => (<article key={f.id} className="flex min-w-0 flex-col rounded-xl border border-line bg-white p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-2">
                    <Link to={`/app/forms/${f.id}/edit`} className="font-medium hover:text-accent-600">{f.title}</Link>{statusBadge(f)}
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-neutral-500">{f.description || 'No description'}</p>
                  <p className="mt-4 text-xs text-neutral-500">{f.fields.length} fields · {(f.responseCount ?? 0)} responses · Updated {timeAgo(f.updatedAt)}</p>
                  <div className="mt-5 border-t border-line pt-4">{actions(f)}</div>
                </article>))}
            </div>) : (<div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
              {visible.map(f => (<div key={f.id} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
                  <div className="min-w-0">
                    <Link to={`/app/forms/${f.id}/edit`} className="font-medium hover:text-accent-600">{f.title}</Link>
                    <p className="text-xs text-neutral-500">{(f.responseCount ?? 0)} responses · Updated {timeAgo(f.updatedAt)}</p>
                  </div>
                  {statusBadge(f)}<div className="w-full sm:w-auto">{actions(f)}</div>
                </div>))}
            </div>)}
        </section>

        <aside className="h-fit rounded-xl border border-line bg-white p-5">
          <h2 className="font-medium">Recent activity</h2>
          {activity.length === 0 ? <p className="mt-3 text-sm text-neutral-500">Nothing yet.</p> : (<ul className="mt-4 space-y-6">
              {activity.map((a, i) => (<li key={i} className="text-sm"><p>{a.text}</p><p className="text-xs text-neutral-500">{timeAgo(a.at)}</p></li>))}
            </ul>)}
        </aside>
      </div>

      <Dialog open={!!pending} onClose={() => setPending(null)} title={pending?.kind === 'delete' ? 'Delete form?' : pending?.kind === 'publish' ? 'Publish form?' : 'Unpublish form?'}>
        <p>
          {pending?.kind === 'delete' && `"${pending.form.title}" and all of its responses will be permanently deleted.`}
          {pending?.kind === 'publish' && `"${pending.form.title}" will become publicly accessible and start accepting responses.`}
          {pending?.kind === 'unpublish' && `"${pending.form.title}" will stop accepting responses. Existing responses are kept.`}
        </p>
        {pending?.error && <p role="alert" className="mt-3 text-red-600">{pending.error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setPending(null)}>Cancel</Button>
          <Button variant={pending?.kind === 'delete' ? 'danger' : 'primary'} onClick={confirm}>
            {pending?.kind === 'delete' ? 'Delete' : pending?.kind === 'publish' ? 'Publish' : 'Unpublish'}
          </Button>
        </div>
      </Dialog>
    </div>);
}
