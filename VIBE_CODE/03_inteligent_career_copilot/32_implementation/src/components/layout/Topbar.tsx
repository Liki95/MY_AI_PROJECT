import { Cloud, CloudOff, Loader2, LogIn, LogOut, Menu, Moon, Plus, Search, Sun } from 'lucide-react';
import { isFirebaseConfigured } from '@/lib/firebase';
import { go } from '@/lib/router';
import { useStore } from '@/store/useStore';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export function Topbar({ onMenu, onAddJob }: { onMenu: () => void; onAddJob: () => void }) {
  const {
    theme, setTheme, search, setSearch, authUser, syncStatus, pendingSyncCount,
    signInWithGoogle, signOut, toast,
  } = useStore();

  async function handleGoogleLogin() {
    if (!isFirebaseConfigured()) {
      go('settings');
      toast('Add your Firebase Web Config in Settings to enable Google Sign-In & Cloud Sync.', 'info');
      return;
    }
    try {
      await signInWithGoogle();
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Google Sign-In failed.', 'error');
    }
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur-md md:px-8">
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={onMenu} aria-label="Open navigation"><Menu className="h-5 w-5" /></Button>
      <div className="relative max-w-md flex-1">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && search.trim()) go('jobs'); }}
          placeholder="Search jobs by company, role, notes…  (Enter)"
          aria-label="Search jobs"
          className="h-10 w-full rounded-xl border border-border bg-elevated/60 pl-9 pr-3 text-sm placeholder:text-muted/70 focus:border-primary/70 focus:outline-none focus:ring-2 focus:ring-primary/20"
        />
      </div>
      <div className="ml-auto flex items-center gap-2">
        {!authUser ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void handleGoogleLogin()}
            title="Sign in with Google to sync across devices"
            className="hidden sm:inline-flex"
          >
            <LogIn className="h-3.5 w-3.5 text-primary" /> Sign in with Google to sync across devices
          </Button>
        ) : (
          <div className="flex items-center gap-2">
            {syncStatus === 'syncing' ? (
              <Badge tone="primary" className="hidden md:inline-flex"><Loader2 className="h-3 w-3 animate-spin" /> Syncing{pendingSyncCount ? ` (${pendingSyncCount})` : ''}</Badge>
            ) : syncStatus === 'offline' ? (
              <Badge tone="warning" className="hidden md:inline-flex"><CloudOff className="h-3 w-3" /> Offline{pendingSyncCount ? ` · ${pendingSyncCount} queued` : ''}</Badge>
            ) : (
              <Badge tone="success" className="hidden md:inline-flex"><Cloud className="h-3 w-3" /> Synced</Badge>
            )}
            <Button variant="ghost" size="sm" onClick={() => void signOut()} title={`Sign out (${authUser.email || 'Google'})`} className="hidden sm:inline-flex">
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </Button>
          </div>
        )}
        <Button variant="primary" onClick={onAddJob}><Plus className="h-4 w-4" /><span className="hidden sm:inline">Add Job</span></Button>
        <Button variant="ghost" size="icon" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>
          {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
        </Button>
        {authUser?.photoURL ? (
          <img src={authUser.photoURL} alt={authUser.displayName || 'Account'} className="h-9 w-9 rounded-full border border-border object-cover" />
        ) : (
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-primary text-xs font-semibold text-white" aria-hidden="true">
            {authUser?.displayName ? authUser.displayName.slice(0, 2).toUpperCase() : 'ME'}
          </div>
        )}
      </div>
    </header>
  );
}
