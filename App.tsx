/**
 * Mangaholic
 *
 * @format
 */

import './global.css';

import { StatusBar, StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import SplashAnimation from './src/components/SplashAnimation';
import RootNavigator from './src/navigation/RootNavigator';
import { persistor, store } from './src/store';

function App() {
  return (
    <GestureHandlerRootView style={styles.root}>
      <Provider store={store}>
        <PersistGate loading={null} persistor={persistor}>
          <SafeAreaProvider>
            {/* App hanya punya tampilan terang, jadi tidak ikut mode gelap HP. */}
            <StatusBar barStyle="dark-content" />
            <RootNavigator />
          </SafeAreaProvider>
        </PersistGate>
      </Provider>
      <SplashAnimation />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});

export default App;
