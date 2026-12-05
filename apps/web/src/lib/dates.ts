const DAY = 86_400_000;

export type DueTone = 'late' | 'soon' | 'later';

export function dueLabel(due: string): { text: string; tone: DueTone } {
  const today = new Date(new Date().toLocaleDateString('sv-SE') + 'T00:00:00');
  const days = Math.round((new Date(due + 'T00:00:00').getTime() - today.getTime()) / DAY);
  if (days < 0) return { text: days === -1 ? 'Atrasado 1 día' : `Atrasado ${-days} días`, tone: 'late' };
  if (days === 0) return { text: 'Hoy', tone: 'soon' };
  if (days === 1) return { text: 'Mañana', tone: 'soon' };
  return { text: `En ${days} días`, tone: 'later' };
}

export const DUE_TONE_CLASS: Record<DueTone, string> = {
  late: 'bg-danger-soft text-danger',
  soon: 'bg-warning-soft text-warning',
  later: 'text-muted',
};

export function sinceLabel(day: string): string {
  const today = new Date(new Date().toLocaleDateString('sv-SE') + 'T00:00:00');
  const days = Math.round((today.getTime() - new Date(day + 'T00:00:00').getTime()) / DAY);
  if (days <= 0) return 'Hoy';
  if (days === 1) return 'Ayer';
  if (days < 60) return `Hace ${days} días`;
  if (days < 365) return `Hace ${Math.round(days / 30)} meses`;
  return 'Hace más de un año';
}

export const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toLocaleDateString('sv-SE');
