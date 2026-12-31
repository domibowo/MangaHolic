/**
 * Mangaholic
 *
 * @format
 */

import './global.css';

import { useCallback, useState } from 'react';
import { StatusBar, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import SplashAnimation from './src/components/SplashAnimation';
import ThemeProvider from './src/components/ThemeProvider';
import { useAppScheme } from './src/hooks/useAppScheme';
import { useDownloadCleanup } from './src/hooks/useDownloadCleanup';
import RootNavigator from './src/navigation/RootNavigator';
import { persistor, store } from './src/store';

/** Di dalam Provider, karena pilihan tema ada di store. */
function ThemedApp({ isSplashDone }: { isSplashDone: boolean }) {
  const scheme = useAppScheme();
  useDownloadCleanup();
  // Splash selalu terang, jadi ikon status bar tetap gelap selama ia tampil.
  return (
    <ThemeProvider scheme={scheme}>
      <SafeAreaProvider>
        <StatusBar barStyle={scheme === 'dark' && isSplashDone ? 'light-content' : 'dark-content'} />
        <RootNavigator />
      </SafeAreaProvider>
    </ThemeProvider>
  );
}

function App() {
  const [isSplashDone, setIsSplashDone] = useState(false);
  const finishSplash = useCallback(() => setIsSplashDone(true), []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <Provider store={store}>
        <PersistGate loading={null} persistor={persistor}>
          <ThemedApp isSplashDone={isSplashDone} />
        </PersistGate>
      </Provider>
      <SplashAnimation onDone={finishSplash} />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

export default App;
