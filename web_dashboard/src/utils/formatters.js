// src/utils/formatters.js
import { format, parseISO } from 'date-fns';
import { vi } from 'date-fns/locale';
import { DISEASE_LABELS } from './constants';

export function formatTime(isoString, pattern = 'HH:mm:ss') {
  if (!isoString) return '--:--:--';
  try {
    const d = typeof isoString === 'string' ? parseISO(isoString) : isoString;
    return format(d, pattern, { locale: vi });
  } catch {
    return String(isoString);
  }
}

export function formatDateTime(isoString) {
  return formatTime(isoString, 'dd/MM/yyyy HH:mm:ss');
}

export function formatDate(isoString) {
  return formatTime(isoString, 'dd/MM/yyyy');
}

export function getDiseaseInfo(labelKey) {
  return (
    DISEASE_LABELS[labelKey] || {
      key: labelKey,
      name: labelKey,
      plant: 'chili',
      category: 'Khác',
      color: '#64748b',
      badgeClass: 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-300',
    }
  );
}

export function getDensityLabel(density) {
  if (density === 'high') return 'Cao';
  if (density === 'medium') return 'Trung bình';
  return 'Thấp';
}
