import { Text, View } from 'react-native';

import Button from './Button';

interface NoticeProps {
  message: string;
  /** Diisi = ada tombol "Try again". */
  onRetry?: () => void;
}

/** Kotak pesan untuk bagian yang kosong atau gagal dimuat. */
export default function Notice({ message, onRetry }: NoticeProps) {
  return (
    <View className="mt-sm items-center rounded-lg bg-surface-soft px-lg py-xl">
      <Text className="text-center font-sans text-body-md text-ink-muted">{message}</Text>
      {onRetry ? (
        <Button label="Try again" variant="secondary" onPress={onRetry} className="mt-md" />
      ) : null}
    </View>
  );
}
