import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus, Search, LayoutGrid, List, Pencil, Eye, Inbox, Share2, Copy, Trash2, Ellipsis, FileText, Globe, MessageSquare } from 'lucide-react';
import { useAppDispatch, useAppSelector, duplicateForm, removeForm, setStatus, loadDashboard } from '../store';
import { Button, Input, Badge, Dialog, cn } from '../components/ui.jsx';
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
function FormMoreMenu({ id, title, onShare, onDuplicate, onDelete }) {
    const [open, setOpen] = useState(false);
    const triggerRef = useRef(null);
    const menuRef = useRef(null);
    const menuId = `form-more-${id}`;
    const items = [
        { label: 'Share', icon: Share2, run: onShare },
        { label: 'Duplicate', icon: Copy, run: onDuplicate },
        { label: 'Delete', icon: Trash2, run: onDelete, danger: true },
    ];
    useEffect(() => {
        if (!open)
            return;
        const onPointerDown = (event) => {
            if (!menuRef.current?.contains(event.target) && !triggerRef.current?.contains(event.target))
                setOpen(false);
        };
        const onDocumentKeyDown = (event) => {
            if (event.key === 'Escape') {
                setOpen(false);
                triggerRef.current?.focus();
            }
            if (event.key === 'Tab' && menuRef.current?.contains(document.activeElement))
                setOpen(false);
        };
        document.addEventListener('pointerdown', onPointerDown);
        document.addEventListener('keydown', onDocumentKeyDown);
        return () => {
            document.removeEventListener('pointerdown', onPointerDown);
            document.removeEventListener('keydown', onDocumentKeyDown);
        };
    }, [open]);
    const focusItem = (index) => {
        const menuItems = menuRef.current?.querySelectorAll('[role="menuitem"]');
        menuItems?.[index]?.focus();
    };
    const onTriggerKeyDown = (event) => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')
            return;
        event.preventDefault();
        const focusFirst = event.key === 'ArrowDown';
        setOpen(true);
        window.requestAnimationFrame(() => focusItem(focusFirst ? 0 : items.length - 1));
    };
    const onMenuKeyDown = (event) => {
        const menuItems = Array.from(menuRef.current?.querySelectorAll('[role="menuitem"]') ?? []);
        const currentIndex = menuItems.indexOf(document.activeElement);
        let nextIndex;
        if (event.key === 'ArrowDown')
            nextIndex = (currentIndex + 1) % menuItems.length;
        else if (event.key === 'ArrowUp')
            nextIndex = (currentIndex - 1 + menuItems.length) % menuItems.length;
        else if (event.key === 'Home')
            nextIndex = 0;
        else if (event.key === 'End')
            nextIndex = menuItems.length - 1;
        else
            return;
        event.preventDefault();
        menuItems[nextIndex]?.focus();
    };
    return (<div className="relative">
      <Button ref={triggerRef} type="button" size="sm" variant="ghost" aria-label={`More actions for ${title}`} aria-haspopup="menu" aria-expanded={open} aria-controls={menuId} title="More actions" onClick={() => setOpen(value => !value)} onKeyDown={onTriggerKeyDown} className="h-9 w-9 rounded-lg p-0">
        <Ellipsis size={18}/>
      </Button>
      <div id={menuId} ref={menuRef} role="menu" aria-label={`More actions for ${title}`} onKeyDown={onMenuKeyDown} className={cn('absolute right-0 top-full z-20 mt-1 w-40 rounded-lg border border-line bg-white p-1 shadow-lg', open ? '' : 'hidden')}>
        {items.map(({ label, icon: Icon, run, danger }) => (
          <Button key={label} type="button" role="menuitem" size="sm" variant="ghost" onClick={() => { setOpen(false); run(); }} className={cn('w-full justify-start', danger && 'text-red-600 hover:bg-red-50 hover:text-red-700')}>
            <Icon size={16}/>{label}
          </Button>
        ))}
      </div>
    </div>);
}
export default function Dashboard() {
    const forms = useAppSelector(s => s.forms);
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
    const actions = (f) => (<div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1">
      {[
            { label: 'Edit', icon: Pencil, run: () => navigate(`/app/forms/${f.id}/edit`) },
            { label: 'Preview', icon: Eye, run: () => navigate(`/app/forms/${f.id}/preview`) },
            { label: 'Responses', icon: Inbox, run: () => navigate(`/app/forms/${f.id}/responses`) },
        ].map(a => (<Button key={a.label} type="button" size="sm" variant="ghost" onClick={a.run}><a.icon size={16} aria-hidden="true"/>{a.label}</Button>))}
        <FormMoreMenu id={f.id} title={f.title} onShare={() => navigate(`/app/forms/${f.id}/share`)} onDuplicate={() => dispatch(duplicateForm(f.id))} onDelete={() => setPending({ kind: 'delete', form: f })}/>
      </div>
      <Button type="button" size="sm" variant={f.status === 'published' ? 'secondary' : 'primary'} onClick={() => setPending({ kind: f.status === 'published' ? 'unpublish' : 'publish', form: f })}>
        {f.status === 'published' ? 'Unpublish' : 'Publish'}
      </Button>
    </div>);
    const statusBadge = (f) => <Badge tone={f.status === 'published' ? 'green' : 'neutral'}>{f.status === 'published' ? 'Published' : 'Draft'}</Badge>;
    return (<div className="dashboard-page space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Welcome back, {user?.name.split(' ')[0]}</h1>
          <p className="mt-1 text-sm text-neutral-500">Build, publish and analyze your forms in one place.</p>
        </div>
        <Link to="/app/forms/new"><Button><Plus size={16}/>Create new form</Button></Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Metric label="Total forms" value={forms.length} icon={FileText}/>
        <Metric label="Total responses" value={forms.reduce((n, f) => n + (f.responseCount ?? 0), 0)} icon={MessageSquare}/>
        <Metric label="Published forms" value={forms.filter(f => f.status === 'published').length} icon={Globe}/>
      </div>

      <div className="w-full">
        <section className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full min-w-0 max-w-[450px] flex-1">
              <Search size={16} className="absolute left-3 top-3 text-neutral-400"/>
              <Input aria-label="Search forms" placeholder="Search forms" className="pl-9" value={query} onChange={e => setQuery(e.target.value)}/>
            </div>
            <div className="flex rounded-lg border border-line bg-white p-0.5" role="group" aria-label="Filter by status">
              {['all', 'draft', 'published'].map(s => (<Button key={s} type="button" size="sm" variant={status === s ? 'selected' : 'ghost'} aria-pressed={status === s} onClick={() => setFilter(s)} className="rounded-md capitalize">{s}</Button>))}
            </div>
            <div className="flex rounded-lg border border-line bg-white p-0.5" role="group" aria-label="View mode">
              {[['grid', LayoutGrid], ['list', List]].map(([v, Icon]) => (<Button key={v} type="button" size="sm" variant={view === v ? 'selected' : 'ghost'} aria-label={`${v} view`} aria-pressed={view === v} onClick={() => setView(v)} className="h-8 w-8 rounded-md p-0"><Icon size={16}/></Button>))}
            </div>
          </div>

          {load === 'error' ? (<div className="rounded-xl border border-line bg-white p-10 text-center" role="alert">
              <p className="font-medium">Couldn't load your forms</p>
              <p className="mt-1 text-sm text-neutral-500">{loadError}</p>
              <Button className="mt-4" onClick={() => dispatch(loadDashboard(clerkUserId))}>Try again</Button>
            </div>) : load !== 'ready' && forms.length === 0 ? (<p className="rounded-xl border border-line bg-white p-10 text-center text-sm text-neutral-500">Loading your forms…</p>) : visible.length === 0 ? (<div className="rounded-xl border border-dashed border-line bg-white p-10 text-center">
              <p className="font-medium">{forms.length === 0 ? 'No forms yet' : 'No forms match your search'}</p>
              <p className="mt-1 text-sm text-neutral-500">{forms.length === 0 ? 'Create your first form from a template or from scratch.' : 'Try a different search term or status filter.'}</p>
              {forms.length === 0 && <Link to="/app/forms/new"><Button className="mt-4">Create new form</Button></Link>}
            </div>) : view === 'grid' ? (<div className="grid gap-4 xl:grid-cols-2">
              {visible.map(f => (<article key={f.id} className="flex min-w-0 flex-col rounded-xl border border-line bg-white p-5 sm:p-6">
                  <div className="flex items-start justify-between gap-2">
                    <Link to={`/app/forms/${f.id}/edit`} className="text-base font-semibold hover:text-accent-600">{f.title}</Link>{statusBadge(f)}
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-neutral-500">{f.description || 'No description'}</p>
                  <p className="mt-4 text-xs text-neutral-500">{f.fields.length} fields · {(f.responseCount ?? 0)} responses · Updated {timeAgo(f.updatedAt)}</p>
                  <div className="mt-5 border-t border-line pt-4">{actions(f)}</div>
                </article>))}
            </div>) : (<div className="divide-y divide-line overflow-hidden rounded-xl border border-line bg-white">
              {visible.map(f => (<div key={f.id} className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
                  <div className="min-w-0">
                    <Link to={`/app/forms/${f.id}/edit`} className="text-base font-semibold hover:text-accent-600">{f.title}</Link>
                    <p className="text-xs text-neutral-500">{(f.responseCount ?? 0)} responses · Updated {timeAgo(f.updatedAt)}</p>
                  </div>
                  {statusBadge(f)}<div className="w-full sm:w-auto">{actions(f)}</div>
                </div>))}
            </div>)}
        </section>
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
