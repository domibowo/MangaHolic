import { useState } from 'react';
import { Image, Pressable, Text } from 'react-native';

import Button from './Button';
import ZoomablePage from './ZoomablePage';

interface ReaderPageProps {
  uri: string;
  width: number;
  height: number;
  onPress: () => void;
  /** Naik tiap kali user mencoba lagi; halaman yang gagal ikut dimuat ulang. */
  attempt: number;
  onRetry: () => void;
  testID: string;
  /** Dibacakan pembaca layar. */
  label: string;
  /** Kalau diisi, halaman bisa di-zoom. */
  onZoomChange?: (isZoomed: boolean) => void;
}

/** Satu halaman chapter, dengan pesan dan tombol coba lagi kalau gagal dimuat. */
export default function ReaderPage({
  uri,
  width,
  height,
  onPress,
  attempt,
  onRetry,
  testID,
  label,
  onZoomChange,
}: ReaderPageProps) {
  // Selama gagal, `Image` tidak dipasang; percobaan baru memasangnya lagi,
  // jadi diunduh ulang walau URL-nya sama.
  const [failedAttempt, setFailedAttempt] = useState<number | null>(null);
  const hasFailed = failedAttempt === attempt;

  const image = (
    <Image
      accessible
      accessibilityLabel={label}
      source={{ uri }}
      style={{ width, height }}
      resizeMode="contain"
      onError={() => setFailedAttempt(attempt)}
    />
  );

  if (onZoomChange && !hasFailed) {
    return (
      <ZoomablePage
        width={width}
        height={height}
        testID={testID}
        onPress={onPress}
        onZoomChange={onZoomChange}>
        {image}
      </ZoomablePage>
    );
  }

  return (
    <Pressable onPress={onPress} style={{ width, height }} className="items-center justify-center">
      {hasFailed ? (
        <>
          <Text className="font-sans text-body-md text-on-dark">Couldn't load this page.</Text>
          <Button label="Try again" onPress={onRetry} className="mt-sm" />
        </>
      ) : (
        image
      )}
    </Pressable>
  );
}
