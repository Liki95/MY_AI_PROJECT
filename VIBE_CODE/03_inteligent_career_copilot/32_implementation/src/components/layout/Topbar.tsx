import { Menu, Moon, Plus, Search, Sun } from 'lucide-react';
import { go } from '@/lib/router';
import { useStore } from '@/store/useStore';
import { Button } from '@/components/ui/button';

export function Topbar({ onMenu, onAddJob }: { onMenu: () => void; onAddJob: () => void }) {
  const theme = useStore((s) => s.theme);
  const setTheme = useStore((s) => s.setTheme);
  const search = useStore((s) => s.search);
  const setSearch = useStore((s) => s.setSearch);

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
        <Button variant="primary" onClick={onAddJob}><Plus className="h-4 w-4" /><span className="hidden sm:inline">Add Job</span></Button>
        <Button variant="ghost" size="icon" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}>
          {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
        </Button>
        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-primary text-xs font-semibold text-white" aria-hidden="true">ME</div>
      </div>
    </header>
  );
}
