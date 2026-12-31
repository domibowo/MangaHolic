import { Trash2 } from 'lucide-react-native';
import type { ReactElement } from 'react';
import { Pressable, SectionList, Text, View } from 'react-native';

import { useTheme } from '../hooks/theme';
import type { DownloadedChapter } from '../types/manga';

interface DownloadListProps {
  chapters: DownloadedChapter[];
  ListHeaderComponent: ReactElement;
  onOpen: (chapter: DownloadedChapter) => void;
  onRemove: (chapter: DownloadedChapter) => void;
}

/** Chapter tersimpan, dikelompokkan per manga dan diurutkan menurut nomor. */
export default function DownloadList({
  chapters,
  ListHeaderComponent,
  onOpen,
  onRemove,
}: DownloadListProps) {
  const colors = useTheme();
  const byManga = new Map<string, DownloadedChapter[]>();
  for (const chapter of [...chapters].sort((a, b) => a.chapterNumber - b.chapterNumber)) {
    byManga.set(chapter.mangaId, [...(byManga.get(chapter.mangaId) ?? []), chapter]);
  }
  const sections = [...byManga.values()]
    .map((data) => ({ title: data[0].mangaTitle, data }))
    .sort((a, b) => a.title.localeCompare(b.title));

  return (
    <SectionList
      sections={sections}
      keyExtractor={(chapter) => chapter.chapterId}
      ListHeaderComponent={ListHeaderComponent}
      stickySectionHeadersEnabled={false}
      contentContainerClassName="pb-xl"
      ListEmptyComponent={
        <Text className="px-lg py-xxl text-center font-sans text-body-md text-ink-muted">
          No downloaded chapters yet. Use the download button next to a chapter.
        </Text>
      }
      renderSectionHeader={({ section }) => (
        <Text className="px-md pb-xxs pt-md font-heading text-heading-3 text-ink">
          {section.title}
        </Text>
      )}
      renderItem={({ item }) => (
        <View className="flex-row items-center border-b border-hairline pr-xs">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Read ${item.mangaTitle}, ${item.chapterLabel}`}
            onPress={() => onOpen(item)}
            className="min-h-[56px] flex-1 justify-center px-md py-xs active:bg-surface-soft">
            <Text className="font-sans text-body-md text-ink">{item.chapterLabel}</Text>
            <Text className="font-sans text-caption text-ink-muted">
              {`${(item.bytes / (1024 * 1024)).toFixed(1)} MB`}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remove download of ${item.chapterLabel}`}
            onPress={() => onRemove(item)}
            className="h-[44px] w-[44px] items-center justify-center rounded-full active:bg-surface-soft">
            <Trash2 color={colors['ink-muted']} size={20} />
          </Pressable>
        </View>
      )}
    />
  );
}
