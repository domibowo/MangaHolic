import { Alert } from 'react-native';

export function confirmRemoveDownload(chapterLabel: string, onRemove: () => void) {
  Alert.alert('Remove download?', `${chapterLabel} will no longer be readable offline.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: onRemove },
  ]);
}
