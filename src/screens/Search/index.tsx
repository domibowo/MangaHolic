import { Search as SearchIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import MangaGrid from '../../components/MangaGrid';
import { useTheme } from '../../hooks/theme';
import { useMangaSearch } from '../../hooks/useMangaSearch';
import type { SearchStackScreenProps } from '../../navigation/types';

const DEBOUNCE_MS = 400;

export default function SearchScreen({ navigation }: SearchStackScreenProps<'Search'>) {
  const colors = useTheme();
  const [queryText, setQueryText] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');

  useEffect(() => {
    const handle = setTimeout(() => setDebouncedQuery(queryText.trim()), DEBOUNCE_MS);
    return () => clearTimeout(handle);
  }, [queryText]);

  const hasQuery = debouncedQuery.length > 0;

  const results = useMangaSearch({ title: debouncedQuery }, { skip: !hasQuery });

  return (
    <SafeAreaView className="flex-1 bg-canvas" edges={['top']}>
      <MangaGrid
        // Belum ada query (`hasQuery` false) — jangan tampilkan state
        // loading/error dari hook (query di-skip juga lewat RTK Query),
        // cuma prompt "ketik dulu" lewat emptyMessage di bawah.
        {...results}
        data={hasQuery ? results.data : []}
        isLoading={hasQuery && results.isLoading}
        isError={hasQuery && results.isError}
        resetKey={debouncedQuery}
        onPressManga={(mangaId) => navigation.navigate('MangaDetail', { mangaId })}
        emptyMessage={
          hasQuery
            ? `No results for "${debouncedQuery}".`
            : 'Type a manga title to start searching.'
        }
        stickyContent={
          // Search-input jadi "header" screen (lihat DESIGN.md § Navigasi) —
          // selalu di posisi yang sama di tree (sticky content MangaGrid)
          // biar tidak remount/kehilangan fokus keyboard saat hasQuery
          // berubah dari false ke true.
          <View className="border-b border-hairline bg-canvas py-xs">
            <View className="mx-md min-h-[44px] flex-row items-center gap-xs rounded-md bg-surface-soft px-md py-xs">
              <SearchIcon color={colors['ink-muted']} size={18} />
              <TextInput
                value={queryText}
                onChangeText={setQueryText}
                placeholder="Search manga titles..."
                placeholderTextColor={colors['ink-faint']}
                accessibilityLabel="Search manga"
                className="flex-1 font-sans text-body-md text-ink"
                autoFocus
                returnKeyType="search"
              />
            </View>
          </View>
        }
      />
    </SafeAreaView>
  );
}
