import {
  BookOpen,
  Briefcase,
  Code,
  Folder,
  Layers,
  Palette,
  Rocket,
  Sparkles,
  Target,
} from 'lucide-react';

const ICON_MAP = {
  folder: Folder,
  rocket: Rocket,
  palette: Palette,
  code: Code,
  'book-open': BookOpen,
  briefcase: Briefcase,
  sparkles: Sparkles,
  target: Target,
  layers: Layers,
} as const;

export function ProjectIcon({
  name,
  className = 'w-4 h-4',
  style,
}: {
  name: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const Icon = ICON_MAP[name as keyof typeof ICON_MAP] ?? Folder;
  return <Icon className={className} style={style} />;
}
