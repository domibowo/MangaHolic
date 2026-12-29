import { ChevronDown, Square, SquareCheck } from 'lucide-react-native';
import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from 'react-native';

import Button from './Button';
import type { Tag } from '../types/manga';

const TRIGGER_HEIGHT = 36;
/** Dipakai kalau tidak ada koordinat sentuhan (mis. diaktifkan lewat VoiceOver). */
const FALLBACK_TOP = 120;

interface GenreDropdownProps {
  genres: Tag[];
  selectedIds: string[];
  /** Dipanggil hanya saat "Apply", supaya hasil tidak dimuat ulang tiap centang. */
  onApply: (ids: string[]) => void;
}

/** Tombol "Genre" yang membuka daftar checkbox tepat di bawahnya. */
export default function GenreDropdown({ genres, selectedIds, onApply }: GenreDropdownProps) {
  const { height: windowHeight } = useWindowDimensions();
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [panelTop, setPanelTop] = useState(FALLBACK_TOP);

  const hasSelection = selectedIds.length > 0;

  function open(event?: GestureResponderEvent) {
    // Posisi tombol berubah saat digulung, dan `measureInWindow` tidak
    // menghitung geseran header sticky, jadi pakai koordinat sentuhan.
    const { pageY, locationY = 0 } = event?.nativeEvent ?? {};
    setPanelTop(pageY ? pageY - locationY + TRIGGER_HEIGHT + 4 : FALLBACK_TOP);
    setDraft(selectedIds);
    setIsOpen(true);
  }

  const close = () => setIsOpen(false);

  function toggle(id: string) {
    setDraft((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  function apply() {
    // Urut sesuai daftar, bukan urutan tap, supaya pilihan yang sama = cache yang sama.
    onApply(genres.filter((genre) => draft.includes(genre.id)).map((genre) => genre.id));
    close();
  }

  return (
    <>
      <View className="self-start">
        <Pressable
          onPress={open}
          disabled={genres.length === 0}
          accessibilityRole="button"
          accessibilityLabel="Filter by genre"
          accessibilityState={{ expanded: isOpen }}
          // Tanpa ini `locationY` bisa relatif ke teks/ikon di dalam tombol.
          pointerEvents="box-only"
          style={{ height: TRIGGER_HEIGHT }}
          className={`flex-row items-center gap-xxs rounded-full border px-md active:opacity-70 ${
            hasSelection ? 'border-brand-yellow bg-brand-yellow' : 'border-hairline-strong'
          }`}>
          <Text className={`font-sans-medium text-body-sm ${hasSelection ? 'text-ink-on-yellow' : 'text-ink'}`}>
            {hasSelection ? `Genre (${selectedIds.length})` : 'Genre'}
          </Text>
          <ChevronDown size={16} color="#211f1c" />
        </Pressable>
      </View>

      {isOpen ? (
        <Modal
          transparent
          visible
          animationType="fade"
          onRequestClose={close}
          statusBarTranslucent
          navigationBarTranslucent>
          <Pressable
            onPress={close}
            accessibilityLabel="Close genre filter"
            className="absolute inset-0 bg-ink/30"
          />
          <View
            testID="genre-panel"
            className="absolute left-md right-md rounded-lg border border-hairline bg-surface"
            style={{ top: panelTop, maxHeight: Math.max(240, windowHeight - panelTop - 48) }}>
            <ScrollView className="shrink" contentContainerClassName="flex-row flex-wrap p-xs">
              {genres.map((genre) => {
                const checked = draft.includes(genre.id);
                const Icon = checked ? SquareCheck : Square;
                return (
                  <Pressable
                    key={genre.id}
                    onPress={() => toggle(genre.id)}
                    accessibilityRole="checkbox"
                    accessibilityLabel={genre.name}
                    accessibilityState={{ checked }}
                    className="h-[44px] w-1/2 flex-row items-center gap-xs px-xs active:opacity-60">
                    <Icon size={20} color={checked ? '#211f1c' : '#847d72'} />
                    <Text className="shrink font-sans text-body-md text-ink" numberOfLines={1}>
                      {genre.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <View className="flex-row items-center justify-between border-t border-hairline px-md py-xs">
              <Button label="Clear" variant="ghost" onPress={() => setDraft([])} />
              <Button label="Apply" onPress={apply} />
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}
