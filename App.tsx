import {NavigationContainer} from '@react-navigation/native';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import React from 'react';
import {ActivityIndicator, StatusBar, StyleSheet, View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';

import {AppProvider, useApp} from './src/AppContext';
import type {RootStackParamList} from './src/navigation';
import {SettingsScreen} from './src/screens/SettingsScreen';
import {WaybillFormScreen} from './src/screens/WaybillFormScreen';
import {WaybillListScreen} from './src/screens/WaybillListScreen';
import {colors} from './src/theme';

const Stack = createNativeStackNavigator<RootStackParamList>();

function RootNavigator() {
  const {ready} = useApp();

  if (!ready) {
    return (
      <View style={styles.splash}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: {backgroundColor: colors.surface},
        headerTintColor: colors.text,
        headerTitleStyle: {fontWeight: '700'},
        contentStyle: {backgroundColor: colors.background},
      }}>
      <Stack.Screen
        name="WaybillList"
        component={WaybillListScreen}
        options={{title: 'ზედნადებები'}}
      />
      <Stack.Screen name="WaybillForm" component={WaybillFormScreen} />
      <Stack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{title: 'პარამეტრები'}}
      />
    </Stack.Navigator>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <StatusBar barStyle="dark-content" />
        <NavigationContainer>
          <RootNavigator />
        </NavigationContainer>
      </AppProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
});
