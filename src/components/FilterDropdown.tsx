import { ChevronDown, Circle, CircleDot, Square, SquareCheck } from 'lucide-react-native';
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

import { useTheme } from '../hooks/theme';
import Button from './Button';

const TRIGGER_HEIGHT = 36;
/** Dipakai kalau tidak ada koordinat sentuhan (mis. diaktifkan lewat VoiceOver). */
const FALLBACK_TOP = 120;
/** Di atas jumlah ini pilihan ditata dua kolom. */
const SINGLE_COLUMN_LIMIT = 8;

export interface FilterOption {
  id: string;
  label: string;
}

interface FilterDropdownProps {
  /** Teks tombol. */
  label: string;
  /** Tombol diberi warna aksen saat filternya sedang dipakai. */
  isActive: boolean;
  accessibilityLabel: string;
  closeLabel: string;
  panelTestID: string;
  options: FilterOption[];
  selectedIds: string[];
  /**
   * `true`: checkbox, baru diterapkan saat "Apply" supaya hasil tidak dimuat
   * ulang tiap centang. `false`: satu pilihan, langsung diterapkan.
   */
  multiple?: boolean;
  onApply: (ids: string[]) => void;
}

/** Daftar pilihan di bawah tombolnya, atau di atas kalau tombol ada di paruh bawah layar. */
export default function FilterDropdown({
  label,
  isActive,
  accessibilityLabel,
  closeLabel,
  panelTestID,
  options,
  selectedIds,
  multiple = false,
  onApply,
}: FilterDropdownProps) {
  const colors = useTheme();
  const { height: windowHeight } = useWindowDimensions();
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [panelTop, setPanelTop] = useState(FALLBACK_TOP);
  const opensAbove = panelTop > windowHeight / 2;
  /** Ruang di atas tombol, dipakai kalau panel membuka ke atas. */
  const spaceAbove = panelTop - TRIGGER_HEIGHT - 8;

  const itemWidth = options.length > SINGLE_COLUMN_LIMIT ? 'w-1/2' : 'w-full';

  function open(event?: GestureResponderEvent) {
    // Posisi tombol berubah saat digulung, dan `measureInWindow` tidak
    // menghitung geseran header sticky, jadi pakai koordinat sentuhan.
    const { pageY, locationY = 0 } = event?.nativeEvent ?? {};
    setPanelTop(pageY ? pageY - locationY + TRIGGER_HEIGHT + 4 : FALLBACK_TOP);
    setDraft(selectedIds);
    setIsOpen(true);
  }

  const close = () => setIsOpen(false);

  function select(id: string) {
    if (!multiple) {
      onApply([id]);
      close();
      return;
    }
    setDraft((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  function apply() {
    // Urut sesuai daftar, bukan urutan tap, supaya pilihan yang sama = cache yang sama.
    onApply(options.filter((option) => draft.includes(option.id)).map((option) => option.id));
    close();
  }

  return (
    <>
      <View className="self-start">
        <Pressable
          onPress={open}
          disabled={options.length === 0}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          accessibilityState={{ expanded: isOpen }}
          // Tingginya 36; dengan ini area sentuhnya 44.
          hitSlop={{ top: 4, bottom: 4 }}
          // Tanpa ini `locationY` bisa relatif ke teks/ikon di dalam tombol.
          pointerEvents="box-only"
          style={{ height: TRIGGER_HEIGHT }}
          className={`flex-row items-center gap-xxs rounded-full border px-[10px] active:opacity-70 ${
            isActive ? 'border-brand-yellow bg-brand-yellow' : 'border-hairline-strong'
          }`}>
          <Text
            className={`font-sans-medium text-body-sm ${isActive ? 'text-ink-on-yellow' : 'text-ink'}`}>
            {label}
          </Text>
          <ChevronDown size={16} color={isActive ? '#211f1c' : colors.ink} />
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
            accessibilityLabel={closeLabel}
            className="absolute inset-0 bg-black/30"
          />
          {/* Membuka ke atas tidak perlu tahu tinggi panel: pembungkusnya
              setinggi jarak ke tombol, panel menempel ke dasarnya. */}
          <View
            testID={`${panelTestID}-space`}
            pointerEvents="box-none"
            className={`absolute left-md right-md ${opensAbove ? 'top-0 justify-end' : ''}`}
            style={opensAbove ? { height: spaceAbove } : { top: panelTop }}>
            <View
              testID={panelTestID}
              className="rounded-lg border border-hairline bg-surface"
              style={{
                maxHeight: opensAbove
                  ? spaceAbove - 48
                  : Math.max(240, windowHeight - panelTop - 48),
              }}>
              <ScrollView className="shrink" contentContainerClassName="flex-row flex-wrap p-xs">
                {options.map((option) => {
                  const checked = (multiple ? draft : selectedIds).includes(option.id);
                  const Icon = multiple ? (checked ? SquareCheck : Square) : checked ? CircleDot : Circle;
                  return (
                    <Pressable
                      key={option.id}
                      onPress={() => select(option.id)}
                      accessibilityRole={multiple ? 'checkbox' : 'radio'}
                      accessibilityLabel={option.label}
                      accessibilityState={{ checked }}
                      className={`h-[44px] flex-row items-center gap-xs px-xs active:opacity-60 ${itemWidth}`}>
                      <Icon size={20} color={checked ? colors.ink : colors['ink-muted']} />
                      <Text className="shrink font-sans text-body-md text-ink" numberOfLines={1}>
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
              {multiple ? (
                <View className="flex-row items-center justify-between border-t border-hairline px-md py-xs">
                  <Button label="Clear" variant="ghost" onPress={() => setDraft([])} />
                  <Button label="Apply" onPress={apply} />
                </View>
              ) : null}
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}
