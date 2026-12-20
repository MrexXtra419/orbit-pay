import { Activity, Code2, Home, Play, ShieldCheck } from 'lucide-react';
import type { ComponentType } from 'react';

export type Tab = 'home' | 'run' | 'activity' | 'caps' | 'developer';

const TABS: Array<{ id: Tab; label: string; Icon: ComponentType<{ size?: number }> }> = [
  { id: 'home', label: 'Home', Icon: Home },
  { id: 'run', label: 'Run', Icon: Play },
  { id: 'activity', label: 'Activity', Icon: Activity },
  { id: 'caps', label: 'Caps', Icon: ShieldCheck },
  { id: 'developer', label: 'Developer', Icon: Code2 },
];

export function BottomMenu({ active, onChange }: { active: Tab; onChange: (t: Tab) => void }) {
  return (
    <nav className="bottom-menu" aria-label="Main">
      {TABS.map(({ id, label, Icon }) => (
        <button
          key={id}
          type="button"
          className={`menu-tab${id === active ? ' menu-tab--active' : ''}`}
          aria-current={id === active ? 'page' : undefined}
          onClick={() => onChange(id)}
        >
          <Icon size={20} aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
