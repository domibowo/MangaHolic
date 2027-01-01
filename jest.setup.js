/* global jest */
import 'react-native-gesture-handler/jestSetup';

// Modul native worklets tidak ada di Jest; pakai tiruan resminya.
jest.mock('react-native-worklets', () => require('react-native-worklets/lib/module/mock'));
