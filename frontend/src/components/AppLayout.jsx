import { useEffect, useState } from 'react';
import { NavLink, Outlet, Link, useLocation } from 'react-router-dom';
import { UserButton } from '@clerk/react';
import { LayoutDashboard, LayoutTemplate, Settings, Menu, X, Plus, Moon, Sun } from 'lucide-react';
import { useAppSelector } from '../store';
import { cn, Button } from './ui.jsx';
import { setTheme, THEME_CHANGE_EVENT } from '../services/theme';
const nav = [
    { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/app/forms/new', label: 'Templates', icon: LayoutTemplate, end: false },
    { to: '/app/settings', label: 'Settings', icon: Settings, end: false },
];
export function Logo() {
    return (<Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
      <span className="grid h-7 w-7 place-items-center rounded-lg bg-ink text-sm text-white">F</span>FormForge
    </Link>);
}
function ThemeToggle() {
    const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'));
    useEffect(() => {
        const syncTheme = () => setDark(document.documentElement.classList.contains('dark'));
        window.addEventListener(THEME_CHANGE_EVENT, syncTheme);
        return () => window.removeEventListener(THEME_CHANGE_EVENT, syncTheme);
    }, []);
    const label = dark ? 'Switch to light mode' : 'Switch to dark mode';
    return <button type="button" aria-label={label} title={label} aria-pressed={dark} onClick={() => setTheme(dark ? 'light' : 'dark')} className="grid h-9 w-9 place-items-center rounded-full bg-neutral-100 text-neutral-700 hover:bg-neutral-200 focus-visible:outline-2 focus-visible:outline-accent-500">
      {dark ? <Moon size={18} aria-hidden="true"/> : <Sun size={18} aria-hidden="true"/>}
    </button>;
}
export default function AppLayout() {
    const [open, setOpen] = useState(false);
    const { pathname } = useLocation();
    const isDashboard = pathname === '/app';
    const user = useAppSelector(s => s.auth.user);
    const first = user?.name.split(' ')[0] ?? 'My';
    const workspace = user?.workspaceName || `${first}'s workspace`;
    const initials = (user?.name ?? '?').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
    return (<div className="min-h-screen lg:grid lg:grid-cols-[240px_1fr]">
      <aside className={cn('fixed inset-y-0 left-0 z-40 w-60 border-r border-line bg-white p-4 transition-transform lg:static lg:translate-x-0', open ? 'translate-x-0' : '-translate-x-full')}>
        <div className="flex items-center justify-between px-2 py-1">
          <Logo />
          <button className="lg:hidden" aria-label="Close menu" onClick={() => setOpen(false)}><X size={18}/></button>
        </div>
        <nav className="mt-6 space-y-1" aria-label="Main">
          {nav.map(n => (<NavLink key={n.to} to={n.to} end={n.end} onClick={() => setOpen(false)} className={({ isActive }) => cn('flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium', isActive ? 'bg-accent-50 text-accent-700 hover:bg-accent-100' : 'text-neutral-600 hover:bg-neutral-100')}>
              <n.icon size={18}/>{n.label}
            </NavLink>))}
        </nav>
        <div className="absolute inset-x-4 bottom-4 rounded-xl border border-line p-3 text-sm">
          <p className="truncate font-medium">{workspace}</p>
          <p className="text-xs text-neutral-500">Free plan</p>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-30 bg-black/20 lg:hidden" onClick={() => setOpen(false)}/>}
      <div className="min-w-0">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-line bg-white/90 px-4 backdrop-blur sm:px-8">
          <button className="lg:hidden" aria-label="Open menu" onClick={() => setOpen(true)}><Menu size={20}/></button>
          <span className="hidden text-sm text-neutral-500 lg:block">{workspace}</span>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link to="/app/forms/new"><Button size="sm"><Plus size={16}/>New form</Button></Link>
            <span title={user?.email} className="hidden text-xs font-medium text-neutral-600 sm:inline">{initials}</span>
            <UserButton afterSignOutUrl="/" />
          </div>
        </header>
        <main className={cn('mx-auto w-full p-4 sm:p-8', isDashboard ? 'max-w-none' : 'max-w-6xl')}><Outlet /></main>
      </div>
    </div>);
}
