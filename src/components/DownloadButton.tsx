import { Check, Download, ExternalLink, RotateCw } from 'lucide-react-native';
import { ActivityIndicator, Pressable } from 'react-native';

import { useTheme } from '../hooks/theme';

export type DownloadStatus = 'idle' | 'downloading' | 'saved' | 'failed' | 'external';

const LABEL: Record<DownloadStatus, (chapter: string) => string> = {
  idle: (chapter) => `Download ${chapter}`,
  downloading: (chapter) => `Downloading ${chapter}`,
  saved: (chapter) => `Remove download of ${chapter}`,
  failed: (chapter) => `Retry download of ${chapter}`,
  external: (chapter) => `${chapter} is only on the official site`,
};

interface DownloadButtonProps {
  chapterLabel: string;
  status: DownloadStatus;
  onPress: () => void;
}

export default function DownloadButton({ chapterLabel, status, onPress }: DownloadButtonProps) {
  const colors = useTheme();
  const isDisabled = status === 'downloading' || status === 'external';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={LABEL[status](chapterLabel)}
      accessibilityState={{ disabled: isDisabled, busy: status === 'downloading' }}
      disabled={isDisabled}
      onPress={onPress}
      className="h-[44px] w-[44px] items-center justify-center rounded-full active:bg-surface-soft">
      {status === 'downloading' ? (
        <ActivityIndicator color={colors.ink} />
      ) : status === 'saved' ? (
        <Check color={colors.success} size={20} />
      ) : status === 'failed' ? (
        <RotateCw color={colors.error} size={20} />
      ) : status === 'external' ? (
        <ExternalLink color={colors['ink-faint']} size={20} />
      ) : (
        <Download color={colors['ink-muted']} size={20} />
      )}
    </Pressable>
  );
}
